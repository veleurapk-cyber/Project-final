import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Heart, Menu, Search, ShoppingBag, UserRound, X } from 'lucide-react';
import { useCart, cartCount, cartSubtotal, CartLine } from '@/store/cart';
import { fetchSettings, fetchLinks, pkr, StoreSettings, WebsiteLink } from '@/lib/storefront';

function useLinks() {
  const [links, setLinks] = useState<WebsiteLink[]>([]);
  useEffect(() => {
    fetchLinks().then(setLinks).catch(() => setLinks([]));
  }, []);
  return links;
}

function CartDrawer({ onClose }: { onClose: () => void }) {
  const { lines, setQuantity, remove } = useCart();
  const subtotal = cartSubtotal(lines);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <button className="icon" aria-label="Close bag" onClick={onClose}><X /></button>
        <section className="cart-panel">
          <span className="eyebrow">YOUR SELECTION</span>
          <h1>Shopping Bag</h1>
          {!lines.length ? (
            <div className="empty">
              <p>Your bag is waiting for your essentials.</p>
              <Link className="btn" to="/shop" onClick={onClose}>Explore collection</Link>
            </div>
          ) : (
            <>
              {lines.map((l: CartLine) => (
                <div className="cart-line" key={l.key}>
                  <h3>{l.name}</h3>
                  <p>{pkr(l.price)}</p>
                  <div className="quantity">
                    <button aria-label={`Decrease ${l.name}`} onClick={() => setQuantity(l.key, l.quantity - 1)}>−</button>
                    <span>{l.quantity}</span>
                    <button aria-label={`Increase ${l.name}`} onClick={() => setQuantity(l.key, l.quantity + 1)}>+</button>
                  </div>
                  <button onClick={() => remove(l.key)}>Remove</button>
                </div>
              ))}
              <h2>Subtotal {pkr(subtotal)}</h2>
              <p>Delivery within Pakistan only. Exactly ₨5,000 does not qualify for free shipping.</p>
              <Link className="btn full" to="/checkout" onClick={onClose}>Checkout — Cash on Delivery</Link>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const links = useLinks();
  const lines = useCart((s) => s.lines);
  const count = cartCount(lines);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    setBagOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  const nav = links
    .filter((l) => l.group_name === 'header')
    .sort((a, b) => a.sort_order - b.sort_order);
  const explore = links.filter((l) => l.element_key.startsWith('footer.explore')).sort((a, b) => a.sort_order - b.sort_order);
  const care = links.filter((l) => l.element_key.startsWith('footer.care')).sort((a, b) => a.sort_order - b.sort_order);

  const linkTarget = (l: WebsiteLink) => (l.destination_type === 'external' ? l.destination : l.destination || '/');

  return (
    <div className="storefront">
      <div className="topline">
        EXCLUSIVELY IN PAKISTAN <span>COMPLIMENTARY SHIPPING ON ELIGIBLE TOTALS ABOVE ₨5,000</span>
      </div>
      <header className="site-header">
        <button className="icon mobile-toggle" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={21} /></button>
        <Link to="/" className="brand"><span>VELEURA<small>SKINCARE · PAKISTAN</small></span></Link>
        <nav className="desktop-nav">
          {nav.map((l) => (
            <Link key={l.element_key} to={linkTarget(l)}>{l.label}</Link>
          ))}
        </nav>
        <div className="nav-actions">
          <button className="icon" aria-label="Search" onClick={() => setSearchOpen(!searchOpen)}><Search size={19} /></button>
          <Link className="icon" aria-label="Account" to="/account"><UserRound size={19} /></Link>
          <Link className="icon" aria-label="Wishlist" to="/wishlist"><Heart size={19} /></Link>
          <button className="icon" aria-label="Shopping bag" onClick={() => setBagOpen(true)}>
            <ShoppingBag size={19} />{count > 0 && <span className="count">{count}</span>}
          </button>
        </div>
      </header>
      {searchOpen && (
        <form className="search-bar" action="/shop">
          <input name="q" aria-label="Search products" placeholder="Search VELEURA" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button>Search</button>
        </form>
      )}
      {menuOpen && (
        <div className="scrim" onClick={() => setMenuOpen(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <button className="icon" aria-label="Close menu" onClick={() => setMenuOpen(false)}><X /></button>
            <nav>
              {nav.map((l) => (
                <Link key={l.element_key} to={linkTarget(l)}>{l.label}<ArrowUpRight size={20} /></Link>
              ))}
            </nav>
          </div>
        </div>
      )}
      {bagOpen && <CartDrawer onClose={() => setBagOpen(false)} />}
      {children}
      <footer>
        <div className="footer-top">
          <div>
            <Link className="brand" to="/">VELEURA</Link>
            <p>A considered approach to skincare.<br />Exclusively for Pakistan.</p>
          </div>
          <div>
            <h3>Explore</h3>
            {explore.map((l) => <Link key={l.element_key} to={linkTarget(l)}>{l.label}</Link>)}
          </div>
          <div>
            <h3>Customer Care</h3>
            {care.map((l) => <Link key={l.element_key} to={linkTarget(l)}>{l.label}</Link>)}
            <Link to="/account">My Account</Link>
          </div>
          <div>
            <h3>Stay connected</h3>
            <p>Official contact and social details<br />will be added here.</p>
            <Link to="/contact">Contact Us <ArrowUpRight size={15} /></Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} VELEURA.pk</span>
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
          <span>PAKISTAN / PKR</span>
        </div>
      </footer>
    </div>
  );
}
