import { NextResponse } from 'next/server';
import { updateWorker } from '@/lib/db';
import { validateWorker } from '@/lib/team-input';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const workerId = Number(id);
    if (!Number.isInteger(workerId) || workerId < 1) {
      return NextResponse.json({ success: false, error: 'Invalid worker ID.' }, { status: 400 });
    }

    const body = await request.json();
    const worker = validateWorker(body);
    if ('error' in worker) {
      return NextResponse.json({ success: false, error: worker.error }, { status: 400 });
    }

    const updated = updateWorker(workerId, worker);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Worker not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, worker: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to update worker.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
