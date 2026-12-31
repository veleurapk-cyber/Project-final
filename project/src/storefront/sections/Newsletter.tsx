import { useState } from 'react';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  return (
    <section className="section newsletter">
      <div>
        <span className="eyebrow">THE INNER CIRCLE</span>
        <h2>A thoughtful addition<br />to your inbox.</h2>
        <p>Be first to hear about VELEURA news and collection updates.</p>
      </div>
      <form
        className="submission"
        onSubmit={(e) => {
          e.preventDefault();
          setDone(true);
        }}
      >
        <label>Email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <button disabled={done}>{done ? 'Subscribed' : 'Subscribe'}</button>
        {done && <p role="status">Thank you. You are on the list.</p>}
      </form>
    </section>
  );
}
