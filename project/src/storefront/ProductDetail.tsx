import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Product, productImage, pkr, inStock } from '@/lib/storefront';
import { ProductArt } from './ProductCard';
import CatalogGrid from './CatalogGrid';
import { useCart } from '@/store/cart';

export default function ProductDetail({ product, products }: { product: Product; products: Product[] }) {
  const [quantity, setQuantity] = useState(1);
  const [image, setImage] = useState('');
  const [message, setMessage] = useState('');
  const add = useCart((s) => s.add);
  const available = inStock(product);

  useEffect(() => {
    setQuantity(1);
    setMessage('');
    setImage('');
  }, [product.id]);

  const gallery = (product.product_images ?? [])
    .slice()
    .sort((a, b) => Number(b.is_main) - Number(a.is_main) || a.sort_order - b.sort_order);
  const mainImage = image || productImage(gallery[0]?.storage_path);

  return (
    <>
      <section className="product-detail section">
        <div>
          <Link className="eyebrow" to="/shop">COLLECTION / {(product.category?.name ?? 'VELEURA').toUpperCase()}</Link>
          <div className="detail-art">
            {mainImage ? <img src={mainImage} alt={product.name} width={650} height={750} /> : <ProductArt item={product} />}
          </div>
          {gallery.length > 1 && (
            <div className="thumbnails">
              {gallery.map((g) => (
                <button key={g.id} onClick={() => setImage(productImage(g.storage_path))} aria-label="View gallery image">
                  <img src={productImage(g.storage_path)} alt={g.alt_text ?? product.name} width={80} height={80} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-copy">
          <span className="eyebrow">VELEURA ESSENTIALS</span>
          <h1>{product.name}</h1>
          <p>{pkr(product.price_pkr)}{product.compare_at_price_pkr ? <> <s className="muted">{pkr(product.compare_at_price_pkr)}</s></> : null}</p>
          <p>{product.description || 'Approved description will be added here.'}</p>
          <p className="muted">{available ? 'Available' : 'Currently unavailable'}</p>
          <div className="quantity">
            <button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity">−</button>
            <label>Quantity
              <input
                type="number"
                min={1}
                max={product.track_inventory && !product.allow_backorder ? Math.max(1, product.stock_qty) : 99}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
              />
            </label>
            <button aria-label="Increase quantity" onClick={() => setQuantity(quantity + 1)}>+</button>
          </div>
          <button
            className="full"
            disabled={!available}
            onClick={() => {
              add({ source_type: 'product', id: product.id, name: product.name, slug: product.slug, price: Number(product.price_pkr), image: productImage(gallery[0]?.storage_path) }, quantity);
              setMessage('Added to your shopping bag.');
            }}
          >
            {available ? 'Add to Cart' : 'Currently unavailable'}
          </button>
          <p role="status">{message}</p>
          <div className="product-info">
            <details><summary>Ingredients</summary><p>{product.ingredients || 'Approved information will be added here.'}</p></details>
            <details><summary>How to Use</summary><p>{product.how_to_use || 'Approved information will be added here.'}</p></details>
            <details><summary>Precautions</summary><p>{product.precautions || 'Approved information will be added here.'}</p></details>
          </div>
          <p className="muted">Pakistan only. Free shipping on eligible product totals strictly above ₨5,000.</p>
        </div>
      </section>
      <CatalogGrid products={products.filter((p) => p.id !== product.id).slice(0, 4)} title="Explore the collection." />
    </>
  );
}
