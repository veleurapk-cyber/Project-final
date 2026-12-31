import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';

type Order = {
  id: string; order_number: string; customer_id: string | null; customer_name: string;
  customer_phone: string; address_city: string; total_pkr: number; status: string;
  payment_status: string; created_at: string;
};

const STATUSES = ['pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'];
const badge: Record<string, string> = {
  pending: 'border-amber-500 text-amber-600', confirmed: 'border-blue-500 text-blue-600',
  processing: 'border-sky-500 text-sky-600', dispatched: 'border-indigo-500 text-indigo-600',
  delivered: 'border-emerald-500 text-emerald-600', cancelled: 'border-red-500 text-red-600',
};

export default function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (status) params.set('status', status);
    api.admin.get<{ orders: Order[] }>(`/orders?${params}`).then((d) => setOrders(d.orders)).catch((e) => setError(e.message));
  }, [search, status]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
        <p className="mt-1 text-sm text-black/55">Cash on Delivery orders.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" />
          <input className="v-input w-64 pl-9" placeholder="Order number, name or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="v-input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-black/10 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/50">
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-black/5 transition hover:bg-black/[0.02]">
                <td className="px-4 py-3">
                  <Link to={`/admin/orders/${o.id}`} className="font-semibold underline-offset-4 hover:underline">{o.order_number}</Link>
                </td>
                <td className="px-4 py-3">
                  {o.customer_id
                    ? <Link to={`/admin/customers/${o.customer_id}`} className="underline-offset-4 hover:underline">{o.customer_name}</Link>
                    : o.customer_name}
                  <span className="block text-xs text-black/45">{o.customer_id ? 'Account' : 'Guest'}</span>
                </td>
                <td className="px-4 py-3">{o.address_city}</td>
                <td className="px-4 py-3 font-semibold">PKR {Number(o.total_pkr).toLocaleString()}</td>
                <td className="px-4 py-3"><span className={`v-badge ${badge[o.status] ?? 'border-black/20'}`}>{o.status}</span></td>
                <td className="px-4 py-3 text-black/60">{new Date(o.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
            {!orders.length && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-black/50">No orders found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
