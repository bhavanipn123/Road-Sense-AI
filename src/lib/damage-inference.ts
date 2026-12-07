import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BoundingBox, DamageType, PreprocessingMetadata } from '@/types';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const INFERENCE_TIMEOUT_MS = 60_000;
const PUBLIC_DIRECTORY = path.resolve(process.cwd(), 'public');
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const CLASS_BY_MODEL: Record<string, Record<number, { name: string; label: 'Crack' | 'Pothole' }>> = {
  'rdd2022-road-damage': {
    0: { name: 'longitudinal_crack', label: 'Crack' },
    1: { name: 'transverse_crack', label: 'Crack' },
    2: { name: 'alligator_crack', label: 'Crack' },
    3: { name: 'pothole', label: 'Pothole' },
  },
};

export interface DamageInferenceResult {
  damageType: DamageType | null;
  confidence: number | null;
  bboxes: BoundingBox[];
  modelLabel: string;
  preprocessing: PreprocessingMetadata;
}

export class InferenceError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
    this.name = 'InferenceError';
  }
}

function assertImageSize(buffer: Buffer): void {
  if (!buffer.length) {
    throw new InferenceError('The selected photo is empty.', 400);
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new InferenceError('Photo must be 15 MB or smaller.', 413);
  }
}

async function readImage(imageUrl: unknown): Promise<{
  buffer: Buffer;
  contentType: string;
  filename: string;
}> {
  if (typeof imageUrl !== 'string' || !imageUrl) {
    throw new InferenceError('Select a JPEG, PNG, or WebP photo to check.', 400);
  }

  if (imageUrl.startsWith('data:')) {
    const match = imageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
    if (!match) {
      throw new InferenceError('Photo must be a JPEG, PNG, or WebP image.', 400);
    }
    const contentType = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    assertImageSize(buffer);
    return {
      buffer,
      contentType,
      filename: `upload.${contentType === 'image/jpeg' ? 'jpg' : contentType.split('/')[1]}`,
    };
  }

  if (!imageUrl.startsWith('/') || imageUrl.startsWith('//')) {
    throw new InferenceError('Only uploaded photos and local project images can be checked.', 400);
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(imageUrl, 'http://localhost').pathname);
  } catch {
    throw new InferenceError('The selected photo path is invalid.', 400);
  }
  const filePath = path.resolve(PUBLIC_DIRECTORY, `.${pathname}`);
  const relativePath = path.relative(PUBLIC_DIRECTORY, filePath);
  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new InferenceError('The selected photo path is invalid.', 400);
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = extension === '.jpg' || extension === '.jpeg'
    ? 'image/jpeg'
    : extension === '.png'
    ? 'image/png'
    : extension === '.webp'
    ? 'image/webp'
    : '';
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new InferenceError('Photo must be a JPEG, PNG, or WebP image.', 400);
  }

  let buffer: Buffer;
  try {
    buffer = await readFile(filePath);
  } catch {
    throw new InferenceError('The selected photo could not be read from the project.', 400);
  }
  assertImageSize(buffer);
  return { buffer, contentType, filename: path.basename(filePath) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseInferenceResult(value: unknown): DamageInferenceResult {
  if (!isRecord(value) || !Array.isArray(value.bboxes) || !isRecord(value.preprocessing)) {
    throw new InferenceError('Inference service returned an invalid response.', 502);
  }

  const parsedBboxes: BoundingBox[] = value.bboxes.map((item) => {
    const sourceModel = isRecord(item) && typeof item.sourceModel === 'string'
      ? item.sourceModel
      : typeof value.modelLabel === 'string' && value.modelLabel.includes('RDD2022')
      ? 'rdd2022-road-damage'
      : undefined;
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      (item.label !== 'Crack' && item.label !== 'Pothole') ||
      typeof item.sourceClass !== 'string' ||
      !sourceModel ||
      !isFiniteNumber(item.classIndex) ||
      !Number.isInteger(item.classIndex) ||
      !CLASS_BY_MODEL[sourceModel]?.[item.classIndex] ||
      CLASS_BY_MODEL[sourceModel][item.classIndex].name !== item.sourceClass ||
      CLASS_BY_MODEL[sourceModel][item.classIndex].label !== item.label ||
      !isFiniteNumber(item.x) ||
      !isFiniteNumber(item.y) ||
      !isFiniteNumber(item.width) ||
      !isFiniteNumber(item.height) ||
      !isFiniteNumber(item.confidence) ||
      item.x < 0 ||
      item.y < 0 ||
      item.width < 0 ||
      item.height < 0 ||
      item.x + item.width > 100.01 ||
      item.y + item.height > 100.01 ||
      item.confidence < 0 ||
      item.confidence > 1
    ) {
      throw new InferenceError('Inference service returned an invalid detection.', 502);
    }
    return {
      id: item.id,
      label: item.label,
      sourceClass: item.sourceClass,
      sourceModel,
      classIndex: item.classIndex,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      confidence: item.confidence,
    };
  });
  // The RDD2022 service already performs class-aware NMS. Preserve every
  // validated service detection so distinct crack classes are not discarded
  // merely because the UI groups them under the shared "Crack" label.
  const bboxes = parsedBboxes;

  const preprocessing = value.preprocessing;
  if (
    typeof value.modelLabel !== 'string' ||
    (value.damageType !== null && value.damageType !== 'Crack' && value.damageType !== 'Pothole') ||
    (value.confidence !== null && !isFiniteNumber(value.confidence)) ||
    typeof preprocessing.resizedDimensions !== 'string' ||
    typeof preprocessing.noiseRemoval !== 'string' ||
    typeof preprocessing.contrastEnhancement !== 'string' ||
    typeof preprocessing.colorSpace !== 'string' ||
    !isFiniteNumber(preprocessing.inferenceTimeMs) ||
    typeof preprocessing.model !== 'string'
  ) {
    throw new InferenceError('Inference service returned invalid inference metadata.', 502);
  }

  if (
    (bboxes.length === 0 && (value.damageType !== null || value.confidence !== null)) ||
    (bboxes.length > 0 && (value.damageType !== bboxes[0].label || value.confidence !== bboxes[0].confidence))
  ) {
    throw new InferenceError('Inference service returned inconsistent detection results.', 502);
  }

  return {
    damageType: value.damageType,
    confidence: value.confidence,
    bboxes,
    modelLabel: value.modelLabel,
    preprocessing: {
      resizedDimensions: preprocessing.resizedDimensions,
      noiseRemoval: preprocessing.noiseRemoval,
      contrastEnhancement: preprocessing.contrastEnhancement,
      colorSpace: preprocessing.colorSpace,
      inferenceTimeMs: preprocessing.inferenceTimeMs,
      model: preprocessing.model,
    },
  };
}

