import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useParams } from 'react-router';
import { apiFetch } from './api';
import { CartProvider, useCart } from './cart';
import { AdminMenuPage } from './pages/AdminMenuPage';
import { AdminOrdersPage } from './pages/AdminOrdersPage';
import { CartPage } from './pages/CartPage';
import { ItemPage } from './pages/ItemPage';
import { MenuPage } from './pages/MenuPage';
import { OrderPage } from './pages/OrderPage';
import { OrdersPage } from './pages/OrdersPage';

function OrderRoute() {
  const { id } = useParams();
  return <OrderPage key={id} orderId={id ?? ''} />;
}

interface MeUser {
  id: number;
  firstName: string;
  username?: string;
  isAdmin: boolean;
}

interface MeResponse {
  user: MeUser;
}

function AppContent() {
  const { totalQty } = useCart();
  const [user, setUser] = useState<MeUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reloadMe = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let alive = true;

    apiFetch<MeResponse>('/api/me')
      .then((data) => {
        if (!alive) return;
        setUser(data.user);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setUser(null);
        setError(err instanceof Error ? err.message : 'Ошибка загрузки профиля');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey]);

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Шаверма</h1>
        {!loading && !error && (
          <nav className="app-nav">
            <Link to="/">Меню</Link>
            <Link to="/cart">Корзина ({totalQty})</Link>
            <Link to="/orders">Заказы</Link>
            {user?.isAdmin && (
              <>
                <Link to="/admin">Оператор</Link>
                <Link to="/admin/menu">Меню оператора</Link>
              </>
            )}
          </nav>
        )}
      </header>

      {loading && <p className="status-msg">Загрузка...</p>}

      {!loading && error && (
        <div className="error-box">
          <p>{error}</p>
          <button type="button" className="btn" onClick={reloadMe}>
            Повторить
          </button>
        </div>
      )}

      {!loading && !error && (
        <Routes>
          <Route path="/" element={<MenuPage />} />
          <Route path="/item/:id" element={<ItemPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrderRoute />} />
          {user?.isAdmin && (
            <>
              <Route path="/admin" element={<AdminOrdersPage />} />
              <Route path="/admin/menu" element={<AdminMenuPage />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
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
