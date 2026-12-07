import React from 'react';
import Link from 'next/link';
import { ShieldAlert, Cpu, Database, Map, Sparkles } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-slate-50 border-t border-slate-200 text-slate-600 text-xs py-10 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand Info */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/40 flex items-center justify-center">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
              </div>
              <span className="font-bold text-white text-sm">RoadSense AI</span>
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Report road damage, follow repairs, and help road teams decide what to fix first.
            </p>
            <div className="flex items-center gap-2 text-[10px] text-emerald-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Ready to review reports
            </div>
          </div>

          {/* Core Modules */}
          <div>
            <h4 className="text-slate-800 font-semibold mb-3 text-sm">Main Pages</h4>
            <ul className="space-y-2 text-[11px]">
              <li>
                <Link href="/report" className="hover:text-blue-400 transition">
                  Report Damage
                </Link>
              </li>
              <li>
                <Link href="/map" className="hover:text-blue-400 transition">
                  Live Road Map
                </Link>
              </li>
              <li>
                <Link href="/priority-queue" className="hover:text-blue-400 transition">
                  Repair Priority List
                </Link>
              </li>
              <li>
                <Link href="/reports" className="hover:text-blue-400 transition">
                  Road Damage Reports
                </Link>
              </li>
              <li>
                <Link href="/teams" className="hover:text-blue-400 transition">
                  Repair Teams
                </Link>
              </li>
            </ul>
          </div>

          {/* Civic Tech Pillars */}
          <div>
            <h4 className="text-slate-800 font-semibold mb-3 text-sm">How It Works</h4>
            <ul className="space-y-2 text-[11px]">
              <li className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-blue-400" />
                <span>Checks photos for road damage</span>
              </li>
              <li className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Groups reports from nearby places</span>
              </li>
              <li className="flex items-center gap-2">
                <Map className="w-3.5 h-3.5 text-emerald-400" />
                <span>Helps teams choose what to fix first</span>
              </li>
              <li className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-purple-400" />
                <span>Keeps reports ready for review</span>
              </li>
            </ul>
          </div>

          {/* Priority Color Legend */}
          <div>
            <h4 className="text-slate-800 font-semibold mb-3 text-sm">Repair Priority</h4>
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-red-500 shadow-sm shadow-red-500/50"></span>
                <span className="text-slate-700 font-medium">High (66–100)</span>
              </div>
              <p className="text-[10px] text-slate-600 pl-5.5">Needs attention soon</p>

              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50"></span>
                <span className="text-slate-700 font-medium">Medium (31–65)</span>
              </div>
              <p className="text-[10px] text-slate-600 pl-5.5">Plan a repair</p>

              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"></span>
                <span className="text-slate-700 font-medium">Low (0–30)</span>
              </div>
              <p className="text-[10px] text-slate-600 pl-5.5">Can be checked later</p>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-[#101c3d] flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500">
          <p>© {new Date().getFullYear()} RoadSense AI. Helping communities report road damage.</p>
          <div className="flex items-center gap-4 mt-2 sm:mt-0">
            <span>Road damage reports</span>
            <span>•</span>
            <span>Repair tracking</span>
            <span>•</span>
            <span>Live map</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
