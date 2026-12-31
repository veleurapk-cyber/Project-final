import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { fetchSettings, pkr, StoreSettings } from '@/lib/storefront';
import { useCart, cartSubtotal } from '@/store/cart';

interface CheckoutResult { order_id: string; order_number: string; duplicate: boolean; total_pkr?: number }

export default function Checkout() {
  const { lines, setQuantity, remove, clear } = useCart();
  const navigate = useNavigate();
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [session, setSession] = useState<{ email: string | null } | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', city: '', postal: '', notes: '' });
  const [acceptTos, setAcceptTos] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchSettings().then(setSettings).catch(() => setSettings(null));
    supabase.auth.getUser().then(({ data }) => setSession(data.user ? { email: data.user.email ?? null } : null)).catch(() => {});
  }, []);

  const subtotal = cartSubtotal(lines);
  const threshold = settings ? Number(settings.free_shipping_threshold_pkr) : 5000;
  const feeConfigured = !!settings && settings.shipping_fee_pkr !== null;
  const shipping = subtotal > threshold ? 0 : settings ? Number(settings.shipping_fee_pkr ?? 0) : 0;
  const total = subtotal + shipping;

  if (!lines.length) {
    return (
      <main className="section info">
        <span className="eyebrow">CHECKOUT</span>
        <h1>Your bag is empty.</h1>
        <p>Add essentials to your bag before checking out.</p>
        <Link className="btn" to="/shop">Explore collection</Link>
      </main>
    );
  }

  async function placeOrder() {
    setError('');
    setBusy(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const result = await api.checkout.post<CheckoutResult>({
        customer_name: form.name,
        customer_phone: form.phone,
        email_contact: form.email || session?.email || null,
        address_line1: form.address,
        address_city: form.city,
        address_postal_code: form.postal || null,
        address_notes: form.notes || null,
        items: lines.map((l) => ({ source_type: l.source_type, source_id: l.id, quantity: l.quantity })),
        accepted_tos: acceptTos,
        accepted_privacy: acceptPrivacy,
      }, idempotencyKey);
      clear();
      navigate(`/order-confirmation/${result.order_number}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order could not be placed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const canSubmit =
    feeConfigured && acceptTos && acceptPrivacy && !busy &&
    form.name.trim() && form.phone.trim() && form.address.trim() && form.city.trim();

  return (
    <main className="section info">
      <span className="eyebrow">CHECKOUT</span>
      <h1>Cash on Delivery</h1>
      <table className="order-table">
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}>
              <td>{l.name}</td>
              <td style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" onClick={() => setQuantity(l.key, l.quantity - 1)}>−</button> {l.quantity}
                <button type="button" onClick={() => setQuantity(l.key, l.quantity + 1)}>+</button>
              </td>
              <td style={{ textAlign: 'right' }}>{pkr(l.price * l.quantity)}</td>
              <td><button type="button" onClick={() => remove(l.key)}>Remove</button></td>
            </tr>
          ))}
          <tr><td><strong>Subtotal</strong></td><td /><td style={{ textAlign: 'right' }}><strong>{pkr(subtotal)}</strong></td><td /></tr>
          <tr>
            <td>Shipping</td><td /><td style={{ textAlign: 'right' }}>
              {shipping === 0 && subtotal > 0 ? 'Free' : feeConfigured ? pkr(shipping) : 'Awaiting configuration'}
            </td><td />
          </tr>
          <tr><td><strong>Total payable on delivery</strong></td><td /><td style={{ textAlign: 'right' }}><strong>{pkr(total)}</strong></td><td /></tr>
        </tbody>
      </table>
      <p>Delivery within Pakistan only. Free shipping applies only when the eligible product total is strictly greater than {pkr(threshold)}. Exactly {pkr(threshold)} does not qualify.</p>

      <form
        className="submission"
        onSubmit={(e) => { e.preventDefault(); if (canSubmit) void placeOrder(); }}
      >
        <label>Full name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Phone<input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03XX-XXXXXXX" /></label>
        <label>Email (for order confirmation — optional)
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={session?.email ?? 'you@example.com'} />
        </label>
        <label>Address<input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <label>City<input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
        <label>Postal code (optional)<input value={form.postal} onChange={(e) => setForm({ ...form, postal: e.target.value })} /></label>
        <label>Delivery notes (optional)<textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>

        <label className="check">
          <input type="checkbox" checked={acceptTos} onChange={(e) => setAcceptTos(e.target.checked)} />
          <span>I accept the <Link to="/terms-and-conditions" target="_blank">Terms of Service</Link></span>
        </label>
        <label className="check">
          <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} />
          <span>I acknowledge the <Link to="/privacy-policy" target="_blank">Privacy Policy</Link></span>
        </label>

        {!feeConfigured && <p role="alert">Checkout is not yet configured: the shipping fee has not been set by the store.</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={!canSubmit}>{busy ? 'Placing order…' : 'Place Order — Cash on Delivery'}</button>
        <p className="muted">You will pay the total in cash when your order is delivered.</p>
      </form>
    </main>
  );
}
