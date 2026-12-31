import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '@/lib/api';

type Settings = {
  store_name: string; support_email: string | null; support_phone: string | null;
  currency: string; shipping_fee_pkr: number | null; free_shipping_threshold_pkr: number;
  owner_notify_email: string | null; email_provider: string; email_from_name: string; email_from_address: string | null;
};

export default function StoreSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.admin.get<{ settings: Settings }>('/settings').then((d) => setSettings(d.settings)).catch((e) => setError(e.message));
  }, []);

  const save = async () => {
    if (!settings) return;
    setBusy(true); setError(''); setSaved(false);
    try {
      const res = await api.admin.patch<{ settings: Settings }>('/settings', settings);
      setSettings(res.settings);
      setSaved(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  if (error && !settings) return <p className="v-card text-sm">{error}</p>;
  if (!settings) return <p className="text-sm text-black/50">Loading settings…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Store Settings</h1>
        <p className="mt-1 text-sm text-black/55">Business identity, shipping rules and customer support details.</p>
      </div>

      {saved && <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Settings saved.</p>}
      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="v-card space-y-6">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Store identity</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="v-label">Store name</label><input className="v-input" value={settings.store_name} onChange={(e) => setSettings({ ...settings, store_name: e.target.value })} /></div>
            <div><label className="v-label">Currency</label><input className="v-input" value={settings.currency} disabled /><p className="mt-1 text-xs text-black/45">PKR is fixed for this store.</p></div>
            <div><label className="v-label">Support email</label><input className="v-input" type="email" value={settings.support_email ?? ''} onChange={(e) => setSettings({ ...settings, support_email: e.target.value })} /></div>
            <div><label className="v-label">Support phone</label><input className="v-input" value={settings.support_phone ?? ''} onChange={(e) => setSettings({ ...settings, support_phone: e.target.value })} /></div>
          </div>
        </div>

        <div className="border-t border-black/10 pt-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Shipping rules</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="v-label">Shipping fee below threshold (PKR)</label>
              <input className="v-input" type="number" min="0" value={settings.shipping_fee_pkr ?? ''} placeholder="Not set yet"
                onChange={(e) => setSettings({ ...settings, shipping_fee_pkr: e.target.value === '' ? null : Number(e.target.value) })} />
              <p className="mt-1 text-xs text-black/45">Checkout stays disabled until this is set.</p>
            </div>
            <div>
              <label className="v-label">Free shipping threshold (PKR)</label>
              <input className="v-input" type="number" min="0" value={settings.free_shipping_threshold_pkr}
                onChange={(e) => setSettings({ ...settings, free_shipping_threshold_pkr: Number(e.target.value) })} />
            </div>
          </div>
          <div className="mt-3 rounded-xl bg-black/[0.03] px-4 py-3 text-sm text-black/70">
            Free shipping applies only when the eligible product subtotal is <strong>strictly greater</strong> than PKR {Number(settings.free_shipping_threshold_pkr).toLocaleString()}. Exactly PKR {Number(settings.free_shipping_threshold_pkr).toLocaleString()} does not qualify. This rule is enforced server-side on every order.
          </div>
        </div>
      </div>

      <button className="v-btn-primary" disabled={busy} onClick={save}><Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save settings'}</button>
    </div>
  );
}
