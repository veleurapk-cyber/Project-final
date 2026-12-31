import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ContentPage, PolicyVersion, fetchPages, fetchPolicy } from '@/lib/storefront';

const FALLBACK: Record<string, string> = {
  'about-us': 'VELEURA is a premium skincare brand operating exclusively in Pakistan. Our complete brand story will be published here.',
};

export function InfoPage({ pageKey, titleOverride }: { pageKey: string; titleOverride?: string }) {
  const [page, setPage] = useState<ContentPage | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPages().then((pages) => {
      if (active) { setPage(pages.find((p) => p.page_key === pageKey) ?? null); setLoaded(true); }
    }).catch(() => setLoaded(true));
    return () => { active = false; };
  }, [pageKey]);

  const title = titleOverride ?? page?.title ?? pageKey.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <main className="section info">
      <span className="eyebrow">VELEURA / {title.toUpperCase()}</span>
      <h1>{title}</h1>
      {page ? <div className="policy-copy" dangerouslySetInnerHTML={{ __html: page.content_html }} />
        : loaded ? <p>{FALLBACK[pageKey] ?? 'This page is awaiting publication. Please check back soon.'}</p> : <p>Loading…</p>}
    </main>
  );
}

export function PolicyPage({ type }: { type: 'terms_of_service' | 'privacy_policy' }) {
  const [policy, setPolicy] = useState<PolicyVersion | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPolicy(type).then((p) => { if (active) { setPolicy(p); setLoaded(true); } }).catch(() => setLoaded(true));
    return () => { active = false; };
  }, [type]);

  const title = type === 'terms_of_service' ? 'Terms and Conditions' : 'Privacy Policy';
  return (
    <main className="section info">
      <span className="eyebrow">VELEURA / {title.toUpperCase()}</span>
      <h1>{title}</h1>
      {policy ? (
        <>
          <p className="muted">Version {policy.version_number} — published {policy.published_at ? new Date(policy.published_at).toLocaleDateString() : ''}</p>
          <div className="policy-copy" dangerouslySetInnerHTML={{ __html: policy.content_html }} />
        </>
      ) : loaded ? <p>The approved policy is awaiting publication. This is an editable placeholder, not a final legal policy.</p> : <p>Loading…</p>}
    </main>
  );
}

export function OrderTracking() {
  return (
    <main className="section info">
      <span className="eyebrow">VELEURA / ORDER TRACKING</span>
      <h1>Order Tracking</h1>
      <p>Sign in to My Account to see your order history and current order status. Orders placed with Cash on Delivery can be tracked from your account page.</p>
      <Link className="btn" to="/account">My Account</Link>
    </main>
  );
}

export function SkincareRoutine() {
  const [params] = useSearchParams();
  const { slug } = useParams();
  const concern = params.get('concern') ?? 'Hydration';
  void slug;
  return (
    <main className="section info">
      <span className="eyebrow">VELEURA / SKINCARE ROUTINE</span>
      <h1>Skincare Routine</h1>
      <p>Tell us your skin concern and preference to discover products from the VELEURA collection. This discovery tool is not a diagnosis, treatment or medical recommendation.</p>
      <div className="filters">
        <label>Your concern
          <select value={concern}>{['Hydration', 'Oiliness', 'Uneven tone', 'Texture'].map((t) => <option key={t}>{t}</option>)}</select>
        </label>
      </div>
      <p>Product matching for {concern.toLowerCase()} will appear as approved product information is published.</p>
      <Link className="btn" to="/shop">Browse the Collection</Link>
    </main>
  );
}
