import { HeroSection } from './sections/Hero';
import CatalogGrid from './CatalogGrid';
import { Concerns } from './sections/Concerns';
import { Community } from './sections/Community';
import { Story } from './sections/Story';
import { Newsletter } from './sections/Newsletter';
import { Product, Bundle } from '@/lib/storefront';
import { BundleCard } from './BundleCard';

export default function Home({ products, bundles }: { products: Product[]; bundles: Bundle[] }) {
  return (
    <main>
      <HeroSection />
      <CatalogGrid products={products.slice(0, 4)} title="The everyday essentials." />
      <BundleSection bundles={bundles} />
      <Concerns />
      <Community />
      <Story />
      <Newsletter />
    </main>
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
