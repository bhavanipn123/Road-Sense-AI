'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  Truck,
  Phone,
  MapPin,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { MaintenanceTeam, MaintenanceWorker, RoadDamageReport } from '@/types';
import { useRole } from '@/context/RoleContext';

export default function TeamsPage() {
  const { role } = useRole();
  const [teams, setTeams] = useState<MaintenanceTeam[]>([]);
  const [workers, setWorkers] = useState<MaintenanceWorker[]>([]);
  const [assignedReports, setAssignedReports] = useState<RoadDamageReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState('');
  const [workerForm, setWorkerForm] = useState({
    name: '',
    role: '',
    contact: '',
    availability: 'Available' as MaintenanceWorker['availability'],
    teamId: '',
  });
  const [editingWorkerId, setEditingWorkerId] = useState<number | null>(null);
  const [showWorkerForm, setShowWorkerForm] = useState(false);
  const [workerError, setWorkerError] = useState('');
  const [savingWorker, setSavingWorker] = useState(false);

  // Quick Resolve modal
  const [resolveModalReport, setResolveModalReport] = useState<RoadDamageReport | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [resolveError, setResolveError] = useState('');
  const [isResolving, setIsResolving] = useState<boolean>(false);

  const loadTeamsData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [teamsRes, reportsRes] = await Promise.all([
        fetch('/api/teams'),
        fetch('/api/reports'),
      ]);
      const teamsData = await teamsRes.json();
      const reportsData = await reportsRes.json();

      if (!teamsRes.ok || !teamsData.success) {
        throw new Error(teamsData.error || 'Unable to load maintenance workers.');
      }
      if (!reportsRes.ok || !reportsData.success) {
        throw new Error(reportsData.error || 'Unable to load assigned reports.');
      }
      setTeams(teamsData.teams);
      setWorkers(teamsData.workers || []);
      const assigned = reportsData.reports.filter((r: RoadDamageReport) => r.assignedTeam || r.assignedWorkerId);
      setAssignedReports(assigned);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load maintenance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeamsData();
  }, []);

  const resetWorkerForm = () => {
    setWorkerForm({ name: '', role: '', contact: '', availability: 'Available', teamId: '' });
    setEditingWorkerId(null);
    setShowWorkerForm(false);
    setWorkerError('');
  };

  const handleWorkerSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setWorkerError('');
    setSavingWorker(true);
    try {
      const response = await fetch(editingWorkerId ? `/api/teams/${editingWorkerId}` : '/api/teams', {
        method: editingWorkerId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...workerForm, teamId: workerForm.teamId || null }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Unable to save worker.');
      }
      resetWorkerForm();
      await loadTeamsData();
    } catch (error) {
      setWorkerError(error instanceof Error ? error.message : 'Unable to save worker.');
    } finally {
      setSavingWorker(false);
    }
  };

  const editWorker = (worker: MaintenanceWorker) => {
    setWorkerForm({
      name: worker.name,
      role: worker.role,
      contact: worker.contact,
      availability: worker.availability,
      teamId: worker.teamId || '',
    });
    setEditingWorkerId(worker.id);
    setShowWorkerForm(true);
    setWorkerError('');
  };

  const handleResolve = async () => {
    if (!resolveModalReport) return;
    if (!resolutionNotes.trim()) {
      setResolveError('Completion notes are required before resolving a report.');
      return;
    }
    setIsResolving(true);
    setResolveError('');
    try {
      const res = await fetch(`/api/reports/${resolveModalReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Resolved',
          resolutionNotes,
          resolvedAt: new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to resolve report.');
      }
      setResolveModalReport(null);
      setResolutionNotes('');
      await loadTeamsData();
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Unable to resolve report.');
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <div data-section="teams" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 pb-4 border-b border-[#182c5d]">
          <div className="order-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-2">
              <Truck className="w-3.5 h-3.5" />
              Repair team workspace
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              Teams and Repair Jobs
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              View assigned repair jobs, find locations, and record completed work.
            </p>
          </div>

          <section className="order-3 rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-sm space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Users className="h-4 w-4 text-blue-600" /> Repair Team Members
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Add and update team member details, roles, contact information, and availability.
                </p>
              </div>
              {role === 'admin' && !showWorkerForm && (
                <button
                  type="button"
                  onClick={() => { setShowWorkerForm(true); setWorkerError(''); }}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Add Worker
                </button>
              )}
            </div>

            {role === 'admin' && showWorkerForm && (
              <form onSubmit={handleWorkerSave} className="grid gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  Name
                  <input required value={workerForm.name} onChange={(event) => setWorkerForm({ ...workerForm, name: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  Role
                  <input required value={workerForm.role} onChange={(event) => setWorkerForm({ ...workerForm, role: event.target.value })} placeholder="e.g. Road repair technician" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  Contact details
                  <input required value={workerForm.contact} onChange={(event) => setWorkerForm({ ...workerForm, contact: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  Availability
                  <select value={workerForm.availability} onChange={(event) => setWorkerForm({ ...workerForm, availability: event.target.value as MaintenanceWorker['availability'] })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
                    {['Available', 'Unavailable', 'On Leave', 'Assigned'].map((availability) => <option key={availability}>{availability}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  Team (optional)
                  <select value={workerForm.teamId} onChange={(event) => setWorkerForm({ ...workerForm, teamId: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900">
                    <option value="">No team assigned</option>
                    {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                  </select>
                </label>
                <div className="flex items-end gap-2">
                  <button disabled={savingWorker} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
                    {savingWorker ? 'Saving…' : editingWorkerId ? 'Save Changes' : 'Add Worker'}
                  </button>
                  <button type="button" onClick={resetWorkerForm} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button>
                </div>
                {workerError && <p role="alert" className="text-xs font-medium text-red-700 sm:col-span-2 lg:col-span-3">{workerError}</p>}
              </form>
            )}

            {workers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No worker records exist yet.{role === 'admin' ? ' Add a worker to start assigning staff to repairs.' : ''}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {workers.map((worker) => (
                  <article key={worker.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">{worker.name}</h3>
                        <p className="text-xs text-slate-600">{worker.role}</p>
                      </div>
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{worker.availability}</span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-xs text-slate-600"><Phone className="h-3.5 w-3.5" />{worker.contact}</p>
                    <p className="mt-1 flex items-center gap-2 text-xs text-slate-500"><Users className="h-3.5 w-3.5" />{worker.teamName || 'No team assigned'}</p>
                    {role === 'admin' && <button onClick={() => editWorker(worker)} className="mt-3 text-xs font-semibold text-blue-700 hover:text-blue-900">Edit worker details</button>}
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className="order-2 flex items-center justify-end gap-3">
            <button
              onClick={loadTeamsData}
              className="p-2 rounded-xl bg-[#112048] border border-[#234080] text-slate-300 hover:text-white transition"
              title="              Refresh teams"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>}

        {/* CREW FLEET CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {teams.map((team) => (
            <div
              key={team.id}
              className="p-5 rounded-2xl bg-[#0c1633] border border-[#1b2f63] flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-slate-400">{team.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      team.status === 'Available'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : team.status === 'Dispatched'
                        ? 'bg-blue-500/20 text-blue-400'
                        : team.status === 'On-Site'
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {team.status}
                  </span>
                </div>

                <h3 className="font-bold text-sm text-white leading-snug">{team.name}</h3>
                <div className="text-[11px] text-slate-400">{team.district}</div>
              </div>

              <div className="pt-3 border-t border-slate-800 text-xs space-y-1.5 text-slate-400">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-blue-400" />
                  <span className="font-mono">{team.contact}</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span>Active Assignments:</span>
                  <span className="font-bold text-amber-400">{team.activeAssignedCount} Orders</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ACTIVE WORK ORDERS LIST */}
        <div className="rounded-2xl bg-[#0c1633] border border-[#1b2f63] p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#182c5d]">
            <div>
              <h2 className="font-bold text-base text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400" />
                Active Repair Jobs ({assignedReports.length})
              </h2>
              <p className="text-xs text-slate-400">
                Repair jobs assigned to road teams.
              </p>
            </div>
            <Link
              href="/priority-queue"
              className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
            >
              View Repair Priorities →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assignedReports.map((report) => (
              <div
                key={report.id}
                className="p-4 rounded-xl bg-[#081228] border border-[#1a2d5e] space-y-3 flex flex-col justify-between text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-300">
                      {report.reportNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        report.status === 'Resolved'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-amber-500/20 text-amber-400'
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>

                  <div className="font-bold text-white text-sm truncate">{report.roadName}</div>
                  <div className="text-slate-400 text-[11px]">
                    Damage: <strong className="text-slate-200">{report.damageType}</strong> (Priority {report.priorityScore})
                  </div>
                  <div className="text-[11px] text-blue-300 font-medium">
                    Assigned: {report.assignedTeam || workers.find((worker) => worker.id === report.assignedWorkerId)?.name}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                  <Link
                    href={`/reports/${report.id}`}
                    className="text-blue-400 hover:text-blue-300 font-semibold text-[11px] flex items-center gap-1"
                  >
                    View Report <ExternalLink className="w-3 h-3" />
                  </Link>

                  {report.status !== 'Resolved' && (
                    <button
                      onClick={() => { setResolveModalReport(report); setResolutionNotes(''); setResolveError(''); }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Mark Repair Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* MARK RESOLVED MODAL */}
        {resolveModalReport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-[#0e1b3d] border border-[#213b7a] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-white">
              <div className="flex items-center justify-between pb-3 border-b border-[#1b2f63]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-sm">
                    Complete Repair for {resolveModalReport.reportNumber}
                  </h3>
                </div>
                <button
                  onClick={() => setResolveModalReport(null)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="text-xs space-y-1.5 p-3 rounded-xl bg-[#091228] border border-slate-800">
                <div>
                  Location: <strong className="text-white">{resolveModalReport.roadName}</strong>
                </div>
                <div>
                  Damage Type: <span className="text-amber-400">{resolveModalReport.damageType}</span>
                </div>
                <div>Assigned Team: {resolveModalReport.assignedTeam}</div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Resolution & Inspection Notes:
                </label>
                <textarea
                  rows={3}
                  required
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Record the completed repair and inspection details..."
                />
              </div>

              {resolveError && <p role="alert" className="text-xs font-semibold text-red-600">{resolveError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setResolveModalReport(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleResolve}
                  disabled={isResolving}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition"
                >
                  {isResolving ? 'Saving...' : 'Mark Repair Complete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
