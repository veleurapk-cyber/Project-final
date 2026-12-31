import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import { socialImage } from '@/lib/catalog';
import { loadCatalog } from '@/lib/catalog.server';
import { Hero } from '@/components/home/hero';
import { CatalogGrid } from '@/components/catalog-grid';
import { Concerns } from '@/components/home/concerns';
import { Community } from '@/components/home/community';
import { Story } from '@/components/home/story';
import { Newsletter } from '@/components/home/newsletter';
export const loader=({request}:Route.LoaderArgs)=>loadCatalog(request);
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'VELEURA.pk — Skincare, Considered',description:'Discover VELEURA’s premium skincare collection, seven essentials and three considered bundles. Explore your everyday skincare ritual, exclusively in Pakistan.',image:socialImage,jsonLd:[{'@context':'https://schema.org','@type':'WebSite',name:'VELEURA.pk'},{'@context':'https://schema.org','@type':'Organization',name:'VELEURA',areaServed:'Pakistan'}]});}
export default function Home({loaderData:{products,content}}:Route.ComponentProps){return <main><Hero content={content}/><CatalogGrid products={products.filter(p=>p.category!=='Bundle').slice(0,4)} title="The everyday essentials."/><CatalogGrid products={products.filter(p=>p.category==='Bundle')} title="Better, together."/><Concerns/><Community products={products} content={content}/><Story content={content}/><Community gallery products={products} content={content}/><Newsletter/></main>;}
