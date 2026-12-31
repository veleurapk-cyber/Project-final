import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Bundle, productImage, pkr } from '@/lib/storefront';
import { useCart } from '@/store/cart';

export function BundleCard({ bundle }: { bundle: Bundle }) {
  const add = useCart((s) => s.add);
  const image = productImage(bundle.image_storage_path);
  const members = bundle.bundle_items?.map((bi) => bi.product) ?? [];
  return (
    <article className="product-card">
      <div className="art-wrap">
        <Link to={`/bundles/${bundle.slug}`} aria-label={bundle.name}>
          {image ? (
            <img className="product-photo" src={image} alt={bundle.name} width={600} height={700} loading="lazy" />
          ) : (
            <div className="product-art bundle-art" aria-label={`${bundle.name} — illustrative image placeholder`}>
              {members.slice(0, 2).map((m, i) => (
                <div key={m.id} className={`bottle${i === 1 ? ' second' : ''}`}>
                  <div className="cap" />
                  <div className="bottle-label"><span>IMAGE</span><small>PLACEHOLDER</small><i>BUNDLE</i></div>
                </div>
              ))}
              <span className="art-note">ILLUSTRATIVE PLACEHOLDER</span>
            </div>
          )}
        </Link>
      </div>
      <div className="product-meta">
        <div>
          <small>BUNDLE</small>
          <Link to={`/bundles/${bundle.slug}`}><h3>{bundle.name}</h3></Link>
          <p>{pkr(bundle.bundle_price_pkr)}</p>
        </div>
        <Link className="round-link" aria-label={`View ${bundle.name}`} to={`/bundles/${bundle.slug}`}><ArrowUpRight size={19} /></Link>
      </div>
    </article>
  );
}
