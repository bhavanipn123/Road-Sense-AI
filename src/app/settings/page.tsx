'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Settings,
  Sliders,
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Cpu,
  Calculator,
  ShieldCheck,
  Save,
} from 'lucide-react';

export default function SettingsPage() {
  const [clusteringRadius, setClusteringRadius] = useState<number>(30);
  const [yoloThreshold, setYoloThreshold] = useState<number>(0.70);
  const [weightSeverity, setWeightSeverity] = useState<number>(40);
  const [weightReportCount, setWeightReportCount] = useState<number>(30);
  const [weightDamageType, setWeightDamageType] = useState<number>(20);
  const [weightRecency, setWeightRecency] = useState<number>(10);

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      setSaveMessage('Settings preview updated. These controls are not yet connected to runtime behavior.');
      setTimeout(() => setSaveMessage(null), 3000);
    }, 400);
  };

  const handleResetDatabase = async () => {
    const confirmReset = window.confirm(
      'Reset the sample road damage reports and teams to their original examples?'
    );
    if (!confirmReset) return;

    setIsSeeding(true);
    setSeedMessage(null);
    try {
      const res = await fetch('/api/seed', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setSeedMessage('Example road reports and teams restored.');
      } else {
        setSeedMessage('Could not restore example data: ' + data.error);
      }
    } catch (err: any) {
      setSeedMessage('Could not restore example data: ' + err.message);
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div data-section="dashboard" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="pb-4 border-b border-[#182c5d]">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-2">
            <Settings className="w-3.5 h-3.5" />
            Road team settings
          </div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            System Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Choose how nearby reports are grouped and how repair priorities are set.
          </p>
        </div>

        {saveMessage && (
          <div className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* SETTINGS FORM */}
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Section 1: Geospatial Clustering */}
          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[#162753]">
              <Layers className="w-5 h-5 text-blue-400" />
              <div>
                <h3 className="font-bold text-sm text-white">Group Nearby Reports</h3>
                <p className="text-[11px] text-slate-400">
                  Choose how close two reports must be to count as the same road problem.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-300">Nearby distance:</span>
                <span className="font-mono text-blue-400 font-bold">{clusteringRadius} Meters</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={clusteringRadius}
                onChange={(e) => setClusteringRadius(parseInt(e.target.value))}
                className="w-full accent-blue-500 bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">
                Default: 25–30 meters. Reports within this radius will increment report volume and join the parent cluster.
              </p>
            </div>
          </div>

          {/* Section 2: AI Vision Inference Parameters */}
          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[#162753]">
              <Cpu className="w-5 h-5 text-purple-400" />
              <div>
                <h3 className="font-bold text-sm text-white">Photo Check Setting</h3>
                <p className="text-[11px] text-slate-400">
                  Set how sure the photo check must be before it reports damage.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-300">Displayed slider value:</span>
                <span className="font-mono text-purple-400 font-bold">
                  {Math.round(yoloThreshold * 100)}% ({yoloThreshold.toFixed(2)})
                </span>
              </div>
              <input
                type="range"
                min="0.50"
                max="0.95"
                step="0.05"
                value={yoloThreshold}
                onChange={(e) => setYoloThreshold(parseFloat(e.target.value))}
                className="w-full accent-purple-500 bg-slate-800"
              />
              <p className="text-[11px] text-slate-400">
                Local inference uses a fixed 15% model-confidence cutoff. This slider is not connected to inference yet.
              </p>
            </div>
          </div>

          {/* Section 3: Priority Formula Weights */}
          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-[#162753]">
              <Calculator className="w-5 h-5 text-amber-400" />
              <div>
                <h3 className="font-bold text-sm text-white">What Sets Repair Priority</h3>
                <p className="text-[11px] text-slate-400">
                    Choose how much each factor counts. The total must add up to 100%.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  1. Damage Level: {weightSeverity}%
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weightSeverity}
                  onChange={(e) => setWeightSeverity(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  2. Number of Reports: {weightReportCount}%
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weightReportCount}
                  onChange={(e) => setWeightReportCount(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  3. Damage Type Weight: {weightDamageType}%
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weightDamageType}
                  onChange={(e) => setWeightDamageType(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  4. Report Age: {weightRecency}%
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weightRecency}
                  onChange={(e) => setWeightRecency(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white font-mono"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-400">
              Total:{' '}
              <strong
                className={
                  weightSeverity + weightReportCount + weightDamageType + weightRecency === 100
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }
              >
                {weightSeverity + weightReportCount + weightDamageType + weightRecency}%
              </strong>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-2 shadow-md transition"
            >
              <Save className="w-4 h-4" />
              Save Settings
            </button>
          </div>
        </form>

        {/* Sample report data */}
        <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-[#162753]">
            <Database className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-sm text-white">Sample Report Data</h3>
              <p className="text-[11px] text-slate-400">
                Restore the example road reports and teams. This replaces the current sample data.
              </p>
            </div>
          </div>

          {seedMessage && (
            <div className="p-3.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-300 text-xs">
              {seedMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleResetDatabase}
              disabled={isSeeding}
              className="px-4 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white flex items-center gap-2 shadow-md transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSeeding ? 'animate-spin' : ''}`} />
              {isSeeding ? 'Restoring examples...' : 'Restore Example Data'}
            </button>

            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl font-semibold text-xs bg-[#112048] hover:bg-[#1a2e61] border border-[#213b7a] text-slate-200 transition"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
