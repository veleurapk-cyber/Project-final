import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';

type Customer = {
  id: string; email: string; name: string | null; phone: string | null;
  status: string; order_count: number; last_order_at: string | null;
  last_login_at: string | null; registered_at: string;
};

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const params = search ? `?q=${encodeURIComponent(search)}` : '';
    api.admin.get<{ customers: Customer[] }>(`/customers${params}`).then((d) => setCustomers(d.customers)).catch((e) => setError(e.message));
  }, [search]);
  useEffect(() => { load(); }, [load]);

  const toggleStatus = async (c: Customer) => {
    await api.admin.patch(`/customers/${c.id}`, { status: c.status === 'active' ? 'disabled' : 'active' }).catch((e) => setError(e.message));
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
        <p className="mt-1 text-sm text-black/55">{customers.length} registered accounts.</p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" />
        <input className="v-input pl-9" placeholder="Search name, email or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-black/10 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/50">
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Registered</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-black/5 transition hover:bg-black/[0.02]">
                <td className="px-4 py-3">
                  <Link to={`/admin/customers/${c.id}`} className="font-semibold underline-offset-4 hover:underline">{c.name || '—'}</Link>
                  <span className="block text-xs text-black/45">{c.email}</span>
                </td>
                <td className="px-4 py-3">{c.phone ?? '—'}</td>
                <td className="px-4 py-3">{c.order_count}</td>
                <td className="px-4 py-3 text-black/60">{new Date(c.registered_at).toLocaleDateString()}</td>
                <td className="px-4 py-3">
                  <button onClick={() => toggleStatus(c)} className={`v-badge ${c.status === 'active' ? 'border-emerald-500 text-emerald-600' : 'border-red-400 text-red-500'}`}>
                    {c.status}
                  </button>
                </td>
              </tr>
            ))}
            {!customers.length && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-black/50">No customers found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
