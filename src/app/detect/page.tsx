'use client';

import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, ImagePlus, LoaderCircle, RotateCcw } from 'lucide-react';
import { BoundingBox, PreprocessingMetadata } from '@/types';
import {
  estimateVisualSeverity,
  isLowConfidence,
  VisualSeverity,
  visualSeverityColor,
  visualSeverityClasses,
} from '@/lib/visual-severity';

interface DetectionResponse {
  damageType: 'Crack' | 'Pothole' | null;
  confidence: number | null;
  bboxes: BoundingBox[];
  modelLabel: string;
  preprocessing: PreprocessingMetadata;
}

const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const rddClasses = [
  { sourceClass: 'longitudinal_crack', title: 'Longitudinal Crack' },
  { sourceClass: 'transverse_crack', title: 'Transverse Crack' },
  { sourceClass: 'alligator_crack', title: 'Alligator Crack' },
  { sourceClass: 'pothole', title: 'Pothole' },
] as const;
const severityLevels: VisualSeverity[] = ['High', 'Medium', 'Low', 'Insufficient evidence'];

function classTitle(sourceClass?: string): string {
  switch (sourceClass) {
    case 'longitudinal_crack': return 'Longitudinal Crack';
    case 'transverse_crack': return 'Transverse Crack';
    case 'alligator_crack': return 'Alligator Crack';
    case 'pothole': return 'Pothole';
    default: return 'Road damage';
  }
}

function emptySeverityCounts(): Record<VisualSeverity, number> {
  return { High: 0, Medium: 0, Low: 0, 'Insufficient evidence': 0 };
}

