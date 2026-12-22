import { useEffect, useState } from 'react';
import { api, money } from './api.js';

const loadSession = () => {
  try { return JSON.parse(localStorage.getItem('session')); } catch { return null; }
};

export default function App() {
  const [page, setPage] = useState('shop');
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [orders, setOrders] = useState([]);
  const [session, setSession] = useState(loadSession);
  const [message, setMessage] = useState('');

  const signIn = (s) => {
    setSession(s);
    try {
      s ? localStorage.setItem('session', JSON.stringify(s)) : localStorage.removeItem('session');
    } catch { /* storage unavailable: stay signed in for this tab only */ }
  };
  const fail = (err) => {
    if (err.status === 401) { signIn(null); setPage('login'); }
    setMessage(err.message);
  };
  const loadProducts = () => api('/products').then(setProducts).catch(fail);

  useEffect(() => { loadProducts(); }, []);
  useEffect(() => {
    if (page === 'orders' && session) api('/orders', session).then(setOrders).catch(fail);
  }, [page, session]);

  const lines = products.filter((p) => cart[p.id]).map((p) => ({ ...p, quantity: cart[p.id] }));
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((n, l) => n + l.quantity * l.priceCents, 0);
  const go = (p) => { setMessage(''); setPage(p); };
  const change = (id, by) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(100, (c[id] || 0) + by)) }));

  async function checkout() {
    if (!session) return go('login');
    try {
      const order = await api('/orders', {
        token: session.token,
        body: { items: lines.map((l) => ({ productId: l.id, quantity: l.quantity })) },
      });
      setCart({});
      setMessage(`Order #${order.id} placed`);
      setPage('orders');
      loadProducts();
    } catch (err) { fail(err); }
  }

  async function authenticate(event) {
    event.preventDefault();
    const form = new FormData(event.target);
    const action = event.nativeEvent.submitter.value;
    try {
      signIn(await api(`/users/${action}`, {
        body: { email: form.get('email'), password: form.get('password') },
      }));
      go('shop');
    } catch (err) { setMessage(err.message); }
  }

  return (
    <>
      <header>
        <h1>ShopEase</h1>
        <nav>
          <button onClick={() => go('shop')}>Shop</button>
          <button onClick={() => go('cart')}>Cart ({count})</button>
          {session ? (
            <>
              <button onClick={() => go('orders')}>Orders</button>
              <button onClick={() => { signIn(null); setOrders([]); go('shop'); }}>Log out</button>
            </>
          ) : <button onClick={() => go('login')}>Log in</button>}
        </nav>
      </header>
      <main>
        {message && <p className="message" role="status">{message}</p>}

        {page === 'shop' && (
          <div className="grid">
            {products.map((p) => (
              <article key={p.id}>
                <h2>{p.name}</h2>
                <p>{p.description}</p>
                <strong>{money(p.priceCents)}</strong>
                <button disabled={p.stock === 0} onClick={() => change(p.id, 1)}>
                  {p.stock === 0 ? 'Sold out' : 'Add to cart'}
                </button>
              </article>
            ))}
          </div>
        )}

        {page === 'cart' && (lines.length === 0 ? <p>Your cart is empty.</p> : (
          <>
            {lines.map((l) => (
              <div className="row" key={l.id}>
                <span>{l.name}</span>
                <span>
                  <button onClick={() => change(l.id, -1)}>−</button> {l.quantity}{' '}
                  <button onClick={() => change(l.id, 1)}>+</button>
                </span>
                <span>{money(l.priceCents * l.quantity)}</span>
              </div>
            ))}
            <div className="row"><strong>Total</strong><strong>{money(total)}</strong></div>
            <button onClick={checkout}>Place order</button>
          </>
        ))}

        {page === 'login' && (
          <form onSubmit={authenticate}>
            <label>Email <input name="email" type="email" required autoComplete="email" /></label>
            <label>Password <input name="password" type="password" minLength="8" required /></label>
            <button name="action" value="login">Log in</button>
            <button name="action" value="register">Create account</button>
          </form>
        )}

        {page === 'orders' && (orders.length === 0 ? <p>No orders yet.</p> : orders.map((o) => (
          <article key={o.id}>
            <h2>Order #{o.id} — {money(o.totalCents)}</h2>
            <p>{new Date(o.createdAt).toLocaleString()}</p>
            <ul>{o.items.map((i) => <li key={i.productId}>{i.quantity} × {i.name}</li>)}</ul>
          </article>
        )))}
      </main>
    </>
  );
}
