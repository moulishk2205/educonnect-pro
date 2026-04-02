'use client';
import { Bell, LogOut, User } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { useRouter } from 'next/navigation';

export function TopBar() {
  const router = useRouter();
  const { data: meData } = useQuery({ queryKey: ['me'], queryFn: () => authApi.me().then((r) => r.data.data) });

  const handleLogout = async () => {
    await authApi.logout();
    localStorage.removeItem('accessToken');
    router.push('/login');
  };

  return (
    <header className="h-14 border-b bg-white dark:bg-card flex items-center justify-between px-6 shrink-0">
      <div>
        <p className="text-sm text-muted-foreground">
          {meData ? `${meData.role.replace('_', ' ')}` : 'Loading…'}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button className="relative p-2 rounded-lg hover:bg-muted transition-colors" aria-label="Notifications">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#E67E22] rounded-full" />
        </button>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-muted cursor-pointer transition-colors">
          <div className="w-7 h-7 rounded-full bg-[#1F4E79] flex items-center justify-center text-white text-xs font-bold">
            {meData?.email?.[0]?.toUpperCase() ?? 'A'}
          </div>
          <span className="text-sm font-medium hidden sm:block">{meData?.email ?? 'Admin'}</span>
        </div>
        <button onClick={handleLogout} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-destructive" aria-label="Logout">
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
