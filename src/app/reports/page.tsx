'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  FileText,
  Search,
  Filter,
  Flame,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  ThumbsUp,
  MapPin,
  Clock,
  Layers,
  ArrowRight,
  LayoutGrid,
  List,
} from 'lucide-react';
import { RoadDamageReport } from '@/types';

export default function ReportsListPage() {
  const [reports, setReports] = useState<RoadDamageReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [upvotedIds, setUpvotedIds] = useState<Record<number, boolean>>({});

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reports', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setReports(data.reports);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  // Citizen Corroboration / Upvote Handler
  const handleCorroborate = async (report: RoadDamageReport) => {
    if (upvotedIds[report.id]) return;

    setUpvotedIds((prev) => ({ ...prev, [report.id]: true }));

    // Simulate corroboration by incrementing numberOfReports
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: (report.notes || '') + ' [Citizen corroboration logged]',
        }),
      });
      // Increment locally for instant UI feedback
      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id
            ? {
                ...r,
                numberOfReports: r.numberOfReports + 1,
                priorityScore: Math.min(100, Math.round((r.priorityScore + 6) * 10) / 10),
              }
            : r
        )
      );
    } catch (err) {
      console.error(err);
    }
  };

  const filteredReports = reports.filter((r) => {
    if (selectedType !== 'all' && r.damageType !== selectedType) return false;
    if (selectedStatus !== 'all' && r.status !== selectedStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      const match =
        r.roadName.toLowerCase().includes(q) ||
        r.reportNumber.toLowerCase().includes(q) ||
        (r.landmark && r.landmark.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  return (
    <div data-section="reports" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#182c5d]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-2">
              <FileText className="w-3.5 h-3.5" />
              Road damage reports
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              Road Damage Reports
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Find reported damage, confirm a problem you have seen, and check repair progress.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/report"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-md transition"
            >
              <PlusCircle className="w-4 h-4" />
              Report Damage
            </Link>
          </div>
        </div>

        {/* Toolbar: Search, Filters, View toggle */}
        <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] flex flex-wrap items-center justify-between gap-4 text-xs">
          {/* Search */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search by road, nearby place, or report number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Damage type chips */}
            <div className="flex items-center gap-1 bg-[#091228] p-1 rounded-xl border border-[#1b2f63]">
              <button
                onClick={() => setSelectedType('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  selectedType === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedType('Pothole')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  selectedType === 'Pothole' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Potholes
              </button>
              <button
                onClick={() => setSelectedType('Crack')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  selectedType === 'Crack' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Cracks
              </button>
              <button
                onClick={() => setSelectedType('Surface deterioration')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  selectedType === 'Surface deterioration' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Surface Wear
              </button>
            </div>

            {/* Status dropdown */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-slate-200 text-xs focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Assigned">Assigned</option>
              <option value="Resolved">Resolved</option>
            </select>

            {/* View toggle */}
            <div className="flex items-center gap-1 bg-[#091228] p-1 rounded-xl border border-[#1b2f63]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Grid Card View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
                title="Table View"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* CONTENT VIEW: GRID OR TABLE */}
        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredReports.map((report) => (
              <div
                key={report.id}
                className="rounded-2xl bg-[#0c1633] border border-[#1b2f63] overflow-hidden flex flex-col justify-between hover:border-blue-500/50 transition-all duration-300 shadow-xl group"
              >
                <div>
                  {/* Image Header with Badges */}
                  <div className="relative aspect-16/10 w-full overflow-hidden bg-slate-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={report.imageUrl}
                      alt={report.damageType}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />

                    {/* Top Badges */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-black/80 text-white backdrop-blur-sm">
                        {report.reportNumber}
                      </span>
                      {report.numberOfReports > 1 && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600/90 text-white flex items-center gap-1 backdrop-blur-sm">
                          <Layers className="w-3 h-3" /> {report.numberOfReports} Merged
                        </span>
                      )}
                    </div>

                    {/* Priority Badge */}
                    <div className="absolute bottom-2.5 right-2.5">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-black shadow-lg ${
                          report.priorityLevel === 'High'
                            ? 'bg-red-600 text-white'
                            : report.priorityLevel === 'Medium'
                            ? 'bg-amber-500 text-slate-900'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        Score: {report.priorityScore}
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-4 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-white text-sm">{report.damageType}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            report.severity === 'High'
                              ? 'text-red-400 bg-red-500/10'
                              : report.severity === 'Medium'
                              ? 'text-amber-400 bg-amber-500/10'
                              : report.severity === 'Needs review'
                              ? 'text-amber-300 bg-amber-500/10'
                              : 'text-emerald-400 bg-emerald-500/10'
                          }`}
                        >
                          {report.severity === 'Needs review' ? 'Severity Needs Review' : `${report.severity} Damage Level`}
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5 text-xs text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                        <span className="font-medium line-clamp-1">{report.roadName}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 pl-5 line-clamp-1">
                        {report.landmark || 'GPS location verified'}
                      </p>
                    </div>

                    {report.notes && (
                      <p className="text-xs text-slate-400 line-clamp-2 italic bg-[#081228] p-2 rounded-lg border border-slate-800">
                        &ldquo;{report.notes}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="p-4 pt-0 border-t border-[#14234c] mt-2 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleCorroborate(report)}
                    disabled={upvotedIds[report.id]}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      upvotedIds[report.id]
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                        : 'bg-[#112048] hover:bg-[#182d63] text-slate-300 hover:text-white border border-[#213b7a]'
                    }`}
                    title="Confirm that you have also seen this damage"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>{upvotedIds[report.id] ? 'Confirmed' : 'I’ve Seen This'}</span>
                  </button>

                  <Link
                    href={`/reports/${report.id}`}
                    className="flex items-center gap-1 text-xs font-bold text-blue-400 hover:text-blue-300 transition"
                  >
                    View Report <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Table View */
          <div className="rounded-2xl bg-[#0c1633] border border-[#1b2f63] overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#091228] text-slate-400 border-b border-[#1b2f63] uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Report</th>
                  <th className="py-3 px-4">Damage Type</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Reports</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15264f]">
                {filteredReports.map((r) => (
                  <tr key={r.id} className="hover:bg-[#0f1d40]">
                    <td className="py-3 px-4 font-mono font-bold text-slate-300">
                      <Link href={`/reports/${r.id}`} className="hover:text-blue-400">
                        {r.reportNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      {r.damageType} ({r.severity})
                    </td>
                    <td className="py-3 px-4">{r.roadName}</td>
                    <td className="py-3 px-4 font-bold text-amber-400">{r.priorityScore}</td>
                    <td className="py-3 px-4">{r.numberOfReports}</td>
                    <td className="py-3 px-4">{r.status}</td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/reports/${r.id}`}
                        className="text-blue-400 hover:text-blue-300 font-semibold"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
