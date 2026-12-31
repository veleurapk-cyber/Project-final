import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';

type Order = { id: string; order_number: string; status: string; total_pkr: number; created_at: string; payment_status: string };
type Acceptance = { id: string; policy_type: string; policy_version_number: number; accepted_at: string; acceptance_context: string };
type Customer = {
  id: string; email: string; name: string | null; phone: string | null;
  default_address_line1: string | null; default_address_city: string | null; default_address_postal: string | null;
  status: string; order_count: number; last_order_at: string | null; last_login_at: string | null; registered_at: string;
};

const badge: Record<string, string> = {
  pending: 'border-amber-500 text-amber-600', confirmed: 'border-blue-500 text-blue-600',
  processing: 'border-sky-500 text-sky-600', dispatched: 'border-indigo-500 text-indigo-600',
  delivered: 'border-emerald-500 text-emerald-600', cancelled: 'border-red-500 text-red-600',
};

export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [acceptances, setAcceptances] = useState<Acceptance[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    api.admin.get<{ customer: Customer; orders: Order[]; acceptances: Acceptance[] }>(`/customers/${id}`)
      .then((d) => { setCustomer(d.customer); setOrders(d.orders); setAcceptances(d.acceptances); })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error && !customer) return <p className="v-card text-sm">{error}</p>;
  if (!customer) return <p className="text-sm text-black/50">Loading customer…</p>;

  const lifetime = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total_pkr), 0);

  return (
    <div className="space-y-6">
      <Link to="/admin/customers" className="inline-flex items-center gap-2 text-sm text-black/60 hover:text-black"><ArrowLeft className="h-4 w-4" /> All customers</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{customer.name || customer.email}</h1>
          <p className="mt-1 text-sm text-black/55">Customer ID {customer.id.slice(0, 8)}… · Registered {new Date(customer.registered_at).toLocaleDateString()}</p>
        </div>
        <span className={`v-badge ${customer.status === 'active' ? 'border-emerald-500 text-emerald-600' : 'border-red-400 text-red-500'}`}>{customer.status}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="v-card !p-4"><p className="text-xs uppercase tracking-wider text-black/50">Total orders</p><p className="text-lg font-bold">{customer.order_count}</p></div>
        <div className="v-card !p-4"><p className="text-xs uppercase tracking-wider text-black/50">Lifetime value</p><p className="text-lg font-bold">PKR {lifetime.toLocaleString()}</p></div>
        <div className="v-card !p-4"><p className="text-xs uppercase tracking-wider text-black/50">Last order</p><p className="text-sm font-semibold">{customer.last_order_at ? new Date(customer.last_order_at).toLocaleDateString() : '—'}</p></div>
        <div className="v-card !p-4"><p className="text-xs uppercase tracking-wider text-black/50">Last login</p><p className="text-sm font-semibold">{customer.last_login_at ? new Date(customer.last_login_at).toLocaleDateString() : '—'}</p></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="v-card lg:col-span-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Order history</h2>
          <div className="mt-4 space-y-3">
            {orders.map((o) => (
              <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex items-center justify-between rounded-xl border border-black/10 px-4 py-3 transition hover:border-black">
                <div>
                  <p className="text-sm font-semibold">{o.order_number}</p>
                  <p className="text-xs text-black/50">{new Date(o.created_at).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">PKR {Number(o.total_pkr).toLocaleString()}</p>
                  <span className={`v-badge ${badge[o.status] ?? 'border-black/20'}`}>{o.status}</span>
                </div>
              </Link>
            ))}
            {!orders.length && <p className="text-sm text-black/50">No orders yet.</p>}
          </div>
        </div>

        <div className="space-y-6">
          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Contact</h2>
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-semibold break-all">{customer.email}</p>
              <p className="text-black/60">{customer.phone ?? 'No phone'}</p>
            </div>
          </div>
          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Default address</h2>
            <p className="mt-3 text-sm">
              {customer.default_address_line1 ?? '—'}<br />
              {customer.default_address_city ?? ''}{customer.default_address_postal ? `, ${customer.default_address_postal}` : ''}
            </p>
          </div>
          <div className="v-card">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Policy acceptances</h2>
            <div className="mt-3 space-y-2 text-sm">
              {acceptances.map((a) => (
                <div key={a.id} className="flex items-center justify-between">
                  <span>{a.policy_type === 'terms_of_service' ? 'Terms' : 'Privacy'} v{a.policy_version_number}</span>
                  <span className="text-xs text-black/45">{new Date(a.accepted_at).toLocaleDateString()}</span>
                </div>
              ))}
              {!acceptances.length && <p className="text-black/50">None recorded.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
