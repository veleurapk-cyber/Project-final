import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Archive, ImageIcon, Star, Search } from 'lucide-react';
import { api, mediaUrl } from '@/lib/api';
import { supabase } from '@/lib/supabase';

type Image = { id: string; storage_path: string; alt_text: string | null; sort_order: number; is_main: boolean };
type Product = {
  id: string; name: string; slug: string; description: string | null;
  ingredients: string | null; how_to_use: string | null; precautions: string | null;
  price_pkr: number; compare_at_price_pkr: number | null; stock_qty: number;
  track_inventory: boolean; low_stock_threshold: number; allow_backorder: boolean;
  status: string; is_featured: boolean; category_id: string | null;
  product_images: Image[]; categories: { id: string; name: string } | null;
};
type Category = { id: string; name: string };

const EMPTY = {
  name: '', description: '', ingredients: '', how_to_use: '', precautions: '',
  price_pkr: '', compare_at_price_pkr: '', stock_qty: '0', track_inventory: true,
  low_stock_threshold: '5', allow_backorder: false, status: 'draft', is_featured: false, category_id: '',
};

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState<(typeof EMPTY & { id?: string }) | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (statusFilter) params.set('status', statusFilter);
    api.admin.get<{ products: Product[] }>(`/products?${params}`).then((d) => setProducts(d.products)).catch((e) => setError(e.message));
  }, [search, statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.admin.get<{ categories: Category[] }>('/categories').then((d) => setCategories(d.categories)).catch(() => {});
  }, []);

  const openNew = () => setEditing({ ...EMPTY });
  const openEdit = (p: Product) => setEditing({
    id: p.id, name: p.name, description: p.description ?? '', ingredients: p.ingredients ?? '',
    how_to_use: p.how_to_use ?? '', precautions: p.precautions ?? '',
    price_pkr: String(p.price_pkr), compare_at_price_pkr: p.compare_at_price_pkr != null ? String(p.compare_at_price_pkr) : '',
    stock_qty: String(p.stock_qty), track_inventory: p.track_inventory,
    low_stock_threshold: String(p.low_stock_threshold), allow_backorder: p.allow_backorder,
    status: p.status, is_featured: p.is_featured, category_id: p.category_id ?? '',
  });

  const save = async () => {
    if (!editing) return;
    setBusy(true); setError('');
    try {
      const body = { ...editing, price_pkr: Number(editing.price_pkr || 0), compare_at_price_pkr: editing.compare_at_price_pkr ? Number(editing.compare_at_price_pkr) : null };
      if (editing.id) await api.admin.patch(`/products/${editing.id}`, body);
      else await api.admin.post('/products', body);
      setEditing(null); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); } finally { setBusy(false); }
  };

  const archive = async (id: string) => {
    if (!confirm('Archive this product? It will be hidden from the store.')) return;
    await api.admin.delete(`/products/${id}`).catch((e) => setError(e.message));
    load();
  };

  const toggleFeatured = async (p: Product) => {
    await api.admin.patch(`/products/${p.id}`, { is_featured: !p.is_featured }).catch((e) => setError(e.message));
    load();
  };

  const uploadImages = async (productId: string, files: FileList) => {
    setUploading(true); setError('');
    try {
      const images: { storage_path: string; sort_order: number }[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const path = `products/${productId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error: upErr } = await supabaseUpload(file, path);
        if (upErr) throw new Error(upErr.message);
        images.push({ storage_path: path, sort_order: i });
      }
      if (images.length) {
        await api.admin.post(`/products/${productId}/images`, { images });
        load();
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed'); } finally { setUploading(false); }
  };

  const setMain = async (productId: string, imageId: string) => {
    await api.admin.patch(`/images/${imageId}`, { is_main: true });
    load();
  };

  const removeImage = async (imageId: string) => {
    if (!confirm('Remove this image?')) return;
    await api.admin.delete(`/images/${imageId}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="mt-1 text-sm text-black/55">{products.length} products · prices in PKR</p>
        </div>
        <button className="v-btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add product</button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" />
          <input className="v-input w-56 pl-9" placeholder="Search products…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="v-input w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="space-y-3">
        {products.map((p) => (
          <div key={p.id} className="v-card flex flex-wrap items-center gap-4 !p-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/5">
              {p.product_images?.find((i) => i.is_main) || p.product_images?.[0]
                ? <img src={mediaUrl((p.product_images.find((i) => i.is_main) ?? p.product_images[0]).storage_path)} alt={p.name} className="h-full w-full object-cover" />
                : <ImageIcon className="h-6 w-6 text-black/25" />}
            </div>
            <div className="min-w-40 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{p.name}</p>
                {p.is_featured && <Star className="h-3.5 w-3.5 fill-black text-black" />}
              </div>
              <p className="text-xs text-black/50">{p.categories?.name ?? 'Uncategorised'} · {p.slug}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold">{Number(p.price_pkr) > 0 ? `PKR ${Number(p.price_pkr).toLocaleString()}` : 'No price'}</p>
              <p className="text-xs text-black/50">Stock: {p.track_inventory ? p.stock_qty : 'untracked'}</p>
            </div>
            <span className={`v-badge ${p.status === 'active' ? 'border-emerald-500 text-emerald-600' : p.status === 'draft' ? 'border-black/25 text-black/55' : 'border-red-400 text-red-500'}`}>{p.status}</span>
            <div className="flex gap-2">
              <label className="v-btn-outline cursor-pointer text-xs">
                <ImageIcon className="h-3.5 w-3.5" />
                {uploading ? 'Uploading…' : 'Images'}
                <input type="file" accept="image/*" multiple className="hidden" disabled={uploading} onChange={(e) => e.target.files && uploadImages(p.id, e.target.files)} />
              </label>
              <button className="v-btn-ghost text-xs" onClick={() => toggleFeatured(p)} title="Feature"><Star className={`h-4 w-4 ${p.is_featured ? 'fill-black' : ''}`} /></button>
              <button className="v-btn-ghost text-xs" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></button>
              <button className="v-btn-ghost text-xs" onClick={() => archive(p.id)}><Archive className="h-3.5 w-3.5" /></button>
            </div>
            {p.product_images?.length > 0 && (
              <div className="flex w-full gap-2 border-t border-black/5 pt-3">
                {p.product_images.sort((a, b) => a.sort_order - b.sort_order).map((img) => (
                  <div key={img.id} className="group relative">
                    <img src={mediaUrl(img.storage_path)} alt={img.alt_text ?? p.name} className="h-14 w-14 rounded-lg border border-black/10 object-cover" />
                    <div className="absolute inset-0 hidden items-center justify-center gap-1 rounded-lg bg-black/60 group-hover:flex">
                      {!img.is_main && <button onClick={() => setMain(p.id, img.id)} className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold" title="Set main">MAIN</button>}
                      <button onClick={() => removeImage(img.id)} className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-red-600" title="Delete">×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {!products.length && <p className="v-card text-sm text-black/55">No products found.</p>}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">{editing.id ? 'Edit product' : 'New product'}</h2>
              <button className="v-btn-ghost p-1" onClick={() => setEditing(null)}>✕</button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="v-label">Name</label><input className="v-input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
              <div><label className="v-label">Price (PKR)</label><input type="number" min="0" className="v-input" value={editing.price_pkr} onChange={(e) => setEditing({ ...editing, price_pkr: e.target.value })} /></div>
              <div><label className="v-label">Compare-at price (optional)</label><input type="number" min="0" className="v-input" value={editing.compare_at_price_pkr} onChange={(e) => setEditing({ ...editing, compare_at_price_pkr: e.target.value })} /></div>
              <div><label className="v-label">Stock quantity</label><input type="number" min="0" className="v-input" value={editing.stock_qty} onChange={(e) => setEditing({ ...editing, stock_qty: e.target.value })} /></div>
              <div>
                <label className="v-label">Category</label>
                <select className="v-input" value={editing.category_id} onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}>
                  <option value="">None</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2"><label className="v-label">Description</label><textarea rows={4} className="v-input" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="v-label">Ingredients</label><textarea rows={3} className="v-input" value={editing.ingredients} onChange={(e) => setEditing({ ...editing, ingredients: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="v-label">How to use</label><textarea rows={3} className="v-input" value={editing.how_to_use} onChange={(e) => setEditing({ ...editing, how_to_use: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="v-label">Precautions</label><textarea rows={3} className="v-input" value={editing.precautions} onChange={(e) => setEditing({ ...editing, precautions: e.target.value })} /></div>
              <div>
                <label className="v-label">Status</label>
                <select className="v-input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                  <option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option>
                </select>
              </div>
              <div className="flex items-end gap-4 pb-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={editing.track_inventory} onChange={(e) => setEditing({ ...editing, track_inventory: e.target.checked })} /> Track inventory</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={editing.is_featured} onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked })} /> Featured</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={editing.allow_backorder} onChange={(e) => setEditing({ ...editing, allow_backorder: e.target.checked })} /> Allow backorder</label>
              </div>
              <div><label className="v-label">Low-stock alert threshold</label><input type="number" min="0" className="v-input" value={editing.low_stock_threshold} onChange={(e) => setEditing({ ...editing, low_stock_threshold: e.target.value })} /></div>
            </div>
            {error && <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="v-btn-primary" disabled={busy || !editing.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save product'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

async function supabaseUpload(file: File, path: string) {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) throw new Error('Sign in required to upload');
  return supabase.storage.from('product-images').upload(path, file, { upsert: false });
}
