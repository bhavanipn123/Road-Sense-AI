'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { RoadDamageReport } from '@/types';
import {
  MapPin,
  PlusCircle,
  RefreshCw,
  List,
} from 'lucide-react';

// Dynamically import Leaflet Map to avoid SSR window issues
const InteractiveMap = dynamic(() => import('@/components/InteractiveMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[600px] bg-[#070e24] flex flex-col items-center justify-center space-y-4">
      <div className="w-12 h-12 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"></div>
      <p className="text-sm font-medium text-slate-600">Loading the road map...</p>
    </div>
  ),
});

export default function DamageMapPage() {
  const [reports, setReports] = useState<RoadDamageReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [selectedReport, setSelectedReport] = useState<RoadDamageReport | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const reportsRes = await fetch('/api/reports', { cache: 'no-store' });
      const reportsData = await reportsRes.json();

      if (reportsData.success) setReports(reportsData.reports);
    } catch (err) {
      console.error('Failed to load map data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div data-section="map" className="flex-1 flex flex-col h-[calc(100vh-4rem)] bg-[#070e24] text-white overflow-hidden">
      {/* Top Header Strip */}
      <div className="bg-[#09122a] border-b border-[#1b2f63] px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
            <MapPin className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-white flex items-center gap-2">
              Road Damage Map
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Live map
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">
              {reports.length} saved road damage reports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              sidebarOpen
                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                : 'bg-[#112048] text-slate-300 border-[#213b7a]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            {sidebarOpen ? 'Hide Report List' : 'Show Report List'}
          </button>

          <button
            onClick={fetchData}
            title="Refresh Map Data"
            className="p-1.5 rounded-lg bg-[#112048] border border-[#213b7a] text-slate-300 hover:text-white transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href="/report"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-sm"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Report
          </Link>
        </div>
      </div>

      {/* Main Workspace: Map + Side Drawer */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* The Leaflet Map Component */}
        <div className="flex-1 h-full relative">
          <InteractiveMap
            reports={reports}
            selectedReport={selectedReport}
            onSelectReport={(r) => setSelectedReport(r)}
            onReportCreated={(report) => setReports((current) => [report, ...current])}
          />
        </div>

        {/* Incidents Sidebar */}
        {sidebarOpen && (
          <aside className="w-80 md:w-96 bg-[#0a132e] border-l border-[#1a2d5e] flex flex-col h-full overflow-hidden shrink-0 z-30 shadow-2xl">
            <div className="p-3.5 border-b border-[#1a2d5e] flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Prioritized Incidents ({reports.length})
              </span>
              <span className="text-[10px] text-slate-500 font-mono">              Sorted by priority</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {reports.map((report) => (
                <div
                  key={report.id}
                  onClick={() => setSelectedReport(report)}
                  className={`p-3 rounded-xl border transition cursor-pointer ${
                    selectedReport?.id === report.id
                      ? 'bg-blue-600/20 border-blue-500 text-white shadow-md'
                      : 'bg-[#0f1c3f] border-[#1d3269] text-slate-200 hover:bg-[#162753]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      {report.reportNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        report.priorityLevel === 'High'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                          : report.priorityLevel === 'Medium'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      ★ {report.priorityScore}
                    </span>
                  </div>

                  <div className="font-bold text-xs truncate text-white">{report.roadName}</div>
                  <div className="text-[10px] text-slate-400 truncate mb-2">
                    {report.landmark || `${report.damageType} on street`}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-slate-800">
                    <span className="font-medium text-blue-300">{report.damageType}</span>
                    <span className="flex items-center gap-1 text-slate-400">
                      {report.numberOfReports > 1 && (
                        <span className="text-amber-400 font-bold">
                          {report.numberOfReports} merged
                        </span>
                      )}
                      • {report.status}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <Link
                      href={`/reports/${report.id}`}
                      className="flex-1 py-1 px-2 rounded bg-blue-600/30 hover:bg-blue-600 text-center text-[10px] font-semibold text-blue-200 hover:text-white transition"
                    >
                      View Report →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
