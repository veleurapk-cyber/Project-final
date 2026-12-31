import type { Route } from './+types/account';
import { seo } from '@/lib/seo';
import { AccountPanel } from '@/components/account-panel';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Your Account — VELEURA',description:'Sign in or create your private VELEURA account to save your favourites and manage your personal account details.',noindex:true});}
export default function Account(){return <AccountPanel/>;}
