import { Link } from 'react-router';
import { useAuth } from '@/hooks/use-auth';
import { usePocketbaseRecords } from '@/hooks/use-pocketbase-records';
import { ProductCard } from '@/components/product-card';
import type { CatalogItem } from '@/lib/catalog';
export function SavedList({products,kind}:{products:CatalogItem[];kind:string}){const {isAuthed,isLoading}=useAuth();const saved=usePocketbaseRecords('saved_products',{enabled:isAuthed,filter:`kind = '${kind}'`,sort:'-updated'});const items=saved.records.map(r=>products.find(p=>p.slug===r.slug)).filter((p):p is CatalogItem=>!!p);return <main className="section"><h1>{kind==='wishlist'?'Your Wishlist':'Recently Viewed'}</h1>{isLoading||saved.isLoading?<p>Loading…</p>:!isAuthed?<><p>Sign in to save your favourites and recently viewed products across devices.</p><Link className="btn" to="/account">Sign In</Link></>:saved.error?<p>Unable to load your saved products. Please try again.</p>:items.length?<div className="product-grid">{items.map(p=><ProductCard key={p.id} item={p}/>)}</div>:<><p>No saved products yet.</p><Link className="btn" to="/shop">Explore the Collection</Link></>}</main>;}
