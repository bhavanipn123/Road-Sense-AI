'use client';

import React from 'react';
import { PriorityBreakdown, PriorityLevel } from '@/types';
import { HelpCircle, X, CheckCircle2, AlertTriangle, Flame } from 'lucide-react';

interface Props {
  breakdown: PriorityBreakdown;
  reportNumber?: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function PriorityBreakdownModal({
  breakdown,
  reportNumber,
  isOpen,
  onClose,
}: Props) {
  if (!isOpen) return null;

  const getLevelBadge = (level: PriorityLevel) => {
    switch (level) {
      case 'High':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/40">
            <Flame className="w-3.5 h-3.5 text-red-400" />
            High Priority ({breakdown.totalScore} / 100)
          </span>
        );
      case 'Medium':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            Medium Priority ({breakdown.totalScore} / 100)
          </span>
        );
      case 'Low':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Low Priority ({breakdown.totalScore} / 100)
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#0e1a3b] border border-[#213b7a] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative text-white">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#1b2f63]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
              <HelpCircle className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">Why This Priority?</h3>
              <p className="text-xs text-slate-400 font-mono">
                {reportNumber ? `Report #${reportNumber}` : 'Transparent Scoring Breakdown'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Score Banner */}
        <div className="mt-4 p-4 rounded-xl bg-[#14234c] border border-[#264183] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Total Calculated Score
            </div>
            <div className="text-3xl font-extrabold text-white mt-0.5">
              {breakdown.totalScore}
              <span className="text-sm font-normal text-slate-400"> / 100</span>
            </div>
          </div>
          <div>{getLevelBadge(breakdown.level)}</div>
        </div>

        {/* Breakdown Items */}
        <div className="mt-5 space-y-3.5">
          {/* Factor 1: Severity (40%) */}
          <div className="p-3 rounded-xl bg-[#091228] border border-[#1b2f63]/80">
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-200">
                1. Damage Level <span className="text-blue-400 font-normal">(40% of score)</span>
              </span>
              <span className="font-mono font-bold text-amber-400">
                {breakdown.severityWeighted === null ? 'Not scored' : `+${breakdown.severityWeighted} pts`}
              </span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              {breakdown.severityScore !== null && (
                <div
                  className="bg-red-500 h-2 rounded-full transition-all duration-500"
                  style={{ width: `${breakdown.severityScore}%` }}
                ></div>
              )}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>
                {breakdown.severityScore === null
                  ? 'Not scored until damage is reviewed'
                  : `Level score: ${breakdown.severityScore} / 100`}
              </span>
              {breakdown.severityScore !== null && <span>Share: {breakdown.severityScore} × 0.40</span>}
            </div>
          </div>
          {breakdown.severityScore === null && (
            <p className="text-[11px] leading-relaxed text-amber-200" role="note">
              The 40% damage-level factor is excluded until review. The current score can understate urgency.
            </p>
          )}

          {/* Factor 2: Report Count (30%) */}
          <div className="p-3 rounded-xl bg-[#091228] border border-[#1b2f63]/80">
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-200">
                2. Number of Reports <span className="text-blue-400 font-normal">(30% of score)</span>
              </span>
              <span className="font-mono font-bold text-amber-400">
                +{breakdown.reportCountWeighted} pts
              </span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${breakdown.reportCountScore}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>Report count score: {breakdown.reportCountScore} / 100</span>
              <span>Share: {breakdown.reportCountScore} × 0.30</span>
            </div>
          </div>

          {/* Factor 3: Damage Type (20%) */}
          <div className="p-3 rounded-xl bg-[#091228] border border-[#1b2f63]/80">
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-200">
                3. Damage Type <span className="text-blue-400 font-normal">(20% of score)</span>
              </span>
              <span className="font-mono font-bold text-amber-400">
                +{breakdown.damageTypeWeighted} pts
              </span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-purple-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${breakdown.damageTypeScore}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>Damage type score: {breakdown.damageTypeScore} / 100</span>
              <span>Share: {breakdown.damageTypeScore} × 0.20</span>
            </div>
          </div>

          {/* Factor 4: Recency (10%) */}
          <div className="p-3 rounded-xl bg-[#091228] border border-[#1b2f63]/80">
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-200">
                4. Recency & Incident Age <span className="text-blue-400 font-normal">(10% Weight)</span>
              </span>
              <span className="font-mono font-bold text-amber-400">
                +{breakdown.recencyWeighted} pts
              </span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                style={{ width: `${breakdown.recencyScore}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>Report age score: {breakdown.recencyScore} / 100</span>
              <span>Share: {breakdown.recencyScore} × 0.10</span>
            </div>
          </div>
        </div>

        {/* Transparent Formula Citation */}
        <div className="mt-4 p-3 rounded-xl bg-blue-950/40 border border-blue-800/40 text-[11px] text-slate-300">
          <div className="font-semibold text-blue-300 mb-0.5">How the score is set:</div>
          <p className="font-mono text-[10px] text-slate-400">
            priorityScore = (severity × 0.40) + (reports × 0.30) + (type × 0.20) + (recency × 0.10)
          </p>
        </div>

        {/* Footer */}
        <div className="mt-5 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition"
          >
            Close Breakdown
          </button>
        </div>
      </div>
    </div>
  );
}
