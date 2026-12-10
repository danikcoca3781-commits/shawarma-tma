import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../api';
import { usePolling } from '../hooks/usePolling';
import {
  formatOrderDateTime,
  formatStatusLabel,
  isTerminalOrderStatus,
} from '../orderStatus';
import type { OrdersResponse } from '../types';

const ORDERS_POLL_MS = 5000;

export function OrdersPage() {
  const [intervalMs, setIntervalMs] = useState<number | null>(null);

  const fetchOrders = useCallback(async (signal: AbortSignal) => {
    const res = await apiFetch<OrdersResponse>('/api/orders', { signal });
    const hasActive = res.orders.some((order) => !isTerminalOrderStatus(order.status));
    setIntervalMs(hasActive ? ORDERS_POLL_MS : null);
    return res;
  }, []);

  const { data, loading, error, reload } = usePolling(fetchOrders, intervalMs);

  if (loading && !data) {
    return <p className="status-msg">Загрузка заказов...</p>;
  }

  if (error && !data) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn" onClick={reload}>
          Повторить
        </button>
      </div>
    );
  }

  const orders = data?.orders ?? [];

  if (orders.length === 0) {
    return (
      <section className="page empty-state">
        <h2>Мои заказы</h2>
        <p className="hint-text">У вас пока нет заказов.</p>
        <Link to="/" className="btn btn--primary">
          Перейти в меню
        </Link>
      </section>
    );
  }

  return (
    <section className="page orders-page">
      <h2 className="section-title">Мои заказы</h2>

      <ul className="orders-list">
        {orders.map((order) => (
          <li key={order.id}>
            <Link to={`/orders/${order.id}`} className="order-summary-card">
              <div className="order-summary-card__top">
                <strong>Заказ №{order.id}</strong>
                <span className={`order-status order-status--${order.status}`}>
                  {formatStatusLabel(order.status, order.deliveryType)}
                </span>
              </div>

              <div className="order-summary-card__meta">
                <span>{formatOrderDateTime(order.createdAt)}</span>
                <span>·</span>
                <span>{order.deliveryType === 'delivery' ? 'Доставка' : 'Самовывоз'}</span>
              </div>

              {order.items.length > 0 && (
                <p className="order-summary-card__items">
                  {order.items.map((item) => `${item.name} × ${item.qty}`).join(', ')}
                </p>
              )}

              <div className="order-summary-card__bottom">
                <span className="hint-text">Открыть детали</span>
                <strong>{order.total} ₽</strong>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
