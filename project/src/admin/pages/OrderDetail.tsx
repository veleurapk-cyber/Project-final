import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';

type Item = { id: string; source_type: string; product_name: string; unit_price_pkr: number; quantity: number; line_total_pkr: number; product_snapshot: Record<string, unknown> };
type HistoryEntry = { id: string; from_status: string | null; to_status: string; note: string | null; created_at: string };
type Note = { id: string; note: string; created_at: string };
type Acceptance = { id: string; policy_type: string; policy_version_number: number; accepted_at: string };
type OrderDetail = {
  id: string; order_number: string; customer_id: string | null; customer_name: string; customer_phone: string;
  email_contact: string | null; address_line1: string; address_city: string; address_postal_code: string | null;
  subtotal_pkr: number; shipping_fee_pkr: number; discount_pkr: number; total_pkr: number;
  payment_method: string; payment_status: string; status: string; guest_checkout: boolean; created_at: string;
};

const STATUSES = ['pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'];
const badge: Record<string, string> = {
  pending: 'border-amber-500 text-amber-600', confirmed: 'border-blue-500 text-blue-600',
  processing: 'border-sky-500 text-sky-600', dispatched: 'border-indigo-500 text-indigo-600',
  delivered: 'border-emerald-500 text-emerald-600', cancelled: 'border-red-500 text-red-600',
};

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [acceptances, setAcceptances] = useState<Acceptance[]>([]);
  const [newNote, setNewNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    api.admin.get<{ order: OrderDetail; items: Item[]; history: HistoryEntry[]; notes: Note[]; acceptances: Acceptance[] }>(`/orders/${id}`)
      .then((d) => { setOrder(d.order); setItems(d.items); setHistory(d.history); setNotes(d.notes); setAcceptances(d.acceptances); })
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const changeStatus = async (next: string) => {
    if (!id || !order) return;
    if (next === 'cancelled' && !confirm('Cancel this order? Reserved stock will be returned to inventory.')) return;
    setBusy(true);
    await api.admin.patch(`/orders/${id}/status`, { status: next }).catch((e) => setError(e.message));
    setBusy(false); load();
  };

  const addNote = async () => {
    if (!id || !newNote.trim()) return;
    setBusy(true);
    await api.admin.post(`/orders/${id}/notes`, { note: newNote.trim() }).catch((e) => setError(e.message));
    setNewNote(''); setBusy(false); load();
  };

  if (error && !order) return <p className="v-card text-sm">{error}</p>;
  if (!order) return <p className="text-sm text-black/50">Loading order…</p>;

  return (
    <div className="space-y-6">
      <Link to="/admin/orders" className="inline-flex items-center gap-2 text-sm text-black/60 hover:text-black"><ArrowLeft className="h-4 w-4" /> All orders</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{order.order_number}</h1>
          <p className="mt-1 text-sm text-black/55">
            {new Date(order.created_at).toLocaleString()} · Cash on Delivery · {order.guest_checkout ? 'Guest' : 'Account order'}
          </p>
        </div>
        <span className={`v-badge ${badge[order.status] ?? 'border-black/20'} text-sm`}>{order.status}</span>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Items</h2>
            <div className="mt-4 divide-y divide-black/5">
              {items.map((i) => (
                <div key={i.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="font-medium">{i.product_name}{i.source_type === 'bundle' && <span className="ml-2 v-badge border-black/20 text-black/55">bundle</span>}</p>
                    <p className="text-xs text-black/50">PKR {Number(i.unit_price_pkr).toLocaleString()} × {i.quantity}</p>
                  </div>
                  <p className="font-semibold">PKR {Number(i.line_total_pkr).toLocaleString()}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-1.5 border-t border-black/10 pt-4 text-sm">
              <div className="flex justify-between"><span className="text-black/55">Subtotal</span><span>PKR {Number(order.subtotal_pkr).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-black/55">Shipping</span><span>{Number(order.shipping_fee_pkr) === 0 ? 'Free' : `PKR ${Number(order.shipping_fee_pkr).toLocaleString()}`}</span></div>
              {Number(order.discount_pkr) > 0 && <div className="flex justify-between"><span className="text-black/55">Discount</span><span>− PKR {Number(order.discount_pkr).toLocaleString()}</span></div>}
              <div className="flex justify-between border-t border-black/10 pt-2 text-base font-bold"><span>Total payable</span><span>PKR {Number(order.total_pkr).toLocaleString()}</span></div>
            </div>
          </div>

          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Status history</h2>
            <div className="mt-4 space-y-2.5">
              {history.map((h) => (
                <div key={h.id} className="flex items-start justify-between text-sm">
                  <span>
                    {h.from_status ? `${h.from_status} → ` : ''}<strong>{h.to_status}</strong>
                    {h.note && <span className="block text-xs text-black/50">{h.note}</span>}
                  </span>
                  <span className="text-xs text-black/45">{new Date(h.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Policy acceptance record</h2>
            <div className="mt-4 space-y-2 text-sm">
              {acceptances.map((a) => (
                <div key={a.id} className="flex items-center justify-between">
                  <span>{a.policy_type === 'terms_of_service' ? 'Terms of Service' : 'Privacy Policy'} — v{a.policy_version_number}</span>
                  <span className="text-xs text-black/45">{new Date(a.accepted_at).toLocaleString()}</span>
                </div>
              ))}
              {!acceptances.length && <p className="text-black/50">No acceptance records found.</p>}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Customer</h2>
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-semibold">{order.customer_name}</p>
              <p className="text-black/60">{order.customer_phone}</p>
              {order.email_contact && <p className="text-black/60">{order.email_contact}</p>}
              {order.customer_id
                ? <Link to={`/admin/customers/${order.customer_id}`} className="mt-1 inline-block text-xs font-semibold underline underline-offset-4">View customer profile</Link>
                : <p className="mt-1 text-xs text-black/45">Guest customer (no account)</p>}
            </div>
          </div>

          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Delivery address</h2>
            <p className="mt-3 text-sm leading-relaxed">
              {order.address_line1}<br />{order.address_city}{order.address_postal_code ? `, ${order.address_postal_code}` : ''}
            </p>
          </div>

          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Update status</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <button key={s} disabled={busy || s === order.status}
                  className={s === order.status ? 'v-btn-primary text-xs' : 'v-btn-outline text-xs'}
                  onClick={() => changeStatus(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Internal notes</h2>
            <div className="mt-3 space-y-2">
              {notes.map((n) => (
                <div key={n.id} className="rounded-xl bg-black/[0.03] px-3 py-2 text-sm">
                  <p>{n.note}</p>
                  <p className="mt-1 text-xs text-black/45">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              ))}
              {!notes.length && <p className="text-sm text-black/50">No notes yet.</p>}
            </div>
            <div className="mt-3 flex gap-2">
              <input className="v-input" placeholder="Add an internal note…" value={newNote} onChange={(e) => setNewNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} />
              <button className="v-btn-primary shrink-0" disabled={busy || !newNote.trim()} onClick={addNote}>Add</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
