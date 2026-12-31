import { useRouteLoaderData } from 'react-router';
import type { Route } from './+types/cart';
import { seo } from '@/lib/seo';
import { CartPanel } from '@/components/cart-panel';
import type { Content } from '@/lib/catalog';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Shopping Bag — VELEURA',description:'Manage your VELEURA shopping bag and quantities.',noindex:true});}
export default function Cart(){const data=useRouteLoaderData('root') as {content:Content[]};return <main className="section"><CartPanel content={data.content}/></main>;}
