import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ShoppingCart, Users, Wallet, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';

type Stats = {
  products: { total: number; active: number; lowStock: number };
  orders: { total: number; byStatus: Record<string, number> };
  customers: { total: number };
  revenuePkr: number;
  recentOrders: { id: string; order_number: string; customer_name: string; total_pkr: number; status: string; created_at: string }[];
};

const statusColors: Record<string, string> = {
  pending: 'border-amber-500 text-amber-600',
  confirmed: 'border-blue-500 text-blue-600',
  processing: 'border-sky-500 text-sky-600',
  dispatched: 'border-indigo-500 text-indigo-600',
  delivered: 'border-emerald-500 text-emerald-600',
  cancelled: 'border-red-500 text-red-600',
};

export default function Overview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.admin
      .get<Stats>('/stats')
      .then(setStats)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load stats'));
  }, []);

  if (error) return <p className="v-card text-sm text-black/70">{error}</p>;
  if (!stats) return <p className="text-sm text-black/50">Loading overview…</p>;

  const cards = [
    { label: 'Total orders', value: stats.orders.total, icon: ShoppingCart },
    { label: 'Revenue (COD)', value: `PKR ${stats.revenuePkr.toLocaleString()}`, icon: Wallet },
    { label: 'Customers', value: stats.customers.total, icon: Users },
    { label: 'Active products', value: `${stats.products.active}/${stats.products.total}`, icon: Package },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard overview</h1>
        <p className="mt-1 text-sm text-black/55">Your store at a glance.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="v-card flex items-center gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-black text-white">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs uppercase tracking-wider text-black/50">{label}</p>
              <p className="text-lg font-bold">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {stats.products.lowStock > 0 && (
        <div className="v-card flex items-center gap-3 border-amber-300 bg-amber-50">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <p className="text-sm text-amber-800">
            {stats.products.lowStock} product{stats.products.lowStock > 1 ? 's are' : ' is'} low on stock.
            <Link to="/admin/products" className="ml-1 font-semibold underline">Review inventory</Link>
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="v-card">
          <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Orders by status</h2>
          <div className="mt-4 space-y-2.5">
            {['pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'].map((s) => (
              <div key={s} className="flex items-center justify-between text-sm">
                <span className="v-badge border-black/20 text-black/70">{s}</span>
                <span className="font-semibold">{stats.orders.byStatus[s] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="v-card">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-black/60">Recent orders</h2>
            <Link to="/admin/orders" className="text-xs font-semibold underline underline-offset-4">View all</Link>
          </div>
          <div className="mt-4 space-y-3">
            {stats.recentOrders.length === 0 && <p className="text-sm text-black/50">No orders yet.</p>}
            {stats.recentOrders.map((o) => (
              <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex items-center justify-between rounded-xl border border-black/10 px-4 py-3 transition hover:border-black">
                <div>
                  <p className="text-sm font-semibold">{o.order_number}</p>
                  <p className="text-xs text-black/50">{o.customer_name} · {new Date(o.created_at).toLocaleDateString()}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">PKR {Number(o.total_pkr).toLocaleString()}</p>
                  <span className={`v-badge ${statusColors[o.status] ?? 'border-black/20 text-black/60'}`}>{o.status}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
