import { supabase } from './supabase';

export interface Category { id: string; name: string; slug: string }
export interface ProductImage { id: string; storage_path: string; alt_text: string | null; sort_order: number; is_main: boolean }
export interface Product {
  id: string; name: string; slug: string; description: string | null;
  ingredients: string | null; how_to_use: string | null; precautions: string | null;
  price_pkr: number; compare_at_price_pkr: number | null;
  stock_qty: number; track_inventory: boolean; allow_backorder: boolean;
  status: string; is_featured: boolean; category_id: string | null;
  category?: Category | null; product_images?: ProductImage[];
}
export interface BundleItemRow { quantity: number; product: Product }
export interface Bundle {
  id: string; name: string; slug: string; description: string | null;
  bundle_price_pkr: number; compare_at_price_pkr: number | null;
  image_storage_path: string | null; status: string; is_featured: boolean;
  bundle_items?: BundleItemRow[];
}
export interface StoreSettings {
  shipping_fee_pkr: number | null; free_shipping_threshold_pkr: number;
  support_email: string | null; support_phone: string | null; owner_notify_email: string | null;
}
export interface WebsiteLink {
  id: string; element_key: string; label: string; group_name: string;
  destination_type: 'internal' | 'external'; destination: string; is_enabled: boolean; sort_order: number;
}
export interface ContentPage {
  page_key: string; slug: string; title: string; content_html: string; status: string;
}
export interface PolicyVersion {
  id: string; policy_type: string; version_number: number; title: string; content_html: string; published_at: string | null;
}
export interface MyOrder {
  id: string; order_number: string; status: string; total_pkr: number;
  subtotal_pkr: number; shipping_fee_pkr: number; created_at: string;
  order_items: { id: string; product_name: string; quantity: number; line_total_pkr: number }[];
}

export const pkr = (n: number) => `\u20A8 ${Number(n).toLocaleString('en-PK')}`;

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*, product_images(*), category:categories(id,name,slug)')
    .eq('status', 'active')
    .order('is_featured', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return (data ?? []) as Product[];
}

export async function fetchBundles(): Promise<Bundle[]> {
  const { data, error } = await supabase
    .from('bundles')
    .select('*, bundle_items(quantity, product:products(*, product_images(*)))')
    .eq('status', 'active')
    .order('sort_order');
  if (error) throw new Error(error.message);
  return (data ?? []) as Bundle[];
}

export async function fetchSettings(): Promise<StoreSettings | null> {
  const { data } = await supabase
    .from('store_settings')
    .select('shipping_fee_pkr,free_shipping_threshold_pkr,support_email,support_phone,owner_notify_email')
    .eq('id', 1)
    .maybeSingle();
  return (data as StoreSettings) ?? null;
}

export async function fetchLinks(): Promise<WebsiteLink[]> {
  const { data } = await supabase
    .from('website_links')
    .select('*')
    .eq('is_enabled', true)
    .order('group_name').order('sort_order');
  return (data ?? []) as WebsiteLink[];
}

export async function fetchPages(): Promise<ContentPage[]> {
  const { data } = await supabase
    .from('content_pages')
    .select('page_key,slug,title,content_html,status')
    .eq('status', 'published');
  return (data ?? []) as ContentPage[];
}

export async function fetchPolicy(type: 'terms_of_service' | 'privacy_policy'): Promise<PolicyVersion | null> {
  const { data } = await supabase
    .from('policy_versions')
    .select('id,policy_type,version_number,title,content_html,published_at')
    .eq('policy_type', type)
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as PolicyVersion) ?? null;
}

export async function fetchMyOrders(): Promise<MyOrder[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(id,product_name,quantity,line_total_pkr)')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MyOrder[];
}

export const productImage = (path: string | null | undefined) =>
  path ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/product-images/${path}` : '';

export const inStock = (p: Product) => !p.track_inventory || p.allow_backorder || p.stock_qty > 0;
