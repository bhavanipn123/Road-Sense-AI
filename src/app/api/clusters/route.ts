import { NextResponse } from 'next/server';
import { getClusters } from '@/lib/db';

export async function GET() {
  try {
    const clusters = getClusters();
    return NextResponse.json({ success: true, count: clusters.length, clusters });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
