import { NextRequest, NextResponse } from 'next/server';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { getReports, createReport, getReportBySubmissionKey } from '@/lib/db';
import { inferRoadDamage, InferenceError } from '@/lib/damage-inference';
import { estimateReportSeverity } from '@/lib/visual-severity';
import { SeverityLevel } from '@/types';

async function storeImage(imageUrl: string | undefined): Promise<string> {
  if (!imageUrl?.startsWith('data:image/')) return imageUrl || '/samples/pothole-severe.jpg';

  const match = imageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) throw new Error('Photo must be a JPEG, PNG, or WebP image.');

  const imageBuffer = Buffer.from(match[2], 'base64');
  if (!imageBuffer.length || imageBuffer.length > 15 * 1024 * 1024) {
    throw new Error('Photo must be smaller than 15 MB.');
  }

  const extension = match[1].toLowerCase() === 'image/jpeg' ? 'jpg' : match[1].split('/')[1];
  const filename = `${randomUUID()}.${extension}`;
  const uploadDirectory = path.join(process.cwd(), 'public', 'uploads');
  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(path.join(uploadDirectory, filename), imageBuffer, { flag: 'wx' });
  return `/uploads/${filename}`;
}

async function removeStoredUpload(imageUrl: string): Promise<void> {
  const filePath = path.resolve(process.cwd(), 'public', imageUrl.slice(1));
  const relativePath = path.relative(path.resolve(process.cwd(), 'public', 'uploads'), filePath);
  if (!imageUrl.startsWith('/uploads/') || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error('Refusing to remove an image outside the generated upload directory.');
  }
  try {
    await unlink(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return;
    console.error('Unable to remove an unused report upload:', error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const damageType = searchParams.get('damageType') || undefined;
    const severity = searchParams.get('severity') || undefined;
    const priorityLevel = searchParams.get('priorityLevel') || undefined;
    const status = searchParams.get('status') || undefined;
    const search = searchParams.get('search') || undefined;
    const clusterId = searchParams.get('clusterId') || undefined;
    const assignedTeam = searchParams.get('assignedTeam') || undefined;

    const reports = getReports({
      damageType,
      severity,
      priorityLevel,
      status,
      search,
      clusterId,
      assignedTeam,
    });

    return NextResponse.json(
      { success: true, count: reports.length, reports },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    console.error('Error fetching reports:', error);
    const message = error instanceof Error ? error.message : 'Unable to fetch reports.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let uploadedImageUrl: string | undefined;
  let reportSaved = false;
  try {
    let parsedBody: unknown;
    try {
      parsedBody = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Request body must be valid JSON.' },
        { status: 400 }
      );
    }

    if (typeof parsedBody !== 'object' || parsedBody === null || Array.isArray(parsedBody)) {
      return NextResponse.json(
        { success: false, error: 'Request body must be a JSON object.' },
        { status: 400 }
      );
    }
    const body = parsedBody as Record<string, unknown>;

    const {
      imageUrl,
      latitude,
      longitude,
      roadName,
      landmark,
      reportedByName,
      reportedByContact,
      notes,
      severity: providedSeverity,
      locationConsent,
      submissionKey,
    } = body;

    if (typeof imageUrl !== 'string' || !imageUrl) {
      return NextResponse.json(
        { success: false, error: 'A road-damage photo is required.' },
        { status: 400 }
      );
    }

    if (
      (landmark !== undefined && typeof landmark !== 'string') ||
      (reportedByName !== undefined && typeof reportedByName !== 'string') ||
      (reportedByContact !== undefined && typeof reportedByContact !== 'string') ||
      (notes !== undefined && typeof notes !== 'string')
    ) {
      return NextResponse.json(
        { success: false, error: 'Optional report details must be text.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
      return NextResponse.json(
        { success: false, error: 'Latitude and Longitude are required coordinates.' },
        { status: 400 }
      );
    }

    if (typeof roadName !== 'string' || !roadName.trim()) {
      return NextResponse.json(
        { success: false, error: 'Road name or landmark is required.' },
        { status: 400 }
      );
    }

    if (
      providedSeverity !== undefined &&
      providedSeverity !== '' &&
      providedSeverity !== 'High' &&
      providedSeverity !== 'Medium' &&
      providedSeverity !== 'Low' &&
      providedSeverity !== 'Needs review'
    ) {
      return NextResponse.json(
        { success: false, error: 'Damage level must be High, Medium, Low, or Needs review.' },
        { status: 400 }
      );
    }

    if (
      submissionKey !== undefined &&
      (typeof submissionKey !== 'string' || !/^[\w-]{1,100}$/.test(submissionKey))
    ) {
      return NextResponse.json(
        { success: false, error: 'Submission key must be a valid string of at most 100 characters.' },
        { status: 400 }
      );
    }

    if (typeof submissionKey === 'string' && locationConsent !== true) {
      return NextResponse.json(
        {
          success: false,
          error: 'Consent to share the road-damage photo and location is required before submitting this report.',
        },
        { status: 400 }
      );
    }

    if (typeof submissionKey === 'string') {
      const existingReport = getReportBySubmissionKey(submissionKey);
      if (existingReport) {
        return NextResponse.json({
          success: true,
          report: existingReport,
          isClustered: !!existingReport.clusterId,
          duplicateCount: existingReport.numberOfReports,
        });
      }
    }

    const cvResult = await inferRoadDamage(imageUrl);
    if (cvResult.bboxes.length === 0 || !cvResult.damageType || cvResult.confidence === null) {
      return NextResponse.json(
        {
          success: false,
          error: 'No supported road damage was detected, so no report was saved. Try a photo of a pothole or crack.',
        },
        { status: 422 }
      );
    }

    const storedImageUrl = await storeImage(imageUrl);
    if (imageUrl.startsWith('data:') && storedImageUrl.startsWith('/uploads/')) {
      uploadedImageUrl = storedImageUrl;
    }

    const damageType = cvResult.damageType;
    const severity = providedSeverity
      ? providedSeverity as SeverityLevel
      : estimateReportSeverity(cvResult.bboxes);
    const confidence = cvResult.confidence;
    const bboxes = cvResult.bboxes;
    const preprocessing = cvResult.preprocessing;

    const newReport = createReport({
      damageType,
      severity,
      submissionKey: typeof submissionKey === 'string' ? submissionKey : undefined,
      confidence,
      latitude: Number(latitude),
      longitude: Number(longitude),
      roadName,
      landmark,
      imageUrl: storedImageUrl,
      annotatedImageUrl: storedImageUrl,
      originalImageUrl: storedImageUrl,
      reportedByName,
      reportedByContact,
      notes,
      bboxes,
      preprocessing,
    });
    reportSaved = true;
    if (uploadedImageUrl && newReport.imageUrl !== uploadedImageUrl) {
      await removeStoredUpload(uploadedImageUrl);
    }

    return NextResponse.json({
      success: true,
      report: newReport,
      cvAnalysis: cvResult,
      isClustered: !!newReport.clusterId,
      duplicateCount: newReport.numberOfReports,
    });
  } catch (error: unknown) {
    if (uploadedImageUrl && !reportSaved) {
      await removeStoredUpload(uploadedImageUrl);
    }
    console.error('Error creating report:', error);
    const status = error instanceof InferenceError ? error.statusCode : 500;
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to create report.',
      },
      { status }
    );
  }
}
