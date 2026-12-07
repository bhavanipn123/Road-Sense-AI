import { NextRequest, NextResponse } from 'next/server';
import {
  inferRoadDamage,
  inferRoadDamageFromUpload,
  InferenceError,
} from '@/lib/damage-inference';

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let detection;
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json(
          { success: false, error: 'Choose a JPEG, PNG, or WebP photo.' },
          { status: 400 },
        );
      }
      detection = await inferRoadDamageFromUpload(file);
    } else {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          { success: false, error: 'Request must contain a valid image payload.' },
          { status: 400 },
        );
      }
      const imageUrl =
        typeof body === 'object' && body !== null && 'imageUrl' in body
          ? body.imageUrl
          : undefined;
      detection = await inferRoadDamage(imageUrl);
    }
    return NextResponse.json({ success: true, detection });
  } catch (error) {
    const status = error instanceof InferenceError ? error.statusCode : 500;
    const message = error instanceof Error ? error.message : 'Road damage detection failed.';
    console.error('Road damage detection failed:', error);
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
