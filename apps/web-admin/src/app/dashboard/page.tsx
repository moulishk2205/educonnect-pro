'use client';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/lib/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Users, UserCheck, TrendingUp, DollarSign, BookOpen, Bus } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
  subtitle?: string;
}

function KpiCard({ title, value, icon: Icon, color, subtitle }: KpiCardProps) {
  return (
    <div className="bg-white dark:bg-card rounded-xl border p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
      <div className={`p-3 rounded-xl ${color}`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-sm text-muted-foreground">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => analyticsApi.dashboard().then((r) => r.data.data),
    refetchInterval: 60_000, // Auto-refresh every 60s
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-muted rounded-xl" />)}
        </div>
        <div className="h-72 bg-muted rounded-xl" />
      </div>
    );
  }

  const kpi = data?.kpi;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Today's Attendance" value={`${kpi?.todayAttendancePct ?? 0}%`} icon={BookOpen} color="bg-[#1F4E79]" subtitle="School-wide" />
        <KpiCard title="Active Students" value={kpi?.activeStudents ?? 0} icon={Users} color="bg-[#1E6B3C]" />
        <KpiCard title="Teachers Online" value={`${kpi?.teachersOnline ?? 0}/${kpi?.totalTeachers ?? 0}`} icon={UserCheck} color="bg-purple-600" />
        <KpiCard title="Fees Collected" value={`₹${((kpi?.feesCollectedMonth ?? 0) / 1000).toFixed(1)}K`} icon={DollarSign} color="bg-[#E67E22]" subtitle="This month" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 30-day attendance trend */}
        <div className="lg:col-span-2 bg-white dark:bg-card rounded-xl border p-5 shadow-sm">
          <h2 className="font-semibold mb-4">30-Day Attendance Trend</h2>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data?.attendanceTrend ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => `${v}%`} labelFormatter={(l) => `Date: ${l}`} />
              <Line type="monotone" dataKey="pct" stroke="#1F4E79" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Class heatmap */}
        <div className="bg-white dark:bg-card rounded-xl border p-5 shadow-sm overflow-y-auto max-h-72">
          <h2 className="font-semibold mb-3">Class Attendance Today</h2>
          <div className="space-y-2">
            {(data?.classHeatmap ?? []).map((row: { sectionId: string; sectionName: string; pct: number | null; present: number; total: number }) => (
              <div key={row.sectionId} className="flex items-center gap-2">
                <span className="text-xs flex-1 truncate text-muted-foreground">{row.sectionName}</span>
                <div className="flex-1 h-4 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${row.pct ?? 0}%`, backgroundColor: row.pct == null ? '#94a3b8' : row.pct >= 90 ? '#1E6B3C' : row.pct >= 75 ? '#E67E22' : '#ef4444' }}
                  />
                </div>
                <span className="text-xs font-mono w-9 text-right">{row.pct != null ? `${row.pct}%` : 'N/A'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent announcements */}
      <div className="bg-white dark:bg-card rounded-xl border p-5 shadow-sm">
        <h2 className="font-semibold mb-3">Recent Announcements</h2>
        <div className="space-y-2">
          {(data?.recentAnnouncements ?? []).slice(0, 5).map((ann: { id: string; title: string; category: string; publishedAt: string }) => (
            <div key={ann.id} className="flex items-center gap-3 py-2 border-b last:border-0">
              <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${ann.category === 'EMERGENCY' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{ann.category}</span>
              <span className="text-sm flex-1 truncate">{ann.title}</span>
              <span className="text-xs text-muted-foreground shrink-0">{ann.publishedAt ? new Date(ann.publishedAt).toLocaleDateString('en-IN') : ''}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
