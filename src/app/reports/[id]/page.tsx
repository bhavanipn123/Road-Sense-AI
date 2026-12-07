'use client';

import React, { useState, useEffect, use } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  MapPin,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
  Cpu,
  Truck,
  FileCheck,
  User,
  ExternalLink,
  HelpCircle,
  Clock,
  ShieldAlert,
  Save,
  Printer,
} from 'lucide-react';
import { RoadDamageReport, RoadDamageCluster, MaintenanceTeam, MaintenanceWorker, RepairUpdate } from '@/types';
import ImageDetectionOverlay from '@/components/ImageDetectionOverlay';
import PriorityBreakdownModal from '@/components/PriorityBreakdownModal';
import { isLowConfidence } from '@/lib/visual-severity';
import { useRole } from '@/context/RoleContext';

export default function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { role } = useRole();
  const { id } = use(params);

  const [report, setReport] = useState<RoadDamageReport | null>(null);
  const [duplicates, setDuplicates] = useState<RoadDamageReport[]>([]);
  const [cluster, setCluster] = useState<RoadDamageCluster | null>(null);
  const [teams, setTeams] = useState<MaintenanceTeam[]>([]);
  const [workers, setWorkers] = useState<MaintenanceWorker[]>([]);
  const [repairUpdates, setRepairUpdates] = useState<RepairUpdate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Editable workflow state
  const [status, setStatus] = useState<string>('Open');
  const [assignedTeam, setAssignedTeam] = useState<string>('');
  const [assignedWorkerId, setAssignedWorkerId] = useState<string>('');
  const [repairInstructions, setRepairInstructions] = useState<string>('');
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [workUpdate, setWorkUpdate] = useState<string>('');
  const [beforePhoto, setBeforePhoto] = useState<string>('');
  const [afterPhoto, setAfterPhoto] = useState<string>('');
  const [workflowError, setWorkflowError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Breakdown modal
  const [breakdownModalOpen, setBreakdownModalOpen] = useState<boolean>(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const [res, teamsRes] = await Promise.all([
        fetch(`/api/reports/${id}`),
        fetch('/api/teams'),
      ]);

      const data = await res.json();
      const teamsData = await teamsRes.json();

      if (!data.success || !data.report) {
        throw new Error(data.error || 'Report not found');
      }

      setReport(data.report);
      setDuplicates(data.duplicates || []);
      setCluster(data.cluster || null);
      setRepairUpdates(data.repairUpdates || []);
      setStatus(data.report.status);
      setAssignedTeam(data.report.assignedTeam || '');
      setAssignedWorkerId(data.report.assignedWorkerId ? String(data.report.assignedWorkerId) : '');
      setRepairInstructions(data.report.repairInstructions || '');
      setResolutionNotes(data.report.resolutionNotes || '');

      if (teamsData.success) {
        setTeams(teamsData.teams);
        setWorkers(teamsData.workers || []);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [id]);

  const handleSaveWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report) return;

    setIsSaving(true);
    setSaveSuccess(false);
    setWorkflowError('');

    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          assignedTeam: assignedTeam || null,
          assignedWorkerId: assignedWorkerId ? Number(assignedWorkerId) : null,
          repairInstructions: repairInstructions || null,
          resolutionNotes: resolutionNotes || null,
          workUpdate: workUpdate || null,
          beforePhoto: beforePhoto || null,
          afterPhoto: afterPhoto || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to save repair progress.');
      }
      setReport(data.report);
      setWorkUpdate('');
      setBeforePhoto('');
      setAfterPhoto('');
      await loadReport();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Unable to save repair progress.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    setPhoto: React.Dispatch<React.SetStateAction<string>>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setWorkflowError('Repair photos must be JPEG, PNG, or WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setWorkflowError('Repair photos must be 2 MB or smaller.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.onerror = () => setWorkflowError('Unable to read the selected repair photo.');
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-400 space-y-3">
        <div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"></div>
        <p className="text-xs font-mono">Loading report...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-slate-300 space-y-4">
        <ShieldAlert className="w-12 h-12 text-red-400" />
        <h2 className="text-xl font-bold text-white">Report Not Found</h2>
        <p className="text-xs text-slate-400">{error || 'This report does not exist in the database.'}</p>
        <Link href="/reports" className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white">
          Back to Reports
        </Link>
      </div>
    );
  }

  const isLegacyDemo =
    report.preprocessing?.model.toLowerCase().includes('v8-roaddefect-nano') ||
    report.preprocessing?.model.toLowerCase().includes('not model inference') ||
    false;

  return (
    <div data-section="reports" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Back Link & Header */}
        <div className="flex flex-col gap-4 pb-4 border-b border-[#182c5d]">
          <div className="order-1 space-y-1.5">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Reports
            </Link>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight">
                {report.reportNumber}
              </h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  report.priorityLevel === 'High'
                    ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                    : report.priorityLevel === 'Medium'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                ★ {report.priorityScore} / 100 · {report.priorityLevel} Priority
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Reported {new Date(report.timestamp).toLocaleString()} • {isLegacyDemo ? 'Legacy demo record' : 'Photo inference complete'}
            </p>
          </div>

          {isLegacyDemo && (
            <div className="order-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              This existing seeded record is preserved, but its prefilled damage, severity, confidence, and boxes are demo data—not model inference.
            </div>
          )}

          <section className="order-3 rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">Repair progress</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Assigned team: <strong className="text-slate-700">{report.assignedTeam || workers.find((worker) => worker.id === report.assignedWorkerId)?.teamName || 'Not assigned'}</strong>
                  {' · '}
                  Worker: <strong className="text-slate-700">{workers.find((worker) => worker.id === report.assignedWorkerId)?.name || 'Not assigned'}</strong>
                </p>
              </div>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">{report.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(['Open', 'Assigned', 'In Progress', 'Resolved'] as const).map((stage, index) => {
                const stageIndex = ['Open', 'Assigned', 'In Progress', 'Resolved'].indexOf(report.status);
                const complete = report.status !== 'Rejected' && index <= stageIndex;
                return (
                  <div key={stage} className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold ${complete ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                    <span className={`mr-1 inline-block h-2 w-2 rounded-full ${complete ? 'bg-blue-500' : 'bg-slate-300'}`} />
                    {stage}
                  </div>
                );
              })}
            </div>
            {report.repairInstructions && (
              <div className="rounded-xl border border-pink-100 bg-pink-50/60 p-3 text-xs text-slate-700">
                <strong className="block text-slate-900">Repair instructions</strong>
                <p className="mt-1 whitespace-pre-wrap">{report.repairInstructions}</p>
              </div>
            )}
            {repairUpdates.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-800">Work updates</h3>
                {repairUpdates.map((update) => (
                  <article key={update.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] text-slate-500">{new Date(update.createdAt).toLocaleString()}</p>
                    {update.workUpdate && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{update.workUpdate}</p>}
                    {update.completionNotes && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-700"><strong>Completion notes:</strong> {update.completionNotes}</p>}
                    {(update.beforePhoto || update.afterPhoto) && (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        {update.beforePhoto && <figure><Image src={update.beforePhoto} alt="Before repair" width={640} height={360} unoptimized className="h-36 w-full rounded-lg object-cover" /><figcaption className="mt-1 text-[11px] text-slate-500">Before repair</figcaption></figure>}
                        {update.afterPhoto && <figure><Image src={update.afterPhoto} alt="After repair" width={640} height={360} unoptimized className="h-36 w-full rounded-lg object-cover" /><figcaption className="mt-1 text-[11px] text-slate-500">After repair</figcaption></figure>}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            {report.resolutionNotes && (
              <p className="text-xs text-slate-600"><strong>Latest completion notes:</strong> {report.resolutionNotes}</p>
            )}
          </section>

          <div className="order-2 flex items-center gap-2 self-end">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#112048] hover:bg-[#1a2e61] border border-[#213b7a] text-slate-200 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
            <Link
              href="/map"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition"
            >
              <MapPin className="w-3.5 h-3.5" />
              View on Map
            </Link>
          </div>
        </div>

        {/* TOP ROW: IMAGE ANALYSIS & KEY METRICS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: YOLO Image Overlay */}
          <div className="lg:col-span-7 space-y-4">
            <ImageDetectionOverlay
              imageUrl={report.imageUrl}
              originalImageUrl={report.originalImageUrl}
              damageType={report.damageType}
              confidence={report.confidence}
              bboxes={report.bboxes}
              preprocessing={report.preprocessing}
              statusMessage={
                isLegacyDemo
                  ? 'Legacy seeded demo values are not real model detections.'
                  : undefined
              }
            />

            {/* Bounding Box Table */}
            {!isLegacyDemo && report.bboxes && report.bboxes.length > 0 && (
              <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-2">
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Marked Damage Areas
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono text-left">
                    <thead className="text-slate-500 border-b border-slate-800">
                      <tr>
                        <th className="py-1.5">Class</th>
                        <th className="py-1.5">Model score (not severity)</th>
                        <th className="py-1.5">X (%)</th>
                        <th className="py-1.5">Y (%)</th>
                        <th className="py-1.5">Width (%)</th>
                        <th className="py-1.5">Height (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {report.bboxes.map((box, idx) => (
                        <tr key={box.id || idx}>
                          <td className="py-1.5 font-bold text-amber-400">
                            {box.label}
                            {box.sourceClass && (
                              <div className="font-normal text-[10px] text-slate-500">
                                {box.sourceClass} (class {box.classIndex})
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 text-emerald-400">
                            {Math.round((box.confidence || report.confidence) * 100)}%
                          </td>
                          <td className="py-1.5">{box.x}%</td>
                          <td className="py-1.5">{box.y}%</td>
                          <td className="py-1.5">{box.width}%</td>
                          <td className="py-1.5">{box.height}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right: Score Breakdown & Defect Dossier */}
          <div className="lg:col-span-5 space-y-6">
            {/* Transparent Priority Score Box */}
            <div className="p-5 rounded-2xl bg-[#0c1838] border border-[#234185] space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Priority Calculation
                </div>
                <button
                  onClick={() => setBreakdownModalOpen(true)}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Why this priority?
                </button>
              </div>

              <div className="flex items-baseline gap-3">
                <div className="text-4xl font-black text-amber-400">{report.priorityScore}</div>
                <div className="text-xs text-slate-400">/ 100 repair priority</div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    report.priorityLevel === 'High'
                      ? 'bg-red-500'
                      : report.priorityLevel === 'Medium'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${report.priorityScore}%` }}
                ></div>
              </div>

              {report.breakdown && (
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div className="p-2 rounded-lg bg-[#081228] border border-slate-800">
                    <span className="text-slate-400">Damage level (40%):</span>{' '}
                    <strong className="text-white">
                      {report.breakdown.severityWeighted === null
                        ? 'Not scored (needs review)'
                        : `+${report.breakdown.severityWeighted} pts`}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#081228] border border-slate-800">
                    <span className="text-slate-400">Reports (30%):</span>{' '}
                    <strong className="text-white">+{report.breakdown.reportCountWeighted} pts</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#081228] border border-slate-800">
                    <span className="text-slate-400">Damage type (20%):</span>{' '}
                    <strong className="text-white">+{report.breakdown.damageTypeWeighted} pts</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#081228] border border-slate-800">
                    <span className="text-slate-400">Report age (10%):</span>{' '}
                    <strong className="text-white">+{report.breakdown.recencyWeighted} pts</strong>
                  </div>
                </div>
              )}
              {report.severity === 'Needs review' && (
                <p className="text-[11px] leading-relaxed text-amber-200" role="note">
                  The 40% damage-level factor is excluded until review. This priority score can understate urgency.
                </p>
              )}
            </div>

            {/* Defect Overview Specifications */}
            <div className="p-5 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-3 text-xs">
              <h3 className="font-bold text-white text-sm pb-2 border-b border-slate-800">
                Report Details
              </h3>

              <div className="space-y-2 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Damage type:</span>
                  <span className="font-bold text-white">{report.damageType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Damage level:</span>
                  <span
                    className={`font-bold ${
                      report.severity === 'High'
                        ? 'text-red-400'
                        : report.severity === 'Medium'
                        ? 'text-amber-400'
                        : report.severity === 'Needs review'
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }`}
                  >
                    {report.severity}
                  </span>
                </div>
                {!isLegacyDemo && report.severity !== 'Needs review' && (
                  <p className="text-[10px] text-slate-500">
                    Image-based estimate from model boxes; confidence is separate and this does not measure depth or physical dimensions.
                  </p>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Detection score (not severity):</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    {isLegacyDemo ? 'Demo data—not a model score' : `${Math.round(report.confidence * 100)}%`}
                  </span>
                </div>
                {!isLegacyDemo && isLowConfidence(report.confidence) && (
                  <div className="text-right text-[11px] font-semibold text-amber-300">Low confidence</div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Street / Road:</span>
                  <span className="font-semibold text-white">{report.roadName}</span>
                </div>
                {report.landmark && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Landmark:</span>
                    <span className="text-slate-300">{report.landmark}</span>
                  </div>
                )}
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">GPS Coordinates:</span>
                  <span className="text-blue-300">
                    {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reported By:</span>
                  <span className="text-slate-300">
                    {report.reportedByName || 'Citizen Public Camera'}
                  </span>
                </div>
              </div>
            </div>

            {/* WORKFLOW DISPATCH & RESOLUTION FORM */}
            {role !== 'citizen' && <form
              onSubmit={handleSaveWorkflow}
              className="p-5 rounded-2xl bg-[#0e1b3d] border border-[#213b7a] space-y-4 text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#1b2f63]">
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-400" />
                  Repair Team and Status
                </h3>
                {saveSuccess && (
                  <span className="text-emerald-400 font-bold text-[11px] animate-pulse">
                    ✓ Saved!
                  </span>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Status:</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="Open">Open (Waiting for review)</option>
                  <option value="Assigned">Assigned to a team</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved (Repair complete)</option>
                  <option value="Rejected">Closed (No damage found)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Assigned Repair Team:
                </label>
                <select
                  value={assignedTeam}
                  onChange={(e) => {
                    setAssignedTeam(e.target.value);
                    if (e.target.value && status === 'Open') setStatus('Assigned');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">-- Unassigned --</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.district})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Assigned Worker:</label>
                <select
                  value={assignedWorkerId}
                  onChange={(e) => {
                    setAssignedWorkerId(e.target.value);
                    if (e.target.value && status === 'Open') setStatus('Assigned');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">-- Unassigned --</option>
                  {workers.map((worker) => (
                    <option key={worker.id} value={worker.id}>
                      {worker.name} · {worker.role} ({worker.availability})
                    </option>
                  ))}
                </select>
                {workers.length === 0 && <p className="mt-1 text-[11px] text-slate-500">No worker records yet. Add workers from the Teams page.</p>}
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Repair Instructions:</label>
                <textarea
                  rows={2}
                  value={repairInstructions}
                  onChange={(e) => setRepairInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Describe the planned repair work..."
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Work Update:</label>
                <textarea
                  rows={3}
                  value={workUpdate}
                  onChange={(e) => setWorkUpdate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Record inspection, crew dispatch, materials used, or repair progress..."
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-slate-300">
                  Before repair photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handlePhotoChange(event, setBeforePhoto)} className="block w-full text-[11px] text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-blue-700" />
                  {beforePhoto && <Image src={beforePhoto} alt="Selected before repair" width={320} height={180} unoptimized className="h-24 rounded-lg object-cover" />}
                </label>
                <label className="space-y-1 text-slate-300">
                  After repair photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handlePhotoChange(event, setAfterPhoto)} className="block w-full text-[11px] text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-blue-700" />
                  {afterPhoto && <Image src={afterPhoto} alt="Selected after repair" width={320} height={180} unoptimized className="h-24 rounded-lg object-cover" />}
                </label>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Completion Notes:
                </label>
                <textarea
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Record patch material, crew dispatch time, completion inspection verification..."
                />
              </div>

              {report.resolvedAt && (
                <div className="text-[11px] text-emerald-400 font-mono">
                  Resolved on: {new Date(report.resolvedAt).toLocaleString()}
                </div>
              )}

              {workflowError && <p role="alert" className="text-xs font-semibold text-red-600">{workflowError}</p>}

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2.5 rounded-xl font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center gap-1.5 transition shadow-md"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Updating...' : 'Save Workflow Updates'}
              </button>
            </form>}
          </div>
        </div>

        {/* CLUSTER & DUPLICATE REPORTS TIMELINE */}
        {duplicates.length > 0 && (
          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#182c5d]">
              <div>
                <h3 className="font-bold text-base text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  Reports About This Same Place ({duplicates.length + 1} total)
                </h3>
                <p className="text-xs text-slate-400">
                  These reports were sent from nearby locations and grouped together.
                </p>
              </div>
              {cluster && (
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  {cluster.id}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="p-3.5 rounded-xl bg-[#081228] border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-blue-400">{dup.reportNumber}</span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(dup.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-slate-300 font-medium">{dup.roadName}</div>
                  {dup.notes && (
                    <p className="text-[11px] text-slate-400 italic">&ldquo;{dup.notes}&rdquo;</p>
                  )}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[10px] text-slate-500">
                    <span>By: {dup.reportedByName || 'Citizen Reporter'}</span>
                    <Link
                      href={`/reports/${dup.id}`}
                      className="text-blue-400 hover:text-blue-300 font-semibold"
                    >
                      View Report →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Breakdown modal */}
        {report.breakdown && (
          <PriorityBreakdownModal
            breakdown={report.breakdown}
            reportNumber={report.reportNumber}
            isOpen={breakdownModalOpen}
            onClose={() => setBreakdownModalOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