async function requestInference(
  buffer: Buffer,
  contentType: string,
  filename: string,
): Promise<DamageInferenceResult> {
  const baseUrl = (process.env.ROADSENSE_INFERENCE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const formData = new FormData();
  formData.append('file', new Blob([new Uint8Array(buffer)], { type: contentType }), filename);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/predict`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(INFERENCE_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new InferenceError(
        'The road-damage check took longer than 60 seconds. Check that the local inference service is running, then retry.',
        504,
      );
    }
    throw new InferenceError(
      'The road-damage inference service is unavailable. Start the local Python service at http://127.0.0.1:8000, or check ROADSENSE_INFERENCE_URL, then retry.',
      503,
    );
  }

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new InferenceError('Inference service returned an unreadable response.', 502);
  }

  if (!response.ok) {
    const detail = isRecord(responseBody) && typeof responseBody.detail === 'string'
      ? responseBody.detail
      : 'Road damage inference failed.';
    throw new InferenceError(detail, response.status >= 500 ? 503 : response.status);
  }

  return parseInferenceResult(responseBody);
}

export async function inferRoadDamage(imageUrl: unknown): Promise<DamageInferenceResult> {
  const image = await readImage(imageUrl);
  return requestInference(image.buffer, image.contentType, image.filename);
}

export async function inferRoadDamageFromUpload(file: File): Promise<DamageInferenceResult> {
  const contentType = file.type.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new InferenceError('Photo must be a JPEG, PNG, or WebP image.', 400);
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  assertImageSize(buffer);
  return requestInference(buffer, contentType, file.name || 'upload');
}
