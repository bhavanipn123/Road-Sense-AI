import type { BoundingBox, SeverityLevel } from '@/types';

export type VisualSeverity = 'High' | 'Medium' | 'Low' | 'Insufficient evidence';

// Presentation cutoff only; YOLO scores are not calibrated probabilities.
export const LOW_CONFIDENCE_THRESHOLD = 0.25;

export function isLowConfidence(confidence: number): boolean {
  return Number.isFinite(confidence) && confidence < LOW_CONFIDENCE_THRESHOLD;
}

export function estimateVisualSeverity(
  box: Pick<BoundingBox, 'label' | 'width' | 'height'>,
): VisualSeverity {
  if (
    !Number.isFinite(box.width) ||
    !Number.isFinite(box.height) ||
    box.width <= 0 ||
    box.height <= 0 ||
    box.width > 100 ||
    box.height > 100
  ) {
    return 'Insufficient evidence';
  }

  const coveragePercent = boxCoveragePercent(box);

  if (!Number.isFinite(coveragePercent) || coveragePercent >= 30) {
    return 'Insufficient evidence';
  }

  if (box.label === 'Pothole') {
    if (coveragePercent >= 5) return 'High';
    if (coveragePercent >= 2) return 'Medium';
    return 'Low';
  }

  if (box.label === 'Crack') {
    if (coveragePercent >= 6) return 'High';
    if (coveragePercent >= 1.5) return 'Medium';
    return 'Low';
  }

  return 'Insufficient evidence';
}

export function estimateReportSeverity(
  boxes: readonly Pick<BoundingBox, 'label' | 'width' | 'height'>[],
): SeverityLevel {
  let highest: VisualSeverity = 'Insufficient evidence';

  for (const box of boxes) {
    const severity = estimateVisualSeverity(box);
    if (severity === 'High') return 'High';
    if (severity === 'Medium') highest = 'Medium';
    if (severity === 'Low' && highest === 'Insufficient evidence') highest = 'Low';
  }

  return highest === 'Insufficient evidence' ? 'Needs review' : highest;
}

export function visualSeverityClasses(severity: VisualSeverity) {
  switch (severity) {
    case 'High':
      return {
        border: 'border-red-600',
        fill: 'bg-red-500/10',
        badge: 'bg-red-700 text-white',
        text: 'text-red-800',
        surface: 'bg-red-50',
      };
    case 'Medium':
      return {
        border: 'border-yellow-500',
        fill: 'bg-yellow-400/10',
        badge: 'bg-yellow-400 text-slate-950',
        text: 'text-yellow-900',
        surface: 'bg-yellow-50',
      };
    case 'Low':
      return {
        border: 'border-green-600',
        fill: 'bg-green-500/10',
        badge: 'bg-green-700 text-white',
        text: 'text-green-800',
        surface: 'bg-green-50',
      };
    case 'Insufficient evidence':
      return {
        border: 'border-yellow-500',
        fill: 'bg-yellow-400/10',
        badge: 'bg-yellow-400 text-slate-950',
        text: 'text-yellow-900',
        surface: 'bg-yellow-50',
      };
  }
}

export function visualSeverityColor(severity: VisualSeverity): string {
  switch (severity) {
    case 'High':
      return '#dc2626';
    case 'Medium':
      return '#eab308';
    case 'Low':
      return '#16a34a';
    case 'Insufficient evidence':
      return '#eab308';
  }
}

export function boxCoveragePercent(
  box: Pick<BoundingBox, 'width' | 'height'>,
): number {
  return (box.width * box.height) / 100;
}
