import type { ProductListItem } from '@/api/ecommerce-api';
export type CatalogItem={id:string;title:string;slug:string;category:string;components:string[];image:string;gallery:string[];description:string;ingredients:string;how_to_use:string;precautions:string;approved_concerns:string[];live?:ProductListItem};
export type Content={id:string;key:string;title:string;body:string;image:string;value:Record<string,unknown>};
export const socialImage='https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/2740fb6e-f095-4015-83c9-ac571ff256c5.png';
export const pageTitles:Record<string,string>={'about-us':'About Us','contact':'Contact Us','faqs':'FAQs','shipping-and-returns':'Shipping and Returns','privacy-policy':'Privacy Policy','terms-and-conditions':'Terms and Conditions','order-tracking':'Order Tracking','skincare-routine':'Skincare Routine'};
export const navLinks=[['Home','/'],['Shop All','/shop'],['Bundles','/bundles'],['Skincare Routine','/skincare-routine'],['About Us','/about-us'],['Contact','/contact']];
