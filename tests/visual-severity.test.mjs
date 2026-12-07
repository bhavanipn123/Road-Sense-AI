import assert from 'node:assert/strict';
import test from 'node:test';
import {
  boxCoveragePercent,
  estimateReportSeverity,
  estimateVisualSeverity,
  isLowConfidence,
} from '../src/lib/visual-severity.ts';

test('computes box coverage as a fraction of the image area', () => {
  assert.equal(boxCoveragePercent({ width: 20, height: 10 }), 2);
});

test('uses bounded box coverage for pothole severity, independently of confidence', () => {
  const box = { label: 'Pothole', width: 10, height: 50 };
  assert.equal(estimateVisualSeverity(box), 'High');
  assert.equal(
    estimateVisualSeverity({ ...box, confidence: 0.01 }),
    estimateVisualSeverity({ ...box, confidence: 0.99 }),
  );
  assert.equal(estimateVisualSeverity({ ...box, width: 10, height: 20 }), 'Medium');
  assert.equal(estimateVisualSeverity({ ...box, width: 2, height: 20 }), 'Low');
  assert.equal(estimateVisualSeverity({ ...box, width: 100, height: 100 }), 'Insufficient evidence');
});

test('uses bounded box coverage for crack severity without using confidence', () => {
  const box = { label: 'Crack', width: 20, height: 30 };
  assert.equal(estimateVisualSeverity(box), 'High');
  assert.equal(estimateVisualSeverity({ ...box, width: 10, height: 20 }), 'Medium');
  assert.equal(estimateVisualSeverity({ ...box, width: 2, height: 20 }), 'Low');
  assert.equal(estimateVisualSeverity({ ...box, width: 100, height: 100 }), 'Insufficient evidence');
});

test('requires supported damage evidence and valid box dimensions', () => {
  assert.equal(
    estimateVisualSeverity({ label: 'Other', width: 20, height: 30 }),
    'Insufficient evidence',
  );
  assert.equal(
    estimateVisualSeverity({ label: 'Crack', width: Number.NaN, height: 30 }),
    'Insufficient evidence',
  );
});

test('aggregates all detections and returns Needs review only when no box is usable', () => {
  assert.equal(
    estimateReportSeverity([
      { label: 'Pothole', width: 1, height: 10 },
      { label: 'Crack', width: 20, height: 30 },
    ]),
    'High',
  );
  assert.equal(
    estimateReportSeverity([{ label: 'Crack', width: 100, height: 100 }]),
    'Needs review',
  );
});

test('flags low model scores separately from severity', () => {
  assert.equal(isLowConfidence(0.249), true);
  assert.equal(isLowConfidence(0.25), false);
  assert.equal(isLowConfidence(0.99), false);
});
