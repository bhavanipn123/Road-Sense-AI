import { NextResponse } from 'next/server';
import { createWorker, getTeamsList, getWorkersList } from '@/lib/db';
import { validateWorker } from '@/lib/team-input';

export async function GET() {
  try {
    const teams = getTeamsList();
    const workers = getWorkersList();
    return NextResponse.json({ success: true, count: teams.length, teams, workers });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load maintenance teams.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const worker = validateWorker(body);
    if ('error' in worker) {
      return NextResponse.json({ success: false, error: worker.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, worker: createWorker(worker) }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to add worker.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
