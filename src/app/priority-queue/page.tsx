'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ListOrdered,
  Search,
  Filter,
  Flame,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Download,
  Truck,
  RefreshCw,
  ExternalLink,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { RoadDamageReport, MaintenanceTeam } from '@/types';
import PriorityBreakdownModal from '@/components/PriorityBreakdownModal';

export default function PriorityQueuePage() {
  const [reports, setReports] = useState<RoadDamageReport[]>([]);
  const [teams, setTeams] = useState<MaintenanceTeam[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [damageTypeFilter, setDamageTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [unassignedOnly, setUnassignedOnly] = useState<boolean>(false);

  // Breakdown modal
  const [activeBreakdownReport, setActiveBreakdownReport] = useState<RoadDamageReport | null>(null);

  // Assign modal
  const [assignModalReport, setAssignModalReport] = useState<RoadDamageReport | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string>('Metro Rapid Pothole Crew #1');

  const loadData = async () => {
    setLoading(true);
    try {
      const [reportsRes, teamsRes] = await Promise.all([
        fetch('/api/reports'),
        fetch('/api/teams'),
      ]);
      const reportsData = await reportsRes.json();
      const teamsData = await teamsRes.json();

      if (reportsData.success) setReports(reportsData.reports);
      if (teamsData.success) setTeams(teamsData.teams);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAssignTeam = async () => {
    if (!assignModalReport) return;
    try {
      const res = await fetch(`/api/reports/${assignModalReport.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Assigned',
          assignedTeam: selectedTeam,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setAssignModalReport(null);
        loadData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Filtered reports
  const filteredReports = reports.filter((r) => {
    if (priorityFilter !== 'all' && r.priorityLevel !== priorityFilter) return false;
    if (damageTypeFilter !== 'all' && r.damageType !== damageTypeFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (unassignedOnly && r.assignedTeam) return false;
    if (search) {
      const query = search.toLowerCase();
      const match =
        r.roadName.toLowerCase().includes(query) ||
        r.reportNumber.toLowerCase().includes(query) ||
        (r.landmark && r.landmark.toLowerCase().includes(query)) ||
        (r.clusterId && r.clusterId.toLowerCase().includes(query));
      if (!match) return false;
    }
    return true;
  });

  const exportCSV = () => {
    const headers = [
      'ReportNumber',
      'RoadName',
      'DamageType',
      'Severity',
      'PriorityScore',
      'PriorityLevel',
      'NumberOfReports',
      'Status',
      'AssignedTeam',
      'Latitude',
      'Longitude',
    ];
    const rows = filteredReports.map((r) => [
      r.reportNumber,
      `"${r.roadName.replace(/"/g, '""')}"`,
      r.damageType,
      r.severity,
      r.priorityScore,
      r.priorityLevel,
      r.numberOfReports,
      r.status,
      `"${(r.assignedTeam || 'Unassigned').replace(/"/g, '""')}"`,
      r.latitude,
      r.longitude,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `roadsense_priority_queue_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div data-section="dashboard" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#182c5d]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-2">
              <ListOrdered className="w-3.5 h-3.5" />
              Repair planning
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              Repair Priority List
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Reports are ranked by damage level, number of reports, damage type, and when they were sent.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#112048] hover:bg-[#192f68] border border-[#234080] text-slate-200 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>

            <button
              onClick={loadData}
              className="p-2 rounded-xl bg-[#112048] border border-[#234080] text-slate-300 hover:text-white transition"
              title="Refresh queue"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] flex flex-wrap items-center justify-between gap-4 text-xs">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Filter by road, report #, cluster..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-slate-200 text-xs focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="High">High (66–100)</option>
              <option value="Medium">Medium (31–65)</option>
              <option value="Low">Low (0–30)</option>
            </select>

            <select
              value={damageTypeFilter}
              onChange={(e) => setDamageTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-slate-200 text-xs focus:outline-none"
            >
              <option value="all">All Damage Types</option>
              <option value="Pothole">Potholes</option>
              <option value="Crack">Cracks</option>
              <option value="Surface deterioration">Surface Deterioration</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-slate-200 text-xs focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Assigned">Assigned</option>
              <option value="Resolved">Resolved</option>
            </select>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={unassignedOnly}
                onChange={(e) => setUnassignedOnly(e.target.checked)}
                className="w-3.5 h-3.5 rounded bg-slate-900 border-slate-700 text-blue-600"
              />
              <span>Unassigned Only</span>
            </label>
          </div>
        </div>

        {/* Priority Queue Table */}
        <div className="rounded-2xl bg-[#0c1633] border border-[#1b2f63] overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#091228] text-slate-400 border-b border-[#1b2f63] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Rank and Score</th>
                  <th className="py-3.5 px-4">Report</th>
                  <th className="py-3.5 px-4">Damage Type</th>
                  <th className="py-3.5 px-4">Location</th>
                  <th className="py-3.5 px-4">Reports at This Place</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Assigned Team</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15264f]">
                {filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      No reports match these filters.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((report, index) => (
                    <tr key={report.id} className="hover:bg-[#0f1d40] transition">
                      {/* Priority Score Column */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-slate-500 font-bold w-5">
                            #{index + 1}
                          </span>
                          <div
                            className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                              report.priorityLevel === 'High'
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                : report.priorityLevel === 'Medium'
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {report.priorityLevel === 'High' ? (
                              <Flame className="w-3.5 h-3.5" />
                            ) : report.priorityLevel === 'Medium' ? (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{report.priorityScore}</span>
                          </div>

                          {/* "Why this priority?" trigger button */}
                          <button
                            onClick={() => setActiveBreakdownReport(report)}
                            title="See how the repair priority score was set"
                            className="p-1 rounded text-slate-400 hover:text-blue-300 hover:bg-slate-800 transition"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Defect Report Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={report.imageUrl}
                            alt={report.damageType}
                            className="w-10 h-10 rounded-lg object-cover bg-slate-900 border border-slate-700 shrink-0"
                          />
                          <div>
                            <Link
                              href={`/reports/${report.id}`}
                              className="font-mono font-bold text-slate-200 hover:text-blue-400 transition"
                            >
                              {report.reportNumber}
                            </Link>
                            <div className="text-[10px] text-slate-500">
                              {new Date(report.timestamp).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Damage Type & Severity */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-white">{report.damageType}</div>
                        <div
                          className={`text-[10px] font-bold ${
                            report.severity === 'High'
                              ? 'text-red-400'
                              : report.severity === 'Medium'
                              ? 'text-amber-400'
                              : report.severity === 'Needs review'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {report.severity === 'Needs review' ? 'Severity Needs Review' : `${report.severity} Damage Level`}
                        </div>
                      </td>

                      {/* Location & Cluster */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-medium text-slate-200 truncate">{report.roadName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {report.landmark || `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`}
                        </div>
                      </td>

                      {/* Citizen Corroboration / Cluster */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {report.numberOfReports > 1 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                            <Layers className="w-3 h-3" />
                            {report.numberOfReports} Reports Grouped
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">1 Report</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded text-[10px] font-semibold ${
                            report.status === 'Open'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : report.status === 'In Progress'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : report.status === 'Assigned'
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {report.status}
                        </span>
                      </td>

                      {/* Assigned Crew */}
                      <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                        {report.assignedTeam ? (
                          <span className="font-medium text-white">{report.assignedTeam}</span>
                        ) : (
                          <span className="text-slate-500 italic">Unassigned</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setAssignModalReport(report)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-600/30 hover:bg-blue-600 text-blue-200 hover:text-white transition"
                          >
                            Assign Crew
                          </button>
                          <Link
                            href={`/reports/${report.id}`}
                            className="p-1 rounded text-slate-400 hover:text-white"
                            title="View full report"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* WHY THIS PRIORITY BREAKDOWN MODAL */}
        {activeBreakdownReport && activeBreakdownReport.breakdown && (
          <PriorityBreakdownModal
            breakdown={activeBreakdownReport.breakdown}
            reportNumber={activeBreakdownReport.reportNumber}
            isOpen={!!activeBreakdownReport}
            onClose={() => setActiveBreakdownReport(null)}
          />
        )}

        {/* ASSIGN CREW MODAL */}
        {assignModalReport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-[#0e1b3d] border border-[#213b7a] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-white">
              <div className="flex items-center justify-between pb-3 border-b border-[#1b2f63]">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-blue-400" />
                  <h3 className="font-bold text-sm">
                    Assign Crew to {assignModalReport.reportNumber}
                  </h3>
                </div>
                <button
                  onClick={() => setAssignModalReport(null)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="text-xs space-y-1.5 p-3 rounded-xl bg-[#091228] border border-slate-800">
                <div>
                  Location: <strong className="text-white">{assignModalReport.roadName}</strong>
                </div>
                <div>
                  Damage Type: <span className="text-amber-400">{assignModalReport.damageType}</span> (Priority {assignModalReport.priorityScore})
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Select Maintenance Fleet Unit:
                </label>
                <select
                  value={selectedTeam}
                  onChange={(e) => setSelectedTeam(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.district} — {t.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setAssignModalReport(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAssignTeam}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition"
                >
                  Assign Team
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
