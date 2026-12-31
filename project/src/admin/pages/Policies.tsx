import { useEffect, useState, useCallback } from 'react';
import { Plus, Send, History } from 'lucide-react';
import { api } from '@/lib/api';

type Policy = {
  id: string; policy_type: string; version_number: number; title: string;
  content_html: string; is_published: boolean; published_at: string | null; created_at: string;
};

const TYPES = [
  { value: 'terms_of_service', label: 'Terms of Service' },
  { value: 'privacy_policy', label: 'Privacy Policy' },
];

export default function Policies() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [creating, setCreating] = useState(false);
  const [newType, setNewType] = useState('terms_of_service');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [editing, setEditing] = useState<Policy | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.admin.get<{ policies: Policy[] }>('/policies').then((d) => setPolicies(d.policies)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setBusy(true); setError('');
    try {
      await api.admin.post('/policies', { policy_type: newType, title: newTitle, content_html: newBody });
      setCreating(false); setNewTitle(''); setNewBody('');
      load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Create failed'); } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true); setError('');
    try {
      await api.admin.patch(`/policies/${editing.id}`, { title: editTitle, content_html: editBody });
      setEditing(null); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  const publish = async (p: Policy) => {
    if (!confirm(`Publish "${p.title}"? It becomes the version customers accept at checkout, and replaces the previously published version.`)) return;
    setBusy(true); setError('');
    try {
      await api.admin.post(`/policies/${p.id}/publish`);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Publish failed'); } finally { setBusy(false); }
  };

  const byType = (type: string) => policies.filter((p) => p.policy_type === type).sort((a, b) => b.version_number - a.version_number);
  const label = (type: string) => TYPES.find((t) => t.value === type)?.label ?? type;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Legal Policies</h1>
          <p className="mt-1 text-sm text-black/55">
            Terms of Service and Privacy Policy with version history. Every order records the exact version the customer accepted.
          </p>
        </div>
        <button className="v-btn-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New version</button>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Placeholder versions are seeded but not published. Replace them with your real policies and publish — checkout stays disabled until one version of each policy is live.
      </div>

      {TYPES.map((t) => (
        <div key={t.value} className="v-card">
          <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">{label(t.value)}</h2>
          <div className="mt-3 space-y-2.5">
            {byType(t.value).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-black/10 px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-black text-white"><History className="h-4 w-4" /></span>
                <div className="min-w-40 flex-1">
                  <p className="text-sm font-semibold">v{p.version_number} — {p.title}</p>
                  <p className="text-xs text-black/50">{p.is_published ? `Published ${p.published_at ? new Date(p.published_at).toLocaleString() : ''}` : `Draft · created ${new Date(p.created_at).toLocaleDateString()}`}</p>
                </div>
                {p.is_published
                  ? <span className="v-badge border-emerald-500 text-emerald-600">live at checkout</span>
                  : <>
                      {!p.published_at && p.version_number > 1 && (
                        <button className="v-btn-ghost text-xs" disabled={busy} onClick={() => { setEditing(p); setEditTitle(p.title); setEditBody(p.content_html); }}>Edit draft</button>
                      )}
                      <button className="v-btn-outline text-xs" disabled={busy} onClick={() => publish(p)}><Send className="h-3 w-3" /> Publish</button>
                    </>}
              </div>
            ))}
            {!byType(t.value).length && <p className="text-sm text-black/50">No versions yet.</p>}
          </div>
        </div>
      ))}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold">New policy version</h2>
            <p className="mt-1 text-sm text-black/55">Publishing replaces the current live version. Historical orders keep the version they accepted.</p>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="v-label">Policy</label>
                  <select className="v-input" value={newType} onChange={(e) => setNewType(e.target.value)}>
                    {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div><label className="v-label">Title</label><input className="v-input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Terms of Service — January 2027" /></div>
              </div>
              <div><label className="v-label">Full policy text</label><textarea rows={14} className="v-input font-mono text-xs" value={newBody} onChange={(e) => setNewBody(e.target.value)} placeholder="Paste or write the complete policy here…" /></div>
            </div>
            {error && <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setCreating(false)}>Cancel</button>
              <button className="v-btn-primary" disabled={busy || !newTitle.trim()} onClick={create}>Create draft version</button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold">Edit draft — v{editing.version_number}</h2>
            <div className="mt-4 space-y-4">
              <div><label className="v-label">Title</label><input className="v-input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} /></div>
              <div><label className="v-label">Policy text</label><textarea rows={14} className="v-input font-mono text-xs" value={editBody} onChange={(e) => setEditBody(e.target.value)} /></div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="v-btn-primary" disabled={busy} onClick={saveEdit}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
