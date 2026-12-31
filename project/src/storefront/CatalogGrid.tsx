import { useMemo, useState } from 'react';
import { Product, pkr, inStock } from '@/lib/storefront';
import { ProductCard } from './ProductCard';

export default function CatalogGrid({ products, title = 'Shop All', filters = false, searchQuery = '' }: {
  products: Product[]; title?: string; filters?: boolean; searchQuery?: string;
}) {
  const [q, setQ] = useState(searchQuery);
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('default');
  const [stock, setStock] = useState(false);
  const [max, setMax] = useState('');

  const items = useMemo(() => products
    .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
    .filter((p) => category === 'all' || p.category?.name === category)
    .filter((p) => !stock || inStock(p))
    .filter((p) => max === '' || Number(p.price_pkr) <= Number(max))
    .sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'low' ? Number(a.price_pkr) - Number(b.price_pkr)
      : sort === 'high' ? Number(b.price_pkr) - Number(a.price_pkr)
      : 0
    ), [products, q, category, sort, stock, max]);

  const categories = Array.from(new Set(products.map((p) => p.category?.name).filter(Boolean))) as string[];

  return (
    <section className="section">
      <div className="section-heading">
        <div><span className="eyebrow">THE VELEURA COLLECTION</span><h2>{title}</h2></div>
        <span className="muted">{products.length} essentials. Your own ritual.</span>
      </div>
      {filters && (
        <div className="filters">
          <label>Search<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products & bundles" /></label>
          <label>Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="default">Featured</option>
              <option value="name">Name A–Z</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
          </label>
          <label>Maximum price (PKR)<input type="number" min="0" value={max} onChange={(e) => setMax(e.target.value)} placeholder="No limit" /></label>
          <label className="check"><input type="checkbox" checked={stock} onChange={(e) => setStock(e.target.checked)} />Available only</label>
        </div>
      )}
      <div className="product-grid">{items.map((p) => <ProductCard key={p.id} item={p} />)}</div>
      {!items.length && <p className="empty">No products match your filters.</p>}
    </section>
  );
}
