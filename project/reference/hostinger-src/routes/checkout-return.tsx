import { useEffect } from 'react';
import { Link,useLocation } from 'react-router';
import { useCart } from '@/hooks/use-ecommerce-cart';
import { seo } from '@/lib/seo';
import type { Route } from './+types/checkout-return';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Checkout Return — VELEURA',description:'Return from VELEURA secure checkout.',noindex:true});}
export default function CheckoutReturn(){const {pathname}=useLocation();const success=pathname.endsWith('success');const {isLoading,clear}=useCart();useEffect(()=>{if(success&&!isLoading)clear();},[success,isLoading,clear]);return <main className="section info"><h1>{success?'Thank you for visiting checkout.':'Checkout cancelled.'}</h1><p>{success?'Please refer to the store’s confirmation email for your order and payment status. This page does not verify payment.':'No payment was taken in this cancelled checkout attempt. Your bag has been kept.'}</p><Link className="btn" to={success?'/shop':'/cart'}>{success?'Continue Exploring':'Return to Bag'}</Link></main>;}
