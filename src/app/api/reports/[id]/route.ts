import { NextRequest, NextResponse } from 'next/server';
import { getReportById, getTeamsList, getWorkersList, updateReport } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = getReportById(id);

    if (!result) {
      return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      report: result.report,
      duplicates: result.duplicates,
      cluster: result.cluster,
      repairUpdates: result.repairUpdates,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load report.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const allowedStatuses = ['Open', 'Assigned', 'In Progress', 'Resolved', 'Rejected'];
    if (body.status !== undefined && !allowedStatuses.includes(body.status)) {
      return NextResponse.json({ success: false, error: 'Choose a valid report status.' }, { status: 400 });
    }
    if (body.assignedTeam !== undefined && body.assignedTeam !== null && typeof body.assignedTeam !== 'string') {
      return NextResponse.json({ success: false, error: 'Assigned team must be a team name.' }, { status: 400 });
    }
    if (
      typeof body.assignedTeam === 'string' &&
      !getTeamsList().some((team) => team.name === body.assignedTeam)
    ) {
      return NextResponse.json({ success: false, error: 'The selected team does not exist.' }, { status: 400 });
    }
    if (
      body.assignedWorkerId !== undefined &&
      body.assignedWorkerId !== null &&
      (!Number.isInteger(body.assignedWorkerId) || body.assignedWorkerId < 1)
    ) {
      return NextResponse.json({ success: false, error: 'Choose a valid maintenance worker.' }, { status: 400 });
    }
    if (
      body.assignedWorkerId !== undefined &&
      body.assignedWorkerId !== null &&
      !getWorkersList().some((worker) => worker.id === body.assignedWorkerId)
    ) {
      return NextResponse.json({ success: false, error: 'The selected worker does not exist.' }, { status: 400 });
    }
    if (
      ['repairInstructions', 'resolutionNotes', 'workUpdate', 'notes'].some(
        (field) => body[field] !== undefined && body[field] !== null && typeof body[field] !== 'string'
      )
    ) {
      return NextResponse.json({ success: false, error: 'Repair notes must be text.' }, { status: 400 });
    }

    const photoPattern = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/i;
    for (const field of ['beforePhoto', 'afterPhoto']) {
      if (body[field] !== undefined && body[field] !== null) {
        if (typeof body[field] !== 'string' || !photoPattern.test(body[field])) {
          return NextResponse.json({ success: false, error: `${field === 'beforePhoto' ? 'Before' : 'After'} photo must be JPEG, PNG, or WebP.` }, { status: 400 });
        }
        if (Buffer.from(body[field].split(',')[1], 'base64').byteLength > 2 * 1024 * 1024) {
          return NextResponse.json({ success: false, error: 'Repair photos must be 2 MB or smaller.' }, { status: 413 });
        }
      }
    }

    const updated = updateReport(Number(id), {
      status: body.status,
      assignedTeam: body.assignedTeam,
      assignedWorkerId: body.assignedWorkerId,
      repairInstructions: body.repairInstructions,
      resolutionNotes: body.resolutionNotes,
      notes: body.notes,
      workUpdate: body.workUpdate,
      beforePhoto: body.beforePhoto,
      afterPhoto: body.afterPhoto,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, report: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update report.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
