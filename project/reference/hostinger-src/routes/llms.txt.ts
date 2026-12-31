import type { Route } from './+types/llms.txt';
import { loadCatalog } from '@/lib/catalog.server';
import { siteOrigin } from '@/lib/site-origin.server';
export async function loader({request}:Route.LoaderArgs){const origin=siteOrigin(request);const {products}=await loadCatalog(request);return new Response('# VELEURA.pk\n\n> Premium skincare exclusively in Pakistan. Unapproved prices and product details remain unpublished.\n\n## Collection\n'+products.map(p=>`- [${p.title}](${origin}/product/${p.live?.url_handle||p.slug})`).join('\n'),{headers:{'Content-Type':'text/plain; charset=utf-8'}});}
