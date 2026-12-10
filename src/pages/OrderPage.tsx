import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, apiFetch } from '../api';
import { useBackButton } from '../components/useBackButton';
import { usePolling } from '../hooks/usePolling';
import {
  formatOrderDateTime,
  formatStatusLabel,
  isTerminalOrderStatus,
} from '../orderStatus';
import { hapticLight, showAlert, showConfirm } from '../telegram';
import type { OrderResponse } from '../types';

const ORDER_POLL_MS = 5000;

export interface OrderPageProps {
  orderId: string;
}

export function OrderPage({ orderId }: OrderPageProps) {
  useBackButton();

  const [intervalMs, setIntervalMs] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = useCallback(
    async (signal: AbortSignal) => {
      const res = await apiFetch<OrderResponse>(`/api/orders/${orderId}`, { signal });
      setIntervalMs(isTerminalOrderStatus(res.order.status) ? null : ORDER_POLL_MS);
      return res;
    },
    [orderId]
  );

  const { data, setData, loading, error, reload } = usePolling(fetchOrder, intervalMs);
  const order = data?.order ?? null;

  const handleCancel = useCallback(async () => {
    if (!order || order.status !== 'new' || cancelling) return;

    const confirmed = await showConfirm(`Отменить заказ №${order.id}?`);
    if (!confirmed) return;

    setCancelling(true);
    try {
      const res = await apiFetch<OrderResponse>(`/api/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      setData(res);
      setIntervalMs(null);
      hapticLight();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Не удалось отменить заказ';
      showAlert(message);
      if (err instanceof ApiError && err.status === 409) {
        reload();
      }
    } finally {
      setCancelling(false);
    }
  }, [order, cancelling, setData, reload]);

  if (loading && !order) {
    return <p className="status-msg">Загрузка заказа...</p>;
  }

  if (error && !order) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn" onClick={reload}>
          Повторить
        </button>
      </div>
    );
  }

  if (!order) return null;

  return (
    <section className="page order-page">
      <div className="order-header">
        <div>
          <h2 className="section-title">Заказ №{order.id}</h2>
          <span className="hint-text">{formatOrderDateTime(order.createdAt)}</span>
        </div>
        <span className={`order-status order-status--${order.status}`}>
          {formatStatusLabel(order.status, order.deliveryType)}
        </span>
      </div>

      <div className="order-card">
        <p>
          <strong>Получение:</strong>{' '}
          {order.deliveryType === 'delivery' ? 'Доставка' : 'Самовывоз'}
        </p>
        {order.deliveryType === 'delivery' && order.address && (
          <p>
            <strong>Адрес:</strong> {order.address}
          </p>
        )}
        <p>
          <strong>Телефон:</strong> {order.phone}
        </p>
        {order.comment && (
          <p>
            <strong>Комментарий:</strong> {order.comment}
          </p>
        )}
      </div>

      <h3 className="order-items-title">Состав заказа</h3>
      <ul className="cart-list">
        {order.items.map((item) => (
          <li key={item.id} className="cart-line">
            <span className="cart-line__name">
              {item.name} × {item.qty}
            </span>
            <strong>{item.price * item.qty} ₽</strong>
          </li>
        ))}
      </ul>

      <div className="cart-total">
        <span>Итого</span>
        <strong>{order.total} ₽</strong>
      </div>

      <div className="order-actions">
        {order.status === 'new' && (
          <button
            type="button"
            className="btn btn--danger"
            disabled={cancelling}
            onClick={() => void handleCancel()}
          >
            {cancelling ? 'Отмена...' : 'Отменить заказ'}
          </button>
        )}

        <Link to="/orders" className="btn btn--secondary">
          Все заказы
        </Link>
      </div>
    </section>
  );
}
