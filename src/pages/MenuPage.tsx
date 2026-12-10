import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiFetch } from '../api';
import { buildCartLines, useCart } from '../cart';
import { DishPhoto } from '../components/DishPhoto';
import { MainButton } from '../components/MainButton';
import { hapticLight } from '../telegram';
import type { MenuItem, MenuResponse } from '../types';

export function MenuPage() {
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
        setError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey, syncWithMenu]);

  const { totalPrice } = useMemo(
    () => buildCartLines(cart, menu?.items ?? []),
    [cart, menu?.items]
  );

  const itemsByCategory = useMemo(() => {
    const grouped = new Map<number, MenuItem[]>();
    if (!menu) return grouped;
    for (const item of menu.items) {
      const list = grouped.get(item.categoryId) ?? [];
      list.push(item);
      grouped.set(item.categoryId, list);
    }
    return grouped;
  }, [menu]);

  if (loading && !menu) {
    return <p className="status-msg">Загрузка меню...</p>;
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

  if (!menu) return null;

  return (
    <section className="page">
      {menu.categories.map((category) => {
        const items = itemsByCategory.get(category.id) ?? [];
        if (items.length === 0) return null;

        return (
          <div key={category.id} className="menu-section">
            <h2 className="section-title">{category.name}</h2>
            <div className="dish-grid">
              {items.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <article
                    key={item.id}
                    className={`dish-card ${!item.isAvailable ? 'dish-card--unavailable' : ''}`}
                  >
                    <Link to={`/item/${item.id}`} className="dish-card__link">
                      <DishPhoto src={item.photoUrl} alt={item.name} />
                      <div className="dish-card__body">
                        <h3 className="dish-card__title">{item.name}</h3>
                        {item.description && (
                          <p className="dish-card__desc">{item.description}</p>
                        )}
                      </div>
                    </Link>

                    <div className="dish-card__footer">
                      <span className="dish-card__price">{item.price} ₽</span>

                      {!item.isAvailable ? (
                        <span className="badge-unavailable">Нет в наличии</span>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => {
                            hapticLight();
                            addItem(item.id, 1);
                          }}
                        >
                          + Добавить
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
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}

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
