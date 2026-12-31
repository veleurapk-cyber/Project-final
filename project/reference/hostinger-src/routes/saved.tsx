import { useLocation } from 'react-router';
import type { Route } from './+types/saved';
import { loadCatalog } from '@/lib/catalog.server';
import { seo } from '@/lib/seo';
import { SavedList } from '@/components/saved-list';
export const loader=({request}:Route.LoaderArgs)=>loadCatalog(request);
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Your Saved Products — VELEURA',description:'Your private VELEURA wishlist and recently viewed collection.',noindex:true});}
export default function Saved({loaderData}:Route.ComponentProps){const location=useLocation();return <SavedList products={loaderData.products} kind={location.pathname==='/wishlist'?'wishlist':'recent'}/>;}
