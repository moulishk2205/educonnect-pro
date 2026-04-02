'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  LayoutDashboard, Users, UserCheck, BookOpen, Bus, DollarSign,
  Megaphone, FileBarChart, Settings, ChevronLeft, ChevronRight,
  GraduationCap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/dashboard/students', icon: Users, label: 'Students' },
  { href: '/dashboard/teachers', icon: UserCheck, label: 'Teachers' },
  { href: '/dashboard/attendance', icon: BookOpen, label: 'Attendance' },
  { href: '/dashboard/transport', icon: Bus, label: 'Transport' },
  { href: '/dashboard/fees', icon: DollarSign, label: 'Fees' },
  { href: '/dashboard/announcements', icon: Megaphone, label: 'Announcements' },
  { href: '/dashboard/reports', icon: FileBarChart, label: 'Reports' },
  { href: '/dashboard/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={cn(
      'flex flex-col h-screen bg-[#1F4E79] text-white shrink-0 sidebar-transition',
      collapsed ? 'w-16' : 'w-60'
    )}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10">
        <GraduationCap className="w-8 h-8 text-[#E67E22] shrink-0" />
        {!collapsed && (
          <div>
            <p className="font-bold text-sm leading-tight">EduConnect</p>
            <p className="text-xs text-white/60">Pro Admin</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {navItems.map((item) => {
          const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg mx-2 mb-1 transition-colors',
                active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
              )}
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="flex items-center justify-center px-4 py-3 border-t border-white/10 hover:bg-white/10 transition-colors text-white/70 hover:text-white"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight className="w-5 h-5" /> : <><ChevronLeft className="w-5 h-5 mr-2" /><span className="text-xs">Collapse</span></>}
      </button>
    </aside>
  );
}
