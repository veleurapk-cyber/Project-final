import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
	index('routes/home.tsx'),
 route('shop','routes/shop.tsx'),
 route('bundles','routes/shop.tsx',{id:'bundles'}),
 route('product/:handle','routes/product.tsx'),
 route('account','routes/account.tsx'),
 route('login','routes/account.tsx',{id:'login'}),
 route('wishlist','routes/saved.tsx'),
 route('recently-viewed','routes/saved.tsx',{id:'recently-viewed'}),
 route('cart','routes/cart.tsx'),
 route('checkout/success','routes/checkout-return.tsx'),
 route('checkout/cancelled','routes/checkout-return.tsx',{id:'checkout-cancelled'}),
 route(':page','routes/info.tsx'),
 route('llms.txt','routes/llms.txt.ts'),
	route('sitemap.xml', 'routes/sitemap.xml.ts'),
	route('robots.txt', 'routes/robots.txt.ts'),
	route('api/health', 'routes/api.health.ts'),
	route('api/*', 'routes/api.$.ts'),
] satisfies RouteConfig;
