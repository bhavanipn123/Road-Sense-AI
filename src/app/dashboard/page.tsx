'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  MapPin,
  FileText,
  ListOrdered,
  Users,
  BarChart3,
  Settings,
  ShieldAlert,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  TrendingUp,
  RefreshCw,
  PlusCircle,
  Truck,
  Layers,
  ChevronRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { RoadDamageReport, MaintenanceTeam } from '@/types';

export default function AuthorityDashboard() {
  const [stats, setStats] = useState<any>(null);
  const [reports, setReports] = useState<RoadDamageReport[]>([]);
  const [teams, setTeams] = useState<MaintenanceTeam[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Quick Dispatch modal state
  const [dispatchModalOpen, setDispatchModalOpen] = useState<boolean>(false);
  const [selectedReportToDispatch, setSelectedReportToDispatch] = useState<RoadDamageReport | null>(null);
  const [selectedTeamName, setSelectedTeamName] = useState<string>('Metro Rapid Pothole Crew #1');
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [statsRes, reportsRes, teamsRes] = await Promise.all([
        fetch('/api/dashboard/stats'),
        fetch('/api/reports?limit=10'),
        fetch('/api/teams'),
      ]);

      const statsData = await statsRes.json();
      const reportsData = await reportsRes.json();
      const teamsData = await teamsRes.json();

      if (statsData.success) setStats(statsData);
      if (reportsData.success) setReports(reportsData.reports);
      if (teamsData.success) setTeams(teamsData.teams);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleDispatch = async () => {
    if (!selectedReportToDispatch) return;
    try {
      const res = await fetch(`/api/reports/${selectedReportToDispatch.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'Assigned',
          assignedTeam: selectedTeamName,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDispatchSuccess(`Assigned ${selectedReportToDispatch.reportNumber} to ${selectedTeamName}!`);
        setTimeout(() => {
          setDispatchSuccess(null);
          setDispatchModalOpen(false);
          loadDashboardData();
        }, 1200);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const COLORS = ['#ef4444', '#f59e0b', '#8b5cf6', '#3b82f6'];

  const sidebarItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, active: true },
    { href: '/map', label: 'Live Map', icon: MapPin },
    { href: '/reports', label: 'Reports', icon: FileText },
    { href: '/priority-queue', label: 'Repair Priority', icon: ListOrdered },
    { href: '/teams', label: 'Teams', icon: Users },
    { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    { href: '/settings', label: 'Admin / Settings', icon: Settings },
  ];

  return (
    <div data-section="dashboard" className="flex-1 flex bg-[#070e24] text-white">
      {/* LEFT NAVIGATION SIDEBAR */}
      <aside className="w-64 bg-[#08122c] border-r border-[#1a2d5e] hidden lg:flex flex-col justify-between p-4 shrink-0">
        <div className="space-y-6">
          <div className="px-3 py-2 bg-[#0e1b3d] border border-[#213b7a] rounded-xl flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600/30 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4 text-blue-400" />
            </div>
            <div className="truncate">
              <div className="text-xs font-bold text-white">Authority Admin</div>
              <div className="text-[10px] text-slate-400">Department of Roads</div>
            </div>
          </div>

          <nav className="space-y-1">
            <div className="px-3 text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-2">
              Road Team Menu
            </div>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    item.active
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* System Health */}
        <div className="p-3 rounded-xl bg-[#0e1a38] border border-[#1b3164] text-xs space-y-1 text-slate-300">
          <div className="flex items-center justify-between text-[11px] font-bold text-white">
            <span>Photo Check Status</span>
            <span className="text-emerald-400">Online</span>
          </div>
          <div className="text-[10px] text-slate-400">Road damage photo check</div>
          <div className="text-[10px] text-slate-400">Reports are saved</div>
        </div>
      </aside>

      {/* MAIN DASHBOARD CONTENT */}
      <div className="flex-1 flex flex-col overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-8">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#172b5a]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Road Team Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Review reports, set repair priorities, and assign work to teams.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadDashboardData}
              className="p-2 rounded-xl bg-[#112048] border border-[#213b7a] text-slate-300 hover:text-white transition flex items-center gap-1.5 text-xs font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <Link
              href="/priority-queue"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition shadow-lg shadow-blue-600/20"
            >
              <ListOrdered className="w-3.5 h-3.5" />
              View Repair Priorities
            </Link>
          </div>
        </div>

        {/* KPI CARDS (8 Required) */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* 1. Total Reports */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-1">
              <div className="text-xs font-semibold text-slate-400">Total Reports</div>
              <div className="text-3xl font-black text-white">{stats.kpis.totalReports}</div>
              <div className="text-[10px] text-slate-500">All submitted citizen & patrol defects</div>
            </div>

            {/* 2. Total Potholes */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-1">
              <div className="text-xs font-semibold text-slate-400">Total Potholes</div>
              <div className="text-3xl font-black text-red-400">{stats.kpis.totalPotholes}</div>
              <div className="text-[10px] text-red-500/80">Active pavement depressions</div>
            </div>

            {/* 3. Total Cracks */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-1">
              <div className="text-xs font-semibold text-slate-400">Total Cracks</div>
              <div className="text-3xl font-black text-amber-400">{stats.kpis.totalCracks}</div>
              <div className="text-[10px] text-amber-500/80">Longitudinal & alligator defects</div>
            </div>

            {/* 4. High-Priority Issues */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-red-500/40 bg-red-950/15 space-y-1">
              <div className="text-xs font-semibold text-red-400 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> High-Priority Issues
              </div>
              <div className="text-3xl font-black text-red-400">{stats.kpis.highPriority}</div>
              <div className="text-[10px] text-red-400/80">Score 66–100 (Immediate hazard)</div>
            </div>

            {/* 5. Medium-Priority Issues */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-amber-500/30 bg-amber-950/10 space-y-1">
              <div className="text-xs font-semibold text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Medium-Priority Issues
              </div>
              <div className="text-3xl font-black text-amber-400">{stats.kpis.mediumPriority}</div>
              <div className="text-[10px] text-amber-400/80">Score 31–65 (Planned patching)</div>
            </div>

            {/* 6. Low-Priority Issues */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-emerald-500/30 bg-emerald-950/10 space-y-1">
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Low-Priority Issues
              </div>
              <div className="text-3xl font-black text-emerald-400">{stats.kpis.lowPriority}</div>
              <div className="text-[10px] text-emerald-400/80">Score 0–30 (Monitoring only)</div>
            </div>

            {/* 7. Open Cases */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-1">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-blue-400" /> Open Unassigned Cases
              </div>
              <div className="text-3xl font-black text-blue-400">{stats.kpis.openCases}</div>
              <div className="text-[10px] text-slate-500">Awaiting maintenance assignment</div>
            </div>

            {/* 8. Resolved Cases */}
            <div className="p-4 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-1">
              <div className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Resolved Cases
              </div>
              <div className="text-3xl font-black text-emerald-400">{stats.kpis.resolvedCases}</div>
              <div className="text-[10px] text-emerald-500/80">Repaired & verified by inspector</div>
            </div>
          </div>
        )}

        {/* CHARTS ROW (Recharts) */}
        {stats && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Defect Intake Trend (Area Chart) */}
            <div className="lg:col-span-8 p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-white">Reports and Repairs Over Time</h3>
                  <p className="text-xs text-slate-400">New reports and completed repairs each week</p>
                </div>
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" /> +12% this week
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.timelineTrend}>
                    <defs>
                      <linearGradient id="colorReports" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2d59" />
                    <XAxis dataKey="day" stroke="#64748b" textAnchor="end" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0c1838',
                        borderColor: '#233f82',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="reports"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorReports)"
                      name="New Reports"
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      stroke="#10b981"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorResolved)"
                      name="Completed Repairs"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Damage Type Distribution (Donut Chart) */}
            <div className="lg:col-span-4 p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">Damage Type Distribution</h3>
                <p className="text-xs text-slate-400">Classified defects breakdown</p>
              </div>

              <div className="h-52 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.damageTypeDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                    >
                      {stats.damageTypeDistribution.map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0c1838',
                        borderColor: '#233f82',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 text-xs">
                {stats.damageTypeDistribution.map((entry: any, index: number) => (
                  <div key={entry.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      ></span>
                      {entry.name}
                    </span>
                    <span className="font-bold text-white">{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* URGENT PRIORITY DISPATCH QUEUE WIDGET */}
        <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-red-400" />
                High-Priority Repairs
              </h3>
              <p className="text-xs text-slate-400">
                These reports may need attention soon. Review them and assign a repair team.
              </p>
            </div>
            <Link
              href="/priority-queue"
              className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1 self-start sm:self-auto"
            >
              View All Repairs ({reports.length} total) <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#091228] text-slate-400 border-b border-[#1b2f63] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3">Report</th>
                  <th className="py-3 px-3">Damage and Level</th>
                  <th className="py-3 px-3">Location</th>
                  <th className="py-3 px-3">Citizen Reports</th>
                  <th className="py-3 px-3">Priority Score</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Assigned Team</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15264f]">
                {reports.slice(0, 5).map((r) => (
                  <tr key={r.id} className="hover:bg-[#0f1d40] transition">
                    <td className="py-3 px-3 font-mono font-bold text-slate-300">
                      <Link href={`/reports/${r.id}`} className="hover:text-blue-400">
                        {r.reportNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{r.damageType}</div>
                      <div
                        className={`text-[10px] font-bold ${
                          r.severity === 'High'
                            ? 'text-red-400'
                            : r.severity === 'Medium'
                            ? 'text-amber-400'
                            : r.severity === 'Needs review'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {r.severity === 'Needs review' ? 'Severity Needs Review' : `${r.severity} Damage Level`}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-200">{r.roadName}</div>
                      <div className="text-[10px] text-slate-500">{r.landmark || 'GPS Verified'}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold text-[10px]">
                        {r.numberOfReports} {r.numberOfReports > 1 ? 'Merged' : 'Report'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 font-bold">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            r.priorityLevel === 'High'
                              ? 'bg-red-500'
                              : r.priorityLevel === 'Medium'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                        ></span>
                        <span className="text-white text-sm">{r.priorityScore}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          r.status === 'Open'
                            ? 'bg-blue-500/20 text-blue-300'
                            : r.status === 'Assigned'
                            ? 'bg-purple-500/20 text-purple-300'
                            : r.status === 'In Progress'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300">
                      {r.assignedTeam || <span className="text-slate-500 italic">Unassigned</span>}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => {
                          setSelectedReportToDispatch(r);
                          setDispatchModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600/30 hover:bg-blue-600 text-blue-200 hover:text-white transition"
                      >
                        Assign Team
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* QUICK DISPATCH MODAL */}
        {dispatchModalOpen && selectedReportToDispatch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-[#0e1b3d] border border-[#213b7a] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-white">
              <div className="flex items-center justify-between pb-3 border-b border-[#1b2f63]">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-blue-400" />
                  <h3 className="font-bold text-sm">
                    Assign a Team to {selectedReportToDispatch.reportNumber}
                  </h3>
                </div>
                <button
                  onClick={() => setDispatchModalOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              {dispatchSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs">
                  {dispatchSuccess}
                </div>
              )}

              <div className="text-xs space-y-1.5 p-3 rounded-xl bg-[#091228] border border-slate-800">
                <div>
                  Location: <strong className="text-white">{selectedReportToDispatch.roadName}</strong>
                </div>
                <div>
                  Damage Type: <span className="text-amber-400">{selectedReportToDispatch.damageType}</span> (Priority {selectedReportToDispatch.priorityScore})
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Select a Repair Team:
                </label>
                <select
                  value={selectedTeamName}
                  onChange={(e) => setSelectedTeamName(e.target.value)}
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
                  onClick={() => setDispatchModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDispatch}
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
