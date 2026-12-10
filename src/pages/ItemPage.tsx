import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { apiFetch } from '../api';
import { buildCartLines, useCart } from '../cart';
import { DishPhoto } from '../components/DishPhoto';
import { MainButton } from '../components/MainButton';
import { useBackButton } from '../components/useBackButton';
import { hapticLight } from '../telegram';
import type { MenuResponse } from '../types';

export function ItemPage() {
  useBackButton();
  const { id } = useParams();
  const navigate = useNavigate();
  const { cart, totalQty, addItem, syncWithMenu } = useCart();

  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let alive = true;

    apiFetch<MenuResponse>('/api/menu')
      .then((data) => {
        if (!alive) return;
        setMenu(data);
        setError(null);
        syncWithMenu(data.items);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Не удалось загрузить блюдо');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey, syncWithMenu]);

  const itemId = Number(id);
  const item = useMemo(
    () => menu?.items.find((entry) => entry.id === itemId) ?? null,
    [menu?.items, itemId]
  );

  const { totalPrice } = useMemo(
    () => buildCartLines(cart, menu?.items ?? []),
    [cart, menu?.items]
  );

  if (loading && !menu) {
    return <p className="status-msg">Загрузка...</p>;
  }

  if (error && !menu) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn" onClick={reload}>
          Повторить
        </button>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="error-box">
        <p>Блюдо не найдено</p>
        <button type="button" className="btn" onClick={() => navigate('/')}>
          В меню
        </button>
      </div>
    );
  }

  const qty = cart[item.id] ?? 0;

  return (
    <section className="page item-page">
      <DishPhoto src={item.photoUrl} alt={item.name} />
      <h2 className="item-page__title">{item.name}</h2>
      {item.description && <p className="item-page__desc">{item.description}</p>}

      <div className="item-page__actions">
        <span className="dish-card__price">{item.price} ₽</span>

        {!item.isAvailable ? (
          <span className="badge-unavailable">Нет в наличии</span>
        ) : qty === 0 ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              hapticLight();
              addItem(item.id, 1);
            }}
          >
            Добавить в корзину
          </button>
        ) : (
          <div className="qty-control">
            <button
              type="button"
              className="qty-btn"
              aria-label="Уменьшить"
              onClick={() => {
                hapticLight();
                addItem(item.id, -1);
              }}
            >
              −
            </button>
            <span className="qty-value">{qty}</span>
            <button
              type="button"
              className="qty-btn"
              aria-label="Увеличить"
              onClick={() => {
                hapticLight();
                addItem(item.id, 1);
              }}
            >
              +
            </button>
          </div>
        )}
      </div>

      {totalQty > 0 && (
        <div className="main-btn-slot">
          <MainButton
            text={`Корзина · ${totalPrice} ₽`}
            onClick={() => navigate('/cart')}
          />
        </div>
      )}
    </section>
  );
}
