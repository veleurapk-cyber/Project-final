import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Archive, ImageIcon } from 'lucide-react';
import { api, mediaUrl } from '@/lib/api';

type Item = { product_id: string; quantity: number; product?: { id: string; name: string; price_pkr: number } };
type Bundle = {
  id: string; name: string; slug: string; description: string | null;
  bundle_price_pkr: number; compare_at_price_pkr: number | null; image_storage_path: string | null;
  status: string; is_featured: boolean; sort_order: number;
  bundle_items: Item[];
};
type Product = { id: string; name: string; status: string };

const EMPTY = { name: '', description: '', bundle_price_pkr: '', compare_at_price_pkr: '', image_storage_path: '', status: 'draft', is_featured: false, sort_order: '0', items: [] as Item[] };

export default function Bundles() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<(typeof EMPTY & { id?: string }) | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.admin.get<{ bundles: Bundle[] }>('/bundles').then((d) => setBundles(d.bundles)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.admin.get<{ products: Product[] }>('/products?status=active').then((d) => setProducts(d.products)).catch(() => {});
  }, []);

  const openNew = () => setEditing({ ...EMPTY });
  const openEdit = (b: Bundle) => setEditing({
    id: b.id, name: b.name, description: b.description ?? '',
    bundle_price_pkr: String(b.bundle_price_pkr),
    compare_at_price_pkr: b.compare_at_price_pkr != null ? String(b.compare_at_price_pkr) : '',
    image_storage_path: b.image_storage_path ?? '', status: b.status, is_featured: b.is_featured,
    sort_order: String(b.sort_order),
    items: b.bundle_items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
  });

  const save = async () => {
    if (!editing) return;
    setBusy(true); setError('');
    try {
      const body = {
        name: editing.name, description: editing.description || null,
        bundle_price_pkr: Number(editing.bundle_price_pkr || 0),
        compare_at_price_pkr: editing.compare_at_price_pkr ? Number(editing.compare_at_price_pkr) : null,
        image_storage_path: editing.image_storage_path || null,
        status: editing.status, is_featured: editing.is_featured, sort_order: Number(editing.sort_order || 0),
      };
      const res = editing.id
        ? await api.admin.patch<{ bundle: { id: string } }>(`/bundles/${editing.id}`, body)
        : await api.admin.post<{ bundle: { id: string } }>('/bundles', body);
      const bundleId = editing.id ?? res.bundle.id;
      await api.admin.post(`/bundles/${bundleId}/items`, {
        items: editing.items.filter((i) => i.product_id).map((i) => ({ product_id: i.product_id, quantity: Number(i.quantity) || 1 })),
      });
      setEditing(null); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  const archive = async (id: string) => {
    if (!confirm('Archive this bundle?')) return;
    await api.admin.delete(`/bundles/${id}`).catch((e) => setError(e.message));
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bundles</h1>
          <p className="mt-1 text-sm text-black/55">Curated product combinations at a special price.</p>
        </div>
        <button className="v-btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add bundle</button>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="space-y-3">
        {bundles.map((b) => (
          <div key={b.id} className="v-card flex flex-wrap items-center gap-4 !p-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/5">
              {b.image_storage_path
                ? <img src={mediaUrl(b.image_storage_path)} alt={b.name} className="h-full w-full object-cover" />
                : <ImageIcon className="h-6 w-6 text-black/25" />}
            </div>
            <div className="min-w-40 flex-1">
              <p className="font-semibold">{b.name}</p>
              <p className="text-xs text-black/50">{b.bundle_items.map((i) => `${i.product?.name ?? 'product'} ×${i.quantity}`).join(' · ') || 'No products yet'}</p>
            </div>
            <p className="text-sm font-bold">{Number(b.bundle_price_pkr) > 0 ? `PKR ${Number(b.bundle_price_pkr).toLocaleString()}` : 'No price'}</p>
            <span className={`v-badge ${b.status === 'active' ? 'border-emerald-500 text-emerald-600' : b.status === 'draft' ? 'border-black/25 text-black/55' : 'border-red-400 text-red-500'}`}>{b.status}</span>
            <div className="flex gap-2">
              <button className="v-btn-ghost text-xs" onClick={() => openEdit(b)}><Pencil className="h-3.5 w-3.5" /></button>
              <button className="v-btn-ghost text-xs" onClick={() => archive(b.id)}><Archive className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        ))}
        {!bundles.length && <p className="v-card text-sm text-black/55">No bundles yet.</p>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">{editing.id ? 'Edit bundle' : 'New bundle'}</h2>
              <button className="v-btn-ghost p-1" onClick={() => setEditing(null)}>✕</button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="v-label">Name</label><input className="v-input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
              <div><label className="v-label">Bundle price (PKR)</label><input type="number" min="0" className="v-input" value={editing.bundle_price_pkr} onChange={(e) => setEditing({ ...editing, bundle_price_pkr: e.target.value })} /></div>
              <div><label className="v-label">Compare-at price (optional)</label><input type="number" min="0" className="v-input" value={editing.compare_at_price_pkr} onChange={(e) => setEditing({ ...editing, compare_at_price_pkr: e.target.value })} /></div>
              <div>
                <label className="v-label">Status</label>
                <select className="v-input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                  <option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option>
                </select>
              </div>
              <div><label className="v-label">Sort order</label><input type="number" className="v-input" value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="v-label">Description</label><textarea rows={3} className="v-input" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></div>
              <div className="sm:col-span-2">
                <label className="v-label">Products in this bundle</label>
                {editing.items.map((item, idx) => (
                  <div key={idx} className="mb-2 flex gap-2">
                    <select className="v-input flex-1" value={item.product_id} onChange={(e) => {
                      const items = [...editing.items]; items[idx] = { ...item, product_id: e.target.value }; setEditing({ ...editing, items });
                    }}>
                      <option value="">Select a product…</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <input type="number" min="1" className="v-input w-20" value={item.quantity} onChange={(e) => {
                      const items = [...editing.items]; items[idx] = { ...item, quantity: Number(e.target.value) || 1 }; setEditing({ ...editing, items });
                    }} />
                    <button className="v-btn-ghost" onClick={() => setEditing({ ...editing, items: editing.items.filter((_, i) => i !== idx) })}>✕</button>
                  </div>
                ))}
                <button className="v-btn-outline text-xs" onClick={() => setEditing({ ...editing, items: [...editing.items, { product_id: '', quantity: 1 }] })}><Plus className="h-3 w-3" /> Add product</button>
              </div>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={editing.is_featured} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured</label>
            </div>
            {error && <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="v-btn-primary" disabled={busy || !editing.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save bundle'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
