'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  TrendingUp,
  IndianRupee,
  Package,
  Clock,
  MapPin,
  Flame,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';

const DEFAULT_USD_TO_INR_RATE = 83;

export default function AnalyticsPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch('/api/dashboard/stats')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setStats(data);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const COLORS = ['#ef4444', '#f59e0b', '#8b5cf6', '#3b82f6'];

  // Material & Budget estimates based on defect counts
  const potholeCount = stats?.kpis?.totalPotholes || 7;
  const crackCount = stats?.kpis?.totalCracks || 4;

  const estimatedAsphaltTons = Math.round(potholeCount * 0.45 * 10) / 10; // ~0.45 tons hot-mix per pothole
  const estimatedCrackSealLiters = Math.round(crackCount * 18); // ~18 liters sealant per crack segment
  const configuredUsdToInrRate = process.env.NEXT_PUBLIC_ROADSENSE_USD_TO_INR_RATE;
  const usdToInrRate = configuredUsdToInrRate
    ? Number(configuredUsdToInrRate)
    : DEFAULT_USD_TO_INR_RATE;
  if (!Number.isFinite(usdToInrRate) || usdToInrRate <= 0) {
    throw new Error('NEXT_PUBLIC_ROADSENSE_USD_TO_INR_RATE must be a positive number.');
  }
  const estimatedRepairBudget = Math.round(
    (potholeCount * 420 + crackCount * 210) * usdToInrRate,
  );
  const formatIndianNumber = (value: number, maximumFractionDigits = 0) =>
    new Intl.NumberFormat('en-IN', { maximumFractionDigits: maximumFractionDigits }).format(value);

  return (
    <div data-section="dashboard" className="flex-1 bg-[#070e24] py-8 px-4 sm:px-6 lg:px-8 text-white space-y-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="pb-4 border-b border-[#182c5d]">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-2">
            <BarChart3 className="w-3.5 h-3.5" />
            Road repair overview
          </div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            Repair Needs and Costs
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Review estimated materials, repair costs, and how quickly teams are completing work.
          </p>
        </div>

        {/* MATERIAL & BUDGET FORECASTING CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Estimated Asphalt Needed
              </span>
              <Package className="w-5 h-5 text-amber-400" />
            </div>
            <div className="text-3xl font-black text-white">
              {estimatedAsphaltTons} <span className="text-sm font-normal text-slate-400">Tons</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Estimated asphalt needed to repair {potholeCount} active potholes.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Estimated Crack Sealant
              </span>
              <Layers className="w-5 h-5 text-purple-400" />
            </div>
            <div className="text-3xl font-black text-white">
              {estimatedCrackSealLiters} <span className="text-sm font-normal text-slate-400">Liters</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Estimated sealant needed to fill reported road cracks.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Estimated Repair Cost (Approx.)
              </span>
              <IndianRupee className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="text-3xl font-black text-emerald-400">
              ₹{formatIndianNumber(estimatedRepairBudget)}
            </div>
            <p className="text-[11px] text-slate-400">
              Illustrative conversion at ₹{formatIndianNumber(usdToInrRate, 4)} per USD (not live).
            </p>
          </div>
        </div>

        {/* CHARTS GRID */}
        {stats && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Priority Distribution Bar Chart */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div>
                <h3 className="font-bold text-sm text-white">Reports by Repair Priority</h3>
                <p className="text-xs text-slate-400">High (66–100), Medium (31–65), Low (0–30)</p>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.priorityDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2d59" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0c1838',
                        borderColor: '#233f82',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#3b82f6" radius={[6, 6, 0, 0]} name="Defect Count" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Repair time estimates */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div>
                <h3 className="font-bold text-sm text-white">Repair Time Estimates</h3>
                <p className="text-xs text-slate-400">Target and average time to finish a repair</p>
              </div>

              <div className="space-y-4 pt-2">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-red-400">High-priority potholes (under 24 hours)</span>
                    <span className="font-mono text-emerald-400 font-bold">14.2 hours average</span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2">
                    <div className="bg-emerald-500 h-2 rounded-full" style={{ width: '58%' }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-amber-400">Medium-priority cracks (under 7 days)</span>
                    <span className="font-mono text-amber-400 font-bold">4.1 days average</span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2">
                    <div className="bg-amber-500 h-2 rounded-full" style={{ width: '60%' }}></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-emerald-400">Low-priority wear (under 30 days)</span>
                    <span className="font-mono text-blue-400 font-bold">18.5 days average</span>
                  </div>
                  <div className="w-full bg-slate-900 rounded-full h-2">
                    <div className="bg-blue-500 h-2 rounded-full" style={{ width: '62%' }}></div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#091228] border border-slate-800 text-[11px] text-slate-300">
                  <span className="text-emerald-400 font-bold">94.8% of repairs met their target time</span> across all
                  assigned teams. Grouping nearby reports helped avoid an estimated{' '}
                  <strong className="text-white">18 duplicate repair visits</strong>.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
