import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, MailCheck, MailX, Clock } from 'lucide-react';
import { api } from '@/lib/api';

type Log = {
  id: string; order_id: string | null; kind: string; recipient: string; subject: string | null;
  status: string; error_message: string | null; retry_count: number; created_at: string; sent_at: string | null;
};
type Settings = { owner_notify_email: string | null; email_provider: string; email_from_name: string; email_from_address: string | null };

const icons: Record<string, typeof MailCheck> = { sent: MailCheck, failed: MailX, pending: Clock };
const badge: Record<string, string> = {
  sent: 'border-emerald-500 text-emerald-600', failed: 'border-red-500 text-red-600', pending: 'border-amber-500 text-amber-600',
};

export default function EmailNotifications() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    api.admin.get<{ logs: Log[] }>('/email-logs').then((d) => setLogs(d.logs)).catch((e) => setError(e.message));
    api.admin.get<{ settings: Settings }>('/settings').then((d) => setSettings(d.settings)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const retryFailed = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.admin.post<{ retried: number }>('/email-logs/retry');
      setNotice(`${res.retried} failed notification(s) queued for redelivery.`);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Retry failed'); } finally { setBusy(false); }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy(true); setError('');
    try {
      await api.admin.patch('/settings', settings);
      setNotice('Email settings saved.');
      load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Email Notifications</h1>
        <p className="mt-1 text-sm text-black/55">You get an email for every new order; customers get a confirmation when they provide an email.</p>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{notice}</p>}

      <div className="v-card">
        <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Delivery settings</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label className="v-label">Owner notification email</label><input className="v-input" type="email" value={settings?.owner_notify_email ?? ''} onChange={(e) => setSettings(s => s ? { ...s, owner_notify_email: e.target.value } : s)} placeholder="owner@veleura.pk" /></div>
          <div>
            <label className="v-label">Provider</label>
            <select className="v-input" value={settings?.email_provider ?? 'none'} onChange={(e) => setSettings(s => s ? { ...s, email_provider: e.target.value } : s)}>
              <option value="none">Not configured</option><option value="resend">Resend</option>
            </select>
          </div>
          <div><label className="v-label">From name</label><input className="v-input" value={settings?.email_from_name ?? ''} onChange={(e) => setSettings(s => s ? { ...s, email_from_name: e.target.value } : s)} /></div>
          <div><label className="v-label">From address</label><input className="v-input" type="email" value={settings?.email_from_address ?? ''} onChange={(e) => setSettings(s => s ? { ...s, email_from_address: e.target.value } : s)} placeholder="orders@veleura.pk" /></div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button className="v-btn-primary text-xs" disabled={busy} onClick={saveSettings}>Save settings</button>
          <p className="text-xs text-black/50">Provider API key is stored server-side as a secret — never in this dashboard or the app code.</p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Delivery log</h2>
        <button className="v-btn-outline text-xs" disabled={busy} onClick={retryFailed}><RefreshCw className="h-3.5 w-3.5" /> Retry failed</button>
      </div>

      <div className="space-y-2.5">
        {logs.map((l) => {
          const Icon = icons[l.status] ?? Clock;
          return (
            <div key={l.id} className="v-card flex flex-wrap items-center gap-3 !p-4">
              <Icon className="h-4 w-4 shrink-0 text-black/60" />
              <div className="min-w-48 flex-1">
                <p className="text-sm font-medium">{l.subject ?? 'VELEURA notification'}</p>
                <p className="text-xs text-black/50">{l.recipient} · {new Date(l.created_at).toLocaleString()}</p>
                {l.error_message && <p className="mt-1 text-xs text-red-600">{l.error_message}</p>}
              </div>
              <span className={`v-badge ${badge[l.status] ?? 'border-black/20'}`}>{l.status}{l.retry_count > 0 ? ` · ${l.retry_count} retries` : ''}</span>
            </div>
          );
        })}
        {!logs.length && <p className="v-card text-sm text-black/55">No notifications yet. You will see every order email here.</p>}
      </div>
    </div>
  );
}