export default function DetectPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const summary = useMemo(() => {
    const boxes = result?.bboxes ?? [];
    const classBreakdown = rddClasses.map((damageClass) => {
      const detections = boxes.filter((box) => box.sourceClass === damageClass.sourceClass);
      const severityCounts = emptySeverityCounts();
      for (const box of detections) {
        severityCounts[estimateVisualSeverity(box)] += 1;
      }
      return {
        ...damageClass,
        count: detections.length,
        present: detections.length > 0 ? 1 : 0,
        severityCounts,
      };
    });
    const severityCounts = emptySeverityCounts();
    for (const box of boxes) {
      severityCounts[estimateVisualSeverity(box)] += 1;
    }

    return {
      total: boxes.length,
      potholes: classBreakdown.find((item) => item.sourceClass === 'pothole')?.count ?? 0,
      cracks: classBreakdown
        .filter((item) => item.sourceClass !== 'pothole')
        .reduce((total, item) => total + item.count, 0),
      classBreakdown,
      severityCounts,
    };
  }, [result]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setResult(null);
    setError(null);
    if (selected && !supportedTypes.has(selected.type.toLowerCase())) {
      setFile(null);
      setPreviewUrl(null);
      setError('Choose a JPEG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (selected && selected.size > 15 * 1024 * 1024) {
      setFile(null);
      setPreviewUrl(null);
      setError('The image must be 15 MB or smaller.');
      event.target.value = '';
      return;
    }
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
  }

  async function detectDamage() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const body = new FormData();
      body.append('file', file, file.name);
      const response = await fetch('/api/detect', { method: 'POST', body, cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'The road-damage check failed.');
      }
      setResult(payload.detection as DetectionResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The road-damage check failed.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadAnnotatedImage() {
    const image = imageRef.current;
    if (!image || !result || !previewUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, 0, 0);
    const scale = Math.max(1, canvas.width / 1200);
    context.lineWidth = Math.max(3, 3 * scale);
    context.font = `600 ${Math.max(16, 17 * scale)}px Arial`;
    for (const box of result.bboxes) {
      const x = canvas.width * box.x / 100;
      const y = canvas.height * box.y / 100;
      const width = canvas.width * box.width / 100;
      const height = canvas.height * box.height / 100;
      const severity = estimateVisualSeverity(box);
      const color = visualSeverityColor(severity);
      context.strokeStyle = color;
      context.strokeRect(x, y, width, height);
      const confidenceLabel = isLowConfidence(box.confidence) ? ' · Low confidence' : '';
      const text = `${classTitle(box.sourceClass)} · Confidence ${(box.confidence * 100).toFixed(1)}%${confidenceLabel} · ${severity}`;
      const textWidth = context.measureText(text).width;
      const labelY = Math.max(0, y - 28 * scale);
      context.fillStyle = color;
      context.fillRect(x, labelY, textWidth + 16 * scale, 28 * scale);
      context.fillStyle = severity === 'Medium' || severity === 'Insufficient evidence'
        ? '#0f172a'
        : '#ffffff';
      context.fillText(text, x + 8 * scale, labelY + 20 * scale);
    }
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${file?.name.replace(/\.[^.]+$/, '') ?? 'roadsense'}-annotated.jpg`;
      anchor.click();
      URL.revokeObjectURL(url);
    }, 'image/jpeg', 0.94);
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">RoadSense AI</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Road damage detection</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
            Upload a road photo to check for potholes and the crack types supported by the current RDD2022 model.
            Boxes show model predictions; review them before using them in a report.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <label htmlFor="road-photo" className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/60 px-4 text-center hover:bg-blue-50">
            <ImagePlus className="mb-2 h-7 w-7 text-blue-700" aria-hidden="true" />
            <span className="font-semibold text-slate-800">Choose a road image</span>
            <span className="mt-1 text-sm text-slate-500">JPEG, PNG, or WebP, up to 15 MB</span>
            <input id="road-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} className="sr-only" />
          </label>

          {file && <p className="mt-3 truncate text-sm text-slate-600" title={file.name}>Selected: {file.name}</p>}

          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={detectDamage} disabled={!file || busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {busy ? 'Checking image…' : 'Detect road damage'}
            </button>
            {file && <button type="button" onClick={() => { setFile(null); setPreviewUrl(null); setResult(null); setError(null); }} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RotateCcw className="h-4 w-4" />Clear</button>}
          </div>

          {error && <div role="alert" className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        </section>

        {previewUrl && <section className="mt-7 space-y-6">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">{result ? 'Detection result' : 'Original image'}</h2>
              {result && <button type="button" onClick={downloadAnnotatedImage} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50"><Download className="h-4 w-4" />Download annotated image</button>}
            </div>
            <div className="relative mx-auto inline-block max-w-full align-top">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={imageRef} src={previewUrl} alt="Selected road" className="block max-h-[70vh] max-w-full rounded-lg object-contain" />
              {result && <div className="pointer-events-none absolute inset-0">
                {result.bboxes.map((box, index) => {
                  const severity = estimateVisualSeverity(box);
                  const colors = visualSeverityClasses(severity);
                  return <div key={box.id ?? index} className={`absolute border-2 ${colors.border} ${colors.fill}`} style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.width}%`, height: `${box.height}%` }}>
                    <span className={`absolute left-0 top-0 z-10 max-w-[min(90vw,320px)] whitespace-normal rounded px-1.5 py-1 text-[11px] leading-tight font-semibold shadow ${colors.badge}`}>
                      {classTitle(box.sourceClass)} · Confidence {(box.confidence * 100).toFixed(1)}%
                      {isLowConfidence(box.confidence) && ' · Low confidence'}
                      {' · Severity: '}{severity}
                    </span>
                  </div>;
                })}
              </div>}
            </div>
          </div>

          {result && <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Detection summary</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { label: 'Total damages', count: summary.total },
                { label: 'Potholes', count: summary.potholes },
                { label: 'Cracks', count: summary.cracks },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-sm text-slate-600">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{item.count}</p>
                </div>
              ))}
            </div>

            {summary.total === 0 && (
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                No supported detections were returned. The model can miss visible damage.
              </p>
            )}

            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Damage class</th>
                      <th className="px-3 py-2.5 font-semibold">Count</th>
                      <th className="px-3 py-2.5 font-semibold">Present</th>
                      <th className="px-3 py-2.5 font-semibold">Severity counts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.classBreakdown.map((item) => (
                      <tr key={item.sourceClass}>
                        <th className="px-3 py-2.5 font-medium text-slate-800">{item.title}</th>
                        <td className="px-3 py-2.5 text-slate-700">{item.count}</td>
                        <td className="px-3 py-2.5 text-slate-700">{item.present}</td>
                        <td className="px-3 py-2.5">
                          {item.count === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
                              {severityLevels.map((severity) => {
                                const count = item.severityCounts[severity];
                                if (count === 0) return null;
                                const colors = visualSeverityClasses(severity);
                                const label = severity === 'Insufficient evidence' ? 'Review' : severity;
                                return <span key={severity} className={colors.text}>{label} {count}</span>;
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-semibold text-slate-800">Severity summary</h3>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {severityLevels.map((severity) => {
                  const colors = visualSeverityClasses(severity);
                  const label = severity === 'Insufficient evidence' ? 'Needs review' : severity;
                  return (
                    <div key={severity} className={`rounded-lg px-3 py-2 ${colors.surface} ${colors.text}`}>
                      <p className="text-xs font-semibold">{label}</p>
                      <p className="mt-0.5 text-lg font-bold">{summary.severityCounts[severity]}</p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Severity uses normalized box area, not confidence. Pothole: Medium ≥2%, High ≥5%; crack: Medium ≥1.5%, High ≥6%. Smaller valid boxes are Low; boxes ≥30% or invalid need review. The model may miss or misclassify damage.
              </p>
            </div>
            <p className="mt-3 text-[11px] text-slate-400">{result.modelLabel} · {result.preprocessing.inferenceTimeMs} ms</p>
          </aside>}
        </section>}
      </div>
    </main>
  );
}
