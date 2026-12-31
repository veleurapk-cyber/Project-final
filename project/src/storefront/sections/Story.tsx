import { Link } from 'react-router-dom';

export function Story() {
  return (
    <>
      <section className="story section">
        <span className="eyebrow">OUR WORLD</span>
        <div>
          <h2>{'Less noise.\nMore intention.'}</h2>
          <p>VELEURA is a premium skincare brand operating exclusively in Pakistan. Our story is just beginning.</p>
          <Link className="btn outline" to="/about-us">Discover VELEURA ↗</Link>
        </div>
      </section>
      <section className="philosophy section">
        <span className="eyebrow">PRODUCT PHILOSOPHY</span>
        <h2>Clarity comes first.</h2>
        <p>Explore our collection with transparency. Ingredients, directions and precautions are published on every product page.</p>
      </section>
      <section className="routine-cta section">
        <span className="eyebrow">YOUR SKIN. YOUR RITUAL.</span>
        <h2>Find your starting point.</h2>
        <p>A preference-led discovery experience. Not medical advice.</p>
        <Link className="btn" to="/skincare-routine">Explore Your Routine ↗</Link>
      </section>
    </>
  );
}
