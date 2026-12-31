import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function HeroSection() {
  return (
    <section className="hero">
      <div className="hero-top">
        <span className="eyebrow"></span>
        <span className="edition">THE ESSENTIAL COLLECTION — 01</span>
      </div>
      <h1>A little ritual.<br />A lot of <span>you.</span></h1>
      <div className="hero-bottom">
        <p>Meet VELEURA. A premium skincare collection<br />for your everyday ritual.<br />Made for your shelf. Exclusively in Pakistan.</p>
        <div className="button-row">
          <Link className="btn" to="/shop">Shop Now <ArrowUpRight size={19} /></Link>
          <Link className="btn outline" to="/bundles">Discover Bundles <ArrowUpRight size={19} /></Link>
        </div>
      </div>
      <div className="hero-word" aria-hidden="true">VELEURA</div>
    </section>
  );
}
