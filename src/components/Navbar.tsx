'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRole } from '@/context/RoleContext';
import {
  ShieldAlert,
  MapPin,
  LayoutDashboard,
  ListOrdered,
  PlusCircle,
  Users,
  BarChart3,
  Settings,
  Menu,
  X,
  UserCheck,
  FileText,
  Radio,
  Scan,
} from 'lucide-react';

export default function Navbar() {
  const pathname = usePathname();
  const { role, setRole, roleTitle } = useRole();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);

  const navLinks = [
    { href: '/', label: 'Overview', icon: Radio },
    { href: '/report', label: 'Report Damage', icon: PlusCircle },
    { href: '/detect', label: 'AI Detection', icon: Scan },
    { href: '/map', label: 'Live Map', icon: MapPin },
    { href: '/reports', label: 'Reports', icon: FileText },
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/priority-queue', label: 'Repair Priority', icon: ListOrdered },
    { href: '/teams', label: 'Teams', icon: Users },
    { href: '/analytics', label: 'Repair Insights', icon: BarChart3 },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  const activeColors: Record<string, string> = {
    '/': 'bg-sky-100 text-sky-900 border-sky-200',
    '/report': 'bg-pink-100 text-pink-900 border-pink-200',
    '/detect': 'bg-sky-100 text-sky-900 border-sky-200',
    '/map': 'bg-emerald-100 text-emerald-900 border-emerald-200',
    '/reports': 'bg-pink-100 text-pink-900 border-pink-200',
    '/dashboard': 'bg-amber-100 text-amber-900 border-amber-200',
    '/priority-queue': 'bg-amber-100 text-amber-900 border-amber-200',
    '/teams': 'bg-purple-100 text-purple-900 border-purple-200',
    '/analytics': 'bg-amber-100 text-amber-900 border-amber-200',
    '/settings': 'bg-amber-100 text-amber-900 border-amber-200',
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 text-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-100 via-blue-100 to-amber-100 p-0.5 shadow-sm group-hover:scale-105 transition">
              <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center">
                <ShieldAlert className="w-5 h-5 text-sky-700 group-hover:text-sky-800 transition" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg tracking-tight text-slate-800">
                  RoadSense
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 rounded">
                  AI
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide">
                Find damage. Follow repairs.
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? activeColors[link.href]
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? '' : 'text-slate-500'}`} />
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Role Switcher & CTA */}
          <div className="hidden sm:flex items-center gap-3">
            {/* Role dropdown */}
            <div className="relative">
              <button
                onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition text-slate-700"
                title="Change the current view"
              >
                <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                <span className="max-w-[130px] truncate">{roleTitle}</span>
                <span className="text-[10px] text-slate-400">▼</span>
              </button>

              {roleDropdownOpen && (
                <div
                  className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-50"
                  onClick={() => setRoleDropdownOpen(false)}
                >
                  <div className="px-3 py-1.5 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Choose a view
                  </div>
                  <button
                    onClick={() => setRole('citizen')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                      role === 'citizen' ? 'bg-sky-100 text-sky-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-medium">Community Reporter</div>
                      <div className="text-[10px] text-slate-500">Send reports and follow progress</div>
                    </div>
                    {role === 'citizen' && <span className="text-sky-700 text-xs">✓</span>}
                  </button>
                  <button
                    onClick={() => setRole('admin')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                      role === 'admin' ? 'bg-amber-100 text-amber-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-medium">Road Team Manager</div>
                      <div className="text-[10px] text-slate-500">Set priorities and assign repairs</div>
                    </div>
                    {role === 'admin' && <span className="text-amber-800 text-xs">✓</span>}
                  </button>
                  <button
                    onClick={() => setRole('operator')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                      role === 'operator' ? 'bg-purple-100 text-purple-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="font-medium">Repair Team Member</div>
                      <div className="text-[10px] text-slate-500">View jobs and record repairs</div>
                    </div>
                    {role === 'operator' && <span className="text-purple-800 text-xs">✓</span>}
                  </button>
                </div>
              )}
            </div>

            {/* Quick Report CTA */}
            <Link
              href="/report"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-pink-100 hover:bg-pink-200 border border-pink-200 text-pink-900 shadow-sm transition transform active:scale-95"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Report Damage
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex xl:hidden items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-white border-b border-slate-200 px-4 pt-2 pb-6 space-y-3">
          <div className="grid grid-cols-2 gap-2 pt-2">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium ${
                    isActive
                      ? activeColors[link.href]
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 text-slate-400" />
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <div className="text-[11px] text-slate-600 mb-2 font-semibold">Choose a view:</div>
            <div className="flex flex-col gap-1.5">
              <button
                onClick={() => { setRole('citizen'); setMobileMenuOpen(false); }}
                className={`text-left text-xs px-3 py-1.5 rounded ${role === 'citizen' ? 'bg-sky-100 text-sky-900' : 'bg-slate-100 text-slate-700'}`}
              >
                Community Reporter
              </button>
              <button
                onClick={() => { setRole('admin'); setMobileMenuOpen(false); }}
                className={`text-left text-xs px-3 py-1.5 rounded ${role === 'admin' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}
              >
                Road Team Manager
              </button>
              <button
                onClick={() => { setRole('operator'); setMobileMenuOpen(false); }}
                className={`text-left text-xs px-3 py-1.5 rounded ${role === 'operator' ? 'bg-purple-100 text-purple-900' : 'bg-slate-100 text-slate-700'}`}
              >
                Repair Team Member
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
