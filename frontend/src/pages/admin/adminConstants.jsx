import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Chrome,
  Compass,
  Cpu,
  CreditCard,
  Database,
  DollarSign,
  Download,
  FileText,
  History,
  LayoutDashboard,
  Layers,
  Mail,
  Radio,
  Server,
  Settings,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';

export const ADMIN_ROLES = ['super_admin', 'admin', 'support_admin', 'analytics_admin'];

export function isAdminRole(role) {
  return ADMIN_ROLES.includes(role);
}

export function hasAdminPerm(user, perm) {
  if (!perm) return true;
  const perms = user?.permissions || [];
  return perms.includes('*') || perms.includes(perm);
}

export const ADMIN_NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, perm: 'overview:read' },
  { id: 'live-users', label: 'Live Users', icon: Radio, perm: 'live:read' },
  { id: 'users', label: 'User Management', icon: Users, perm: 'users:read' },
  { id: 'user-activity', label: 'User Activity', icon: Activity, perm: 'overview:read' },
  { id: 'job-discovery', label: 'Job Discovery', icon: Compass, perm: 'jobs:read' },
  { id: 'resumes', label: 'Resume Management', icon: FileText, perm: 'resumes:meta' },
  { id: 'ai-agents', label: 'AI Agents', icon: Bot, perm: 'agents:read' },
  { id: 'ai-providers', label: 'AI Providers', icon: Cpu, perm: 'providers:read' },
  { id: 'api-usage', label: 'API Usage', icon: BarChart3, perm: 'usage:read' },
  { id: 'expenses', label: 'Expense Analytics', icon: DollarSign, perm: 'expenses:read' },
  { id: 'emails', label: 'Email Management', icon: Mail, perm: 'emails:read' },
  { id: 'applications', label: 'Job Applications', icon: Layers, perm: 'emails:read' },
  { id: 'extension', label: 'Chrome Extension', icon: Chrome, perm: 'extension:read' },
  { id: 'plans', label: 'Subscription Plans', icon: CreditCard, perm: 'overview:read' },
  { id: 'payments', label: 'Payments and Revenue', icon: Wallet, perm: 'payments:read' },
  { id: 'system-health', label: 'System Health', icon: Server, perm: 'health:read' },
  { id: 'background-jobs', label: 'Background Jobs', icon: Database, perm: 'overview:read' },
  { id: 'notifications', label: 'Notifications', icon: Bell, perm: 'overview:read' },
  { id: 'reports', label: 'Reports', icon: Download, perm: 'reports:read' },
  { id: 'admins', label: 'Admin Management', icon: Shield, superOnly: true },
  { id: 'audit-logs', label: 'Audit Logs', icon: History, perm: 'audit:read' },
  { id: 'settings', label: 'Platform Settings', icon: Settings, superOnly: true },
];

export function KpiCard({ label, value, sub, dark }) {
  return (
    <div className={`rounded-2xl border p-4 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
      <p className={`text-[11px] font-semibold ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{label}</p>
      <p className={`mt-1.5 text-[22px] font-bold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>{value}</p>
      {sub && <p className={`mt-1 text-[10px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{sub}</p>}
    </div>
  );
}

export function SkeletonRows({ dark, count = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`h-12 animate-pulse rounded-xl ${dark ? 'bg-slate-800' : 'bg-slate-100'}`} />
      ))}
    </div>
  );
}

export function EmptyBox({ title, detail, dark }) {
  return (
    <div className={`rounded-2xl border border-dashed p-10 text-center ${dark ? 'border-slate-700 bg-slate-900/50' : 'border-slate-300 bg-white'}`}>
      <p className={`text-[14px] font-bold ${dark ? 'text-slate-200' : 'text-slate-800'}`}>{title}</p>
      {detail && <p className={`mt-1 text-[12px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{detail}</p>}
    </div>
  );
}

export function InteractiveBarChart({ series = [], metric = 'aiRequests', title, dark }) {
  const maxVal = Math.max(1, ...series.map((s) => Number(s[metric] || 0)));
  return (
    <div className={`rounded-2xl border p-5 ${dark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className={`text-[14px] font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>{title}</h3>
        <span className={`text-[11px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{series.length} time buckets</span>
      </div>
      {series.length === 0 ? (
        <p className={`py-8 text-center text-[12px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>No recorded events in selected time range.</p>
      ) : (
        <div className="flex h-44 items-end gap-2 overflow-x-auto pb-2">
          {series.map((item) => {
            const val = Number(item[metric] || 0);
            const pct = Math.max(6, Math.round((val / maxVal) * 100));
            return (
              <div key={item.bucket} className="flex min-w-[36px] flex-1 flex-col items-center gap-1" title={`${item.bucket}: ${val}`}>
                <span className={`text-[10px] font-semibold ${dark ? 'text-slate-300' : 'text-slate-700'}`}>{val}</span>
                <div className="flex h-28 w-full items-end rounded-lg bg-violet-500/10 px-1">
                  <div className="w-full rounded-t-md bg-violet-600 transition-all" style={{ height: `${pct}%` }} />
                </div>
                <span className={`truncate text-[9px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{item.bucket.slice(-5)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
