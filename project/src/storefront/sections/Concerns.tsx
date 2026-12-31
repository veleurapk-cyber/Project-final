import { Link } from 'react-router-dom';

export function Concerns() {
  return (
    <section className="section concerns">
      <span className="eyebrow">START WITH YOUR SKIN</span>
      <h2>What’s on your mind?</h2>
      <div>
        {['Hydration', 'Oiliness', 'Uneven tone', 'Texture'].map((t, i) => (
          <Link key={t} to={`/skincare-routine?concern=${encodeURIComponent(t)}`}>
            <span>0{i + 1}</span>{t}<span>↗</span>
          </Link>
        ))}
      </div>
      <p className="muted">Concern matching becomes available when approved product information is published.</p>
    </section>
  );
}
