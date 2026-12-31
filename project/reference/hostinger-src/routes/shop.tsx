import type { Route } from './+types/shop';
import { useLocation } from 'react-router';
import { loadCatalog } from '@/lib/catalog.server';
import { seo } from '@/lib/seo';
import { socialImage } from '@/lib/catalog';
import { CatalogGrid } from '@/components/catalog-grid';
export const loader=({request}:Route.LoaderArgs)=>loadCatalog(request);
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:location.pathname==='/bundles'?'The Bundles — VELEURA':'Shop All — VELEURA',description:'Explore the VELEURA skincare collection and approved bundles. Compare serums and toners, save your favourites, and discover your ritual in Pakistan.',image:socialImage,jsonLd:{'@context':'https://schema.org','@type':'CollectionPage',name:'VELEURA collection'}});}
export default function Shop({loaderData}:Route.ComponentProps){const location=useLocation();return <main><CatalogGrid key={location.search} products={location.pathname==='/bundles'?loaderData.products.filter(p=>p.category==='Bundle'):loaderData.products} title={location.pathname==='/bundles'?'The Bundles.':'The Collection.'} filters/></main>;}
