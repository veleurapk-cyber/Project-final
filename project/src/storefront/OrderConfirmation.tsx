import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { pkr } from '@/lib/storefront';

export default function OrderConfirmation() {
  const { orderNumber } = useParams();
  const [emailNote] = useState(() => '');
  useEffect(() => { void emailNote; }, [emailNote]);
  return (
    <main className="section info">
      <span className="eyebrow">ORDER RECEIVED</span>
      <h1>Thank you.</h1>
      <p>Your order <strong>{orderNumber}</strong> has been placed with Cash on Delivery.</p>
      <p>You will pay the total in cash when your order arrives. A confirmation email will be sent if you provided an email address.</p>
      <div className="button-row">
        <Link className="btn" to="/shop">Continue Shopping</Link>
        <Link className="btn outline" to="/account">View Order History</Link>
      </div>
    </main>
  );
}
