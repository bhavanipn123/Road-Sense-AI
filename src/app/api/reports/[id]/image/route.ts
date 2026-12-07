import { NextResponse } from 'next/server';
import { getStoredReportImage } from '@/lib/db';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const reportId = Number(id);
  if (!Number.isInteger(reportId) || reportId < 1) {
    return NextResponse.json({ error: 'Invalid report ID.' }, { status: 400 });
  }

  const imageUrl = getStoredReportImage(reportId);
  const match = imageUrl?.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) {
    return NextResponse.json({ error: 'Report image not found.' }, { status: 404 });
  }

  const image = Buffer.from(match[2], 'base64');
  return new NextResponse(new Uint8Array(image), {
    headers: {
      'Content-Type': match[1].toLowerCase(),
      'Content-Length': String(image.byteLength),
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
