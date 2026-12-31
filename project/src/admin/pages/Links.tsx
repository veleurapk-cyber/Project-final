import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { api } from '@/lib/api';

type Link = {
  id: string; element_key: string; label: string; group_name: string;
  destination_type: string; destination: string; is_enabled: boolean; sort_order: number;
};

const GROUPS = ['header', 'footer', 'homepage', 'banner', 'shop', 'product', 'bundle', 'contact', 'custom'];
const EMPTY = { element_key: '', label: '', group_name: 'custom', destination_type: 'internal', destination: '', is_enabled: true, sort_order: '0' };

export default function Links() {
  const [links, setLinks] = useState<Link[]>([]);
  const [editing, setEditing] = useState<(typeof EMPTY & { id?: string }) | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.admin.get<{ links: Link[] }>('/links').then((d) => setLinks(d.links)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!editing) return;
    setBusy(true); setError('');
    try {
      const body = { ...editing, sort_order: Number(editing.sort_order || 0) };
      if (editing.id) await api.admin.patch(`/links/${editing.id}`, body);
      else await api.admin.post('/links', body);
      setEditing(null); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  const toggle = async (l: Link) => {
    await api.admin.patch(`/links/${l.id}`, { is_enabled: !l.is_enabled }).catch((e) => setError(e.message));
    load();
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this link? The storefront element will fall back to its default.')) return;
    await api.admin.delete(`/links/${id}`).catch((e) => setError(e.message));
    load();
  };

  const grouped = GROUPS.map((g) => ({ group: g, items: links.filter((l) => l.group_name === g).sort((a, b) => a.sort_order - b.sort_order) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Website Links</h1>
          <p className="mt-1 text-sm text-black/55">Every clickable element, managed here. The storefront reads these automatically.</p>
        </div>
        <button className="v-btn-primary" onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> Add link</button>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="space-y-5">
        {grouped.map(({ group, items }) => items.length > 0 && (
          <div key={group} className="v-card">
            <h2 className="text-xs font-bold uppercase tracking-widest text-black/50">{group}</h2>
            <div className="mt-3 divide-y divide-black/5">
              {items.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-56 shrink-0 font-mono text-xs text-black/60">{l.element_key}</span>
                  <span className="min-w-24 flex-1 text-sm font-medium">{l.label}</span>
                  <span className="min-w-32 flex-1 truncate text-sm text-black/60" title={l.destination}>
                    {l.destination_type === 'external' && <span className="v-badge border-black/20 mr-1.5 text-[10px]">ext</span>}
                    {l.destination}
                  </span>
                  <button onClick={() => toggle(l)} className={`v-badge ${l.is_enabled ? 'border-emerald-500 text-emerald-600' : 'border-black/20 text-black/45'}`} title={l.is_enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}>
                    {l.is_enabled ? 'live' : 'off'}
                  </button>
                  <button className="v-btn-ghost p-1" onClick={() => setEditing({
                    id: l.id, element_key: l.element_key, label: l.label, group_name: l.group_name,
                    destination_type: l.destination_type, destination: l.destination,
                    is_enabled: l.is_enabled, sort_order: String(l.sort_order),
                  })}><Pencil className="h-3.5 w-3.5" /></button>
                  <button className="v-btn-ghost p-1" onClick={() => remove(l.id)}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!links.length && <p className="v-card text-sm text-black/55">No links configured yet.</p>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">{editing.id ? 'Edit link' : 'New link'}</h2>
              <button className="v-btn-ghost p-1" onClick={() => setEditing(null)}>✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="v-label">Element key (unique identifier)</label>
                <input className="v-input font-mono text-sm" placeholder="header.nav.shop" value={editing.element_key} disabled={!!editing.id}
                  onChange={(e) => setEditing({ ...editing, element_key: e.target.value })} />
                <p className="mt-1 text-xs text-black/45">The storefront references elements by this key. It cannot change after creation.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="v-label">Label</label><input className="v-input" value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} /></div>
                <div>
                  <label className="v-label">Group</label>
                  <select className="v-input" value={editing.group_name} onChange={(e) => setEditing({ ...editing, group_name: e.target.value })}>
                    {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div>
                  <label className="v-label">Destination type</label>
                  <select className="v-input" value={editing.destination_type} onChange={(e) => setEditing({ ...editing, destination_type: e.target.value })}>
                    <option value="internal">Internal page</option><option value="external">External URL</option>
                  </select>
                </div>
                <div><label className="v-label">Sort order</label><input type="number" className="v-input" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })} /></div>
              </div>
              <div>
                <label className="v-label">Destination</label>
                <input className="v-input" placeholder="/shop or https://instagram.com/…" value={editing.destination} onChange={(e) => setEditing({ ...editing, destination: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.is_enabled} onChange={(e) => setEditing({ ...editing, is_enabled: e.target.checked })} /> Enabled</label>
            </div>
            {error && <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="v-btn-primary" disabled={busy || !editing.element_key.trim() || !editing.label.trim() || !editing.destination.trim()} onClick={save}>{busy ? 'Saving…' : 'Save link'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
