import { Link } from 'react-router';
import { Heart, ArrowUpRight, Eye } from 'lucide-react';
import { useState } from 'react';
import type { CatalogItem } from '@/lib/catalog';
import { ProductArt } from '@/components/product-art';
import { useAuth } from '@/hooks/use-auth';
import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import { useCart,cartLineFromVariant } from '@/hooks/use-ecommerce-cart';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from '@/components/ui/dialog';
export function ProductCard({item}:{item:CatalogItem}){
 const {user}=useAuth();const cart=useCart();const [message,setMessage]=useState('');const [quick,setQuick]=useState(false);const [saved,setSaved]=useState(false);
 const url=item.live?`/product/${item.live.url_handle}`:`/product/${item.slug}`;
 async function wishlist(){if(!user){setMessage('Sign in to save your wishlist.');return;}try{const old=await pb.collection('saved_products').getList(1,1,{filter:pb.filter('slug = {:slug} && kind = "wishlist"',{slug:item.slug})});if(old.items[0]){await pb.collection('saved_products').delete(old.items[0].id);setSaved(false);setMessage('Removed from wishlist.');}else{await pb.collection('saved_products').create({owner:user.id,slug:item.slug,kind:'wishlist'});setSaved(true);setMessage('Saved to wishlist.');}}catch{setMessage('Unable to save. Please try again.');}}
 const ready=Boolean(item.live?.purchasable&&item.live.price_in_cents>0&&item.live.variants[0]&&(!item.live.variants[0].manage_inventory||(item.live.variants[0].inventory_quantity||0)>0));
 return <article className="product-card"><div className="art-wrap"><Link to={url}><ProductArt item={item}/></Link><button className="icon wish" aria-label={`Wishlist ${item.title}`} onClick={wishlist}><Heart size={18} fill={saved?'currentColor':'none'}/></button><button className="quick" onClick={()=>setQuick(true)}><Eye size={15}/> Quick View</button></div><div className="product-meta"><div><small>{item.category}</small><Link to={url}><h3>{item.title}</h3></Link><p>{ready?item.live?.price_formatted:'Price awaiting approval'}</p></div><Link className="round-link" aria-label={`View ${item.title}`} to={url}><ArrowUpRight size={19}/></Link></div><p className="feedback" role="status">{message}{message.startsWith('Sign in')&&<Link to="/account"> Sign in</Link>}</p><Dialog open={quick} onOpenChange={setQuick}><DialogContent className="quick-dialog"><DialogTitle>{item.title}</DialogTitle><DialogDescription>{item.description||'Approved product details will be published here.'}</DialogDescription><ProductArt item={item}/><p>{ready?item.live?.price_formatted:'Price awaiting approval'}</p><Link className="btn" to={url} onClick={()=>setQuick(false)}>View product</Link><button disabled={!ready} onClick={()=>{if(item.live){cart.addLine(cartLineFromVariant({product:item.live,variant:item.live.variants[0]}));setMessage('Added to bag.');setQuick(false);}}}>{ready?'Add to Cart':'Purchasing unavailable'}</button></DialogContent></Dialog></article>;
}
