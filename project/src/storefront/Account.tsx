import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { fetchMyOrders, MyOrder, pkr } from '@/lib/storefront';

export default function Account() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState<{ id: string; email: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<MyOrder[]>([]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user) {
        setUser({ id: data.session.user.id, email: data.session.user.email ?? null });
        fetchMyOrders().then(setOrders).catch(() => setOrders([]));
      }
      setLoading(false);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setMessage(''); setBusy(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
        if (error) throw error;
        setMessage('Account created. You are now signed in.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      const { data } = await supabase.auth.getUser();
      if (data.user) setUser({ id: data.user.id, email: data.user.email ?? null });
      fetchMyOrders().then(setOrders).catch(() => setOrders([]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to continue. Check your details and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUser(null);
    setOrders([]);
  }

  if (loading) return <main className="section account"><p>Loading your account…</p></main>;

  return (
    <main className="section account">
      <span className="eyebrow">YOUR VELEURA</span>
      <h1>{user ? 'My Account' : mode === 'signup' ? 'Create an Account' : 'Welcome back.'}</h1>
      {user ? (
        <>
          <p>{user.email}</p>
          <div className="button-row">
            <button onClick={signOut}>Sign Out</button>
          </div>
          <h2>Order History</h2>
          {orders.length ? (
            <table className="order-table">
              <thead><tr><th>Order</th><th>Date</th><th>Status</th><th>Total</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.order_number}</td>
                    <td>{new Date(o.created_at).toLocaleDateString()}</td>
                    <td>{o.status}</td>
                    <td>{pkr(o.total_pkr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>No orders yet. Your orders will appear here after your first purchase.</p>
          )}
          <Link to="/order-tracking">Order tracking information ↗</Link>
        </>
      ) : (
        <form className="submission" onSubmit={submit}>
          {mode === 'signup' && <label>Name<input required value={name} onChange={(e) => setName(e.target.value)} /></label>}
          <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Password
            <input type="password" required minLength={10} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            <small>At least 10 characters.</small>
          </label>
          <button disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create Account' : 'Sign In'}</button>
          <div className="button-row">
            <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setMessage(''); }}>
              {mode === 'signup' ? 'Sign in instead' : 'Create an account'}
            </button>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
