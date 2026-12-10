import { useCallback, useState } from 'react';
import { ApiError, apiFetch } from '../api';
import { usePolling } from '../hooks/usePolling';
import {
  formatOrderDateTime,
  formatStatusLabel,
  getNextStatusStep,
  isTerminalOrderStatus,
} from '../orderStatus';
import { hapticLight, hapticSuccess, showAlert, showConfirm } from '../telegram';
import type { Order, OrderResponse, OrderStatus, OrdersResponse } from '../types';

const ADMIN_POLL_MS = 5000;

type StatusFilter = 'active' | 'all' | OrderStatus;

const STATUS_FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'active', label: 'Активные' },
  { key: 'all', label: 'Все' },
  { key: 'new', label: 'Новые' },
  { key: 'accepted', label: 'Принятые' },
  { key: 'cooking', label: 'Готовятся' },
  { key: 'delivering', label: 'В пути' },
  { key: 'done', label: 'Доставлены' },
  { key: 'cancelled', label: 'Отменены' },
];

export function AdminOrdersPage() {
  const [filter, setFilter] = useState<StatusFilter>('active');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchOrders = useCallback(
    async (signal: AbortSignal) => {
      const query = new URLSearchParams({ scope: 'all' });
      if (filter !== 'all') {
        query.set('status', filter);
      }
      return apiFetch<OrdersResponse>(`/api/orders?${query.toString()}`, { signal });
    },
    [filter]
  );

  const { data, setData, loading, error, reload } = usePolling(fetchOrders, ADMIN_POLL_MS);

  const handleStatusChange = useCallback(
    async (order: Order, nextStatus: OrderStatus) => {
      if (updatingId !== null) return;

      if (nextStatus === 'cancelled') {
        const confirmed = await showConfirm(`Отменить заказ №${order.id}?`);
        if (!confirmed) return;
      }

      setUpdatingId(order.id);
      try {
        const res = await apiFetch<OrderResponse>(`/api/orders/${order.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });

        setData((prev) => {
          if (!prev) return prev;
          const updated = res.order;
          const shouldStayInList =
            filter === 'all' ||
            (filter === 'active' && !isTerminalOrderStatus(updated.status)) ||
            filter === updated.status;

          if (!shouldStayInList) {
            return {
              orders: prev.orders.filter((item) => item.id !== updated.id),
            };
          }

          return {
            orders: prev.orders.map((item) => (item.id === updated.id ? updated : item)),
          };
        });

        if (nextStatus === 'done') {
          hapticSuccess();
        } else {
          hapticLight();
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Не удалось обновить статус';
        showAlert(message);
        if (err instanceof ApiError && err.status === 409) {
          reload();
        }
      } finally {
        setUpdatingId(null);
      }
    },
    [filter, reload, setData, updatingId]
  );

  const orders = data?.orders ?? [];

  return (
    <section className="page admin-orders-page">
      <div className="admin-head">
        <h2 className="section-title">Лента заказов</h2>
        <button type="button" className="btn btn--secondary btn--sm" onClick={reload}>
          Обновить
        </button>
      </div>

      <div className="filter-chips" role="tablist" aria-label="Фильтр заказов по статусу">
        {STATUS_FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`chip ${filter === item.key ? 'is-active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <p className="status-msg">Загрузка заказов...</p>
      ) : error && !data ? (
        <div className="error-box">
          <p>{error}</p>
          <button type="button" className="btn" onClick={reload}>
            Повторить
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <p className="hint-text">Заказов по выбранному фильтру пока нет.</p>
        </div>
      ) : (
        <ul className="orders-list">
          {orders.map((order) => {
            const nextStep = getNextStatusStep(order.status, order.deliveryType);
            const isClosed = isTerminalOrderStatus(order.status);
            const isBusy = updatingId === order.id;

            return (
              <li key={order.id} className="admin-order-card">
                <div className="order-summary-card__top">
                  <div>
                    <strong>Заказ №{order.id}</strong>{' '}
                    <span className="hint-text">{formatOrderDateTime(order.createdAt)}</span>
                  </div>
                  <span className={`order-status order-status--${order.status}`}>
                    {formatStatusLabel(order.status, order.deliveryType)}
                  </span>
                </div>

                <ul className="admin-order-items">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.name} × {item.qty}
                      </span>
                      <span>{item.price * item.qty} ₽</span>
                    </li>
                  ))}
                </ul>

                <div className="admin-order-total">
                  <span>Сумма заказа</span>
                  <strong>{order.total} ₽</strong>
                </div>

                <div className="admin-order-meta">
                  <p>
                    <strong>Клиент:</strong> {order.customerName}
                    {order.tgUsername ? ` (@${order.tgUsername})` : ''}
                  </p>
                  <p>
                    <strong>Телефон:</strong>{' '}
                    <a href={`tel:${order.phone}`} className="tel-link">
                      {order.phone}
                    </a>
                  </p>
                  <p>
                    <strong>Получение:</strong>{' '}
                    {order.deliveryType === 'delivery'
                      ? `Доставка — ${order.address ?? 'адрес не указан'}`
                      : 'Самовывоз'}
                  </p>
                  {order.comment && (
                    <p>
                      <strong>Комментарий:</strong> {order.comment}
                    </p>
                  )}
                </div>

                {order.notifyError && (
                  <p className="notify-warning" role="alert">
                    Бот не доставил уведомление: {order.notifyError}
                  </p>
                )}

                {!isClosed && (
                  <div className="admin-order-actions">
                    {nextStep && (
                      <button
                        type="button"
                        className="btn btn--primary"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(order, nextStep.nextStatus)}
                      >
                        {isBusy ? 'Сохранение...' : nextStep.buttonLabel}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--danger"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(order, 'cancelled')}
                    >
                      Отменить
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
