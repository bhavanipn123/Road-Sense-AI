import { NextResponse } from 'next/server';
import { seedDatabase } from '@/lib/db';

export async function POST() {
  try {
    seedDatabase(true);
    return NextResponse.json({
      success: true,
      message: 'Database successfully re-seeded with realistic road damage incidents, clusters, and teams.',
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
