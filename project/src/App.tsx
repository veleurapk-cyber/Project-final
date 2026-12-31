import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { RequireAdmin } from '@/admin/components/RequireAdmin';
import AdminLayout from '@/admin/components/AdminLayout';
import AdminLogin from '@/admin/pages/Login';
import Overview from '@/admin/pages/Overview';
import Products from '@/admin/pages/Products';
import Bundles from '@/admin/pages/Bundles';
import Orders from '@/admin/pages/Orders';
import OrderDetail from '@/admin/pages/OrderDetail';
import Customers from '@/admin/pages/Customers';
import CustomerDetail from '@/admin/pages/CustomerDetail';
import Links from '@/admin/pages/Links';
import Content from '@/admin/pages/Content';
import Policies from '@/admin/pages/Policies';
import EmailNotifications from '@/admin/pages/EmailNotifications';
import StoreSettings from '@/admin/pages/StoreSettings';

import SiteChrome from '@/storefront/SiteChrome';
import Home from '@/storefront/Home';
import CatalogGrid from '@/storefront/CatalogGrid';
import ProductDetail from '@/storefront/ProductDetail';
import { BundleCard } from '@/storefront/BundleCard';
import Checkout from '@/storefront/Checkout';
import Account from '@/storefront/Account';
import OrderConfirmation from '@/storefront/OrderConfirmation';
import { InfoPage, PolicyPage, OrderTracking, SkincareRoutine } from '@/storefront/InfoPages';
import { Product, Bundle, fetchProducts, fetchBundles } from '@/lib/storefront';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function ShopPage({ products, bundles }: { products: Product[]; bundles: Bundle[] }) {
  return (
    <main>
      <CatalogGrid products={products} title="The Collection." filters />
      <BundleSection bundles={bundles} />
    </main>
  );
}

function BundlesPage({ bundles }: { bundles: Bundle[] }) {
  return (
    <section className="section">
      <div className="section-heading">
        <div><span className="eyebrow">APPROVED BUNDLES</span><h2>The Bundles.</h2></div>
        <span className="muted">{bundles.length} considered sets.</span>
      </div>
      <div className="product-grid">
        {bundles.map((b) => <BundleCard key={b.id} bundle={b} />)}
      </div>
    </section>
  );
}

function BundleSection({ bundles }: { bundles: Bundle[] }) {
  if (!bundles.length) return null;
  return (
    <section className="section">
      <div className="section-heading">
        <div><span className="eyebrow">APPROVED BUNDLES</span><h2>Better, together.</h2></div>
        <span className="muted">{bundles.length} considered sets.</span>
      </div>
      <div className="product-grid">
        {bundles.map((b) => <BundleCard key={b.id} bundle={b} />)}
      </div>
    </section>
  );
}

function ProductPage({ products }: { products: Product[] }) {
  const { handle } = useParams();
  const item = products.find((p) => p.slug === handle);
  if (!item) {
    return (
      <main className="section info">
        <h1>Product not found.</h1>
        <p>This product is not available. It may have been renamed or removed.</p>
        <Link className="btn" to="/shop">Browse the Collection</Link>
      </main>
    );
  }
  return <ProductDetail product={item} products={products} />;
}

function Storefront({ products, bundles }: { products: Product[]; bundles: Bundle[] }) {
  return (
    <SiteChrome>
      <Routes>
        <Route path="/" element={<Home products={products} bundles={bundles} />} />
        <Route path="/shop" element={<ShopPage products={products} bundles={bundles} />} />
        <Route path="/bundles" element={<BundlesPage bundles={bundles} />} />
        <Route path="/product/:handle" element={<ProductPage products={products} />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/account" element={<Account />} />
        <Route path="/order-confirmation/:orderNumber" element={<OrderConfirmation />} />
        <Route path="/wishlist" element={<div className="section info"><h1>Wishlist</h1><p>Wishlist will appear here after sign in.</p></div>} />
        <Route path="/about-us" element={<InfoPage pageKey="about-us" />} />
        <Route path="/faqs" element={<InfoPage pageKey="faqs" />} />
        <Route path="/shipping-and-returns" element={<InfoPage pageKey="shipping-and-returns" />} />
        <Route path="/contact" element={<InfoPage pageKey="contact" />} />
        <Route path="/order-tracking" element={<OrderTracking />} />
        <Route path="/skincare-routine" element={<SkincareRoutine />} />
        <Route path="/terms-and-conditions" element={<PolicyPage type="terms_of_service" />} />
        <Route path="/privacy-policy" element={<PolicyPage type="privacy_policy" />} />
        <Route path="*" element={
          <main className="section info"><h1>Page not found.</h1><Link className="btn" to="/">Back to Home</Link></main>
        } />
      </Routes>
    </SiteChrome>
  );
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([fetchProducts(), fetchBundles()])
      .then(([p, b]) => { setProducts(p); setBundles(b); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<Overview />} />
          <Route path="products" element={<Products />} />
          <Route path="bundles" element={<Bundles />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="links" element={<Links />} />
          <Route path="content" element={<Content />} />
          <Route path="policies" element={<Policies />} />
          <Route path="email" element={<EmailNotifications />} />
          <Route path="settings" element={<StoreSettings />} />
        </Route>
        <Route path="*" element={<Storefront products={products} bundles={bundles} />} />
      </Routes>
      {!loaded && null}
    </BrowserRouter>
  );
}
