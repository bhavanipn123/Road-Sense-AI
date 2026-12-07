'use client';

import React, { useState } from 'react';
import { BoundingBox, PreprocessingMetadata, DamageType } from '@/types';
import { Eye, Layers, Cpu, Scan, CheckCircle } from 'lucide-react';
import { estimateVisualSeverity, isLowConfidence, visualSeverityClasses } from '@/lib/visual-severity';

interface Props {
  imageUrl: string;
  originalImageUrl?: string;
  bboxes?: BoundingBox[];
  preprocessing?: PreprocessingMetadata;
  damageType: DamageType;
  confidence: number;
  statusMessage?: string;
}

export default function ImageDetectionOverlay({
  imageUrl,
  originalImageUrl,
  bboxes = [],
  preprocessing,
  damageType,
  confidence,
  statusMessage,
}: Props) {
  const [showBoxes, setShowBoxes] = useState(true);
  const [activeTab, setActiveTab] = useState<'annotated' | 'original'>('annotated');
  const [imageAspectRatio, setImageAspectRatio] = useState(4 / 3);
  const frameAspectRatio = 4 / 3;
  const imageWidth = imageAspectRatio >= frameAspectRatio ? 100 : imageAspectRatio / frameAspectRatio * 100;
  const imageHeight = imageAspectRatio >= frameAspectRatio ? frameAspectRatio / imageAspectRatio * 100 : 100;
  const isLegacyDemo =
    preprocessing?.model.includes('v8-RoadDefect-Nano') ||
    preprocessing?.model.toLowerCase().includes('not model inference') ||
    false;
  const displayBoxes = isLegacyDemo ? [] : bboxes;

  return (
    <div className="space-y-3">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0e1b3d] border border-[#1b2f63]">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActiveTab('annotated')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'annotated'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            Damage Check
          </button>
          <button
            onClick={() => setActiveTab('original')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'original'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Original Photo
          </button>
        </div>

        {activeTab === 'annotated' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowBoxes(!showBoxes)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                showBoxes
                  ? 'bg-slate-700 text-slate-200 border-slate-500'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {showBoxes ? 'Hide Marked Areas' : 'Show Marked Areas'}
            </button>
          </div>
        )}
      </div>

      {/* Main Image Frame */}
      <div className="relative aspect-4/3 w-full rounded-2xl overflow-hidden bg-slate-950 border border-[#213b7a] shadow-xl group">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeTab === 'original' && originalImageUrl ? originalImageUrl : imageUrl}
          alt={damageType === 'Other' ? 'Road image' : `Road damage ${damageType}`}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth > 0 && naturalHeight > 0) setImageAspectRatio(naturalWidth / naturalHeight);
          }}
          className="w-full h-full object-contain transition duration-300"
        />

        {/* Bounding Box Overlays */}
        {activeTab === 'annotated' && displayBoxes.length > 0 && showBoxes && (
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute left-1/2 top-1/2"
              style={{ width: `${imageWidth}%`, height: `${imageHeight}%`, transform: 'translate(-50%, -50%)' }}
            >
            {displayBoxes.map((box, idx) => {
              const severity = estimateVisualSeverity(box);
              const colors = visualSeverityClasses(severity);
              return (
                <div
                  key={box.id || idx}
                  className={`absolute border-2 ${colors.border} ${colors.fill} rounded-md transition-all shadow-lg animate-in fade-in duration-300`}
                  style={{
                    left: `${box.x}%`,
                    top: `${box.y}%`,
                    width: `${box.width}%`,
                    height: `${box.height}%`,
                  }}
                >
                  {/* Label badge */}
                  <div
                    className={`absolute -top-6 left-0 px-2 py-0.5 rounded text-[10px] font-mono tracking-tight flex items-center gap-1 shadow-md whitespace-nowrap ${colors.badge}`}
                  >
                    <span>{box.label}</span>
                    <span className="opacity-90 font-bold">Confidence: {(box.confidence * 100).toFixed(1)}%</span>
                    {isLowConfidence(box.confidence) && <span>Low confidence</span>}
                    <span>Severity: {severity}</span>
                  </div>

                  {/* Corner targets */}
                  <div className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-white"></div>
                  <div className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-white"></div>
                  <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-white"></div>
                  <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-white"></div>
                </div>
              );
            })}

            {/* Model Watermark / Badge */}
            <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-black/80 backdrop-blur-md border border-slate-700/80 text-[10px] text-slate-300 font-mono flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-blue-400" />
              <span>Road damage photo check</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle className="w-3 h-3" /> Photo Check Match: {(confidence * 100).toFixed(1)}%
              </span>
            </div>
            </div>
          </div>
        )}
        {activeTab === 'annotated' && displayBoxes.length === 0 && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg bg-black/80 px-3 py-2 text-xs text-slate-200">
            {statusMessage ||
              (isLegacyDemo
                ? 'Legacy demo record: its stored detections were not produced by model inference.'
                : 'No supported road damage was detected with sufficient confidence.')}
          </div>
        )}
      </div>

      {/* Preprocessing Diagnostics Drawer */}
      {preprocessing && activeTab === 'annotated' && (
        <div className="p-3.5 rounded-xl bg-[#091228] border border-[#1b2f63] text-xs space-y-2">
          <div className="flex items-center justify-between text-slate-300 font-semibold pb-1.5 border-b border-slate-800">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-blue-400" />
              Photo Check Details
            </span>
            <span className="text-emerald-400 font-mono text-[11px]">
              {isLegacyDemo ? 'Legacy demo data' : `Check time: ${preprocessing.inferenceTimeMs} ms`}
            </span>
          </div>

          {isLegacyDemo ? (
            <p className="text-[11px] text-yellow-300">
              Stored example detections and confidence values are not real inference results.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-400 font-mono">
              <div>
                <span className="text-slate-500">Photo size:</span>{' '}
                <span className="text-slate-200">{preprocessing.resizedDimensions}</span>
              </div>
              <div>
                <span className="text-slate-500">Photo cleanup:</span>{' '}
                <span className="text-slate-200">{preprocessing.noiseRemoval}</span>
              </div>
              <div>
                <span className="text-slate-500">Equalization:</span>{' '}
                <span className="text-slate-200">{preprocessing.contrastEnhancement}</span>
              </div>
              <div>
                <span className="text-slate-500">Color Space:</span>{' '}
                <span className="text-slate-200">{preprocessing.colorSpace}</span>
              </div>
              <div>
                <span className="text-slate-500">Model:</span>{' '}
                <span className="text-slate-200">{preprocessing.model}</span>
              </div>
              <div>
                <span className="text-slate-500">Low-confidence cue:</span>{' '}
                <span className="text-slate-200">model score below 25%; not a calibrated probability</span>
              </div>
            </div>
          )}
          {!isLegacyDemo && displayBoxes.length > 0 && (
            <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-400">
              Image-based triage only; confidence does not determine severity. Pothole: High at 5%–&lt;30% box coverage, Medium at 2%–&lt;5%, otherwise Low. Crack: High at 6%–&lt;30%, Medium at 1.5%–&lt;6%, otherwise Low. Invalid or ≥30% boxes are insufficient evidence because localization may be poor. Coverage is the predicted rectangle&apos;s share of the image, not measured damaged area; this does not estimate depth or physical dimensions. Scores below 25% are marked low confidence; this is a display cue, not a calibrated probability.
              <div className="mt-1 flex flex-wrap gap-3 font-semibold">
                <span className="text-red-400">High</span><span className="text-yellow-400">Medium / review</span><span className="text-green-400">Low</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
