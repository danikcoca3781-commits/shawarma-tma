import { useCallback, useEffect, useState } from 'react';
import { Link, Route, Routes, useParams } from 'react-router';
import { apiFetch } from './api';
import { CartProvider, useCart } from './cart';

interface MeUser {
  id: number;
  firstName: string;
  username?: string;
  isAdmin: boolean;
}

interface MeResponse {
  user: MeUser;
}

function ItemRoute() {
  const { id } = useParams();
  return <section>Карточка блюда: {id}</section>;
}

function OrderRoute() {
  const { id } = useParams();
  return <section>Заказ: {id}</section>;
}

function AppContent() {
  const { totalQty } = useCart();
  const [user, setUser] = useState<MeUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<MeResponse>('/api/me');
      setUser(data.user);
    } catch (err: unknown) {
      setUser(null);
      setError(err instanceof Error ? err.message : 'Ошибка загрузки профиля');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  return (
    <main>
      <h1>Шаверма</h1>

      {loading && <p>Загрузка...</p>}

      {!loading && error && (
        <div>
          <p>{error}</p>
          <button type="button" onClick={() => void loadMe()}>
            Повторить
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <nav>
            <Link to="/">Меню</Link>
            {' | '}
            <Link to="/cart">Корзина ({totalQty})</Link>
            {' | '}
            <Link to="/orders">Заказы</Link>
            {user?.isAdmin && (
              <>
                {' | '}
                <Link to="/admin">Оператор</Link>
                {' | '}
                <Link to="/admin/menu">Меню оператора</Link>
              </>
            )}
          </nav>

          <Routes>
            <Route path="/" element={<section>Меню</section>} />
            <Route path="/item/:id" element={<ItemRoute />} />
            <Route path="/cart" element={<section>Корзина</section>} />
            <Route path="/orders" element={<section>Заказы</section>} />
            <Route path="/orders/:id" element={<OrderRoute />} />
            {user?.isAdmin && (
              <>
                <Route path="/admin" element={<section>Оператор</section>} />
                <Route path="/admin/menu" element={<section>Управление меню</section>} />
              </>
            )}
          </Routes>
        </>
      )}
    </main>
  );
}

export default function App() {
  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  );
}