import { pocketbasePublic } from '@/lib/pocketbase-public.server';
import { getProducts } from '@/api/ecommerce-api';
import type { ProductListItem } from '@/api/ecommerce-api';
import type { CatalogItem, Content } from '@/lib/catalog';
export async function loadCatalog(request: Request) {
 const pb=pocketbasePublic(request);
 const [previews,content,store]=await Promise.all([pb.listRecords<CatalogItem>('catalog_previews',{perPage:100,sort:'created'}),pb.listRecords<Content>('site_content',{perPage:100}),getProducts({exclude_types:'subscription',limit:100}).catch(()=>({products:[] as ProductListItem[]}))]);
 const products=previews.items.map(item=>({...item, live:store.products.find((p:ProductListItem)=>p.title===item.title)}));
 return {products,content:content.items};
}
