import type { Route } from './+types/info';
import { pageTitles,socialImage } from '@/lib/catalog';
import { loadCatalog } from '@/lib/catalog.server';
import { seo } from '@/lib/seo';
import { InfoPage } from '@/components/info-page';
export async function loader({request,params}:Route.LoaderArgs){if(!pageTitles[params.page])throw new Response('Not found',{status:404});return {...await loadCatalog(request),slug:params.page,title:pageTitles[params.page]};}
export function meta({matches,location,loaderData}:Route.MetaArgs){return seo({matches,location},{title:`${loaderData?.title||'Not found'} — VELEURA`,description:`${loaderData?.title||'Information'} for VELEURA customers in Pakistan. Find approved brand information, customer support details and clear updates about the collection.`,image:socialImage});}
export default function Info({loaderData}:Route.ComponentProps){return <InfoPage {...loaderData}/>;}
