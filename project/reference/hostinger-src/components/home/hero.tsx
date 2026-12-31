import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import type { Content } from '@/lib/catalog';
export function Hero({
  content
}: {
  content: Content[];
}) {
  const banner = content.find(c => c.key === 'promotional-banner')?.image;
  return <>{banner && <img className="promo-banner" src={banner} srcSet="https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/c3308e47-0119-45f3-82d8-200aeb8cc88d.png?width=375 375w, https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/c3308e47-0119-45f3-82d8-200aeb8cc88d.png?width=768 768w, https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/c3308e47-0119-45f3-82d8-200aeb8cc88d.png?width=1024 1024w, https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/c3308e47-0119-45f3-82d8-200aeb8cc88d.png?width=1440 1440w, https://images.hostinger.com/e88704a5-f171-4b22-a7a1-11031686ad41/c3308e47-0119-45f3-82d8-200aeb8cc88d.png 1472w" sizes="100vw" alt="VELEURA promotional banner" width={1600} height={550} fetchPriority="high" />}<section className="hero"><div className="hero-top"><span className="eyebrow"></span><span className="edition">THE ESSENTIAL COLLECTION — 01</span></div><h1>A little ritual.<br />A lot of <span>you.</span></h1><div className="hero-bottom"><p>Meet VELEURA. A premium skincare collection<br />for your everyday ritual.<br />Made for your shelf. Exclusively in Pakistan.</p><div className="button-row"><Link className="btn" to="/shop">Shop Now <ArrowUpRight size={19} /></Link><Link className="btn outline" to="/bundles">Discover Bundles <ArrowUpRight size={19} /></Link></div></div><div className="hero-word" aria-hidden="true">VELEURA</div></section></>;
}