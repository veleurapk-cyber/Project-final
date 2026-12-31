import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Heart, Eye } from 'lucide-react';
import { Product, productImage, pkr, inStock } from '@/lib/storefront';
import { useCart } from '@/store/cart';

export function ProductArt({ item, className = '' }: { item: Product; className?: string }) {
  const image = productImage(item.product_images?.find((i) => i.is_main)?.storage_path ?? item.product_images?.[0]?.storage_path);
  if (image) return <img className="product-photo" src={image} alt={item.name} width={600} height={700} loading="lazy" />;
  return (
    <div className={`product-art ${className}`} aria-label={`${item.name} — illustrative image placeholder`}>
      <div className="bottle">
        <div className="cap" />
        <div className="bottle-label"><span>IMAGE</span><small>PLACEHOLDER</small><i>{(item.category?.name ?? 'PRODUCT').toUpperCase()}</i></div>
      </div>
      <span className="art-note">ILLUSTRATIVE PLACEHOLDER</span>
    </div>
  );
}

export function ProductCard({ item }: { item: Product }) {
  const add = useCart((s) => s.add);
  const [message, setMessage] = useState('');
  const url = `/product/${item.slug}`;
  const available = inStock(item);
  return (
    <article className="product-card">
      <div className="art-wrap">
        <Link to={url} aria-label={item.name}><ProductArt item={item} /></Link>
        <button
          className="quick"
          onClick={() => {
            if (!available) { setMessage('Currently unavailable.'); return; }
            add({ source_type: 'product', id: item.id, name: item.name, slug: item.slug, price: Number(item.price_pkr), image: productImage(item.product_images?.find((i) => i.is_main)?.storage_path) });
            setMessage('Added to your shopping bag.');
          }}
        >
          <Eye size={15} /> Quick Add
        </button>
      </div>
      <div className="product-meta">
        <div>
          <small>{item.category?.name ?? 'VELEURA'}</small>
          <Link to={url}><h3>{item.name}</h3></Link>
          <p>{available ? pkr(item.price_pkr) : 'Currently unavailable'}</p>
        </div>
        <Link className="round-link" aria-label={`View ${item.name}`} to={url}><ArrowUpRight size={19} /></Link>
      </div>
      <p className="feedback" role="status">{message}</p>
    </article>
  );
}

export { Heart };
