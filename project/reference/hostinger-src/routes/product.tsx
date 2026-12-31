import type { Route } from './+types/product';
import { loadCatalog } from '@/lib/catalog.server';
import { seo } from '@/lib/seo';
import { socialImage } from '@/lib/catalog';
import { ProductDetail } from '@/components/product-detail';
import { CatalogGrid } from '@/components/catalog-grid';
export async function loader({request,params}:Route.LoaderArgs){const data=await loadCatalog(request);const item=data.products.find(p=>p.slug===params.handle||p.live?.url_handle===params.handle);if(!item)throw new Response('Product not found',{status:404});return {...data,item};}
export function meta({matches,location,loaderData}:Route.MetaArgs){const item=loaderData?.item;return seo({matches,location},{title:item?.live?.seo.title||`${item?.title||'Product not found'} — VELEURA`,description:item?.live?.seo.description||'Explore this VELEURA skincare essential. Approved product information and pricing will be published here before purchasing is enabled in Pakistan.',image:item?.live?.seo.image||item?.image||socialImage,noindex:item?.live?.seo.noindex,jsonLd:item?{'@context':'https://schema.org','@type':'Product',name:item.title}:undefined});}
export default function Product({loaderData:{item,products}}:Route.ComponentProps){return <main><ProductDetail key={item.id} item={item}/><CatalogGrid products={products.filter(p=>p.id!==item.id&&p.category!=='Bundle').slice(0,4)} title="Explore the collection."/></main>;}
