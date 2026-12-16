import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, apiFetch } from '../api';
import { buildCartLines, useCart } from '../cart';
import { MainButton } from '../components/MainButton';
import { useBackButton } from '../components/useBackButton';
import {
  canRequestContact,
  ensureWriteAccess,
  hapticLight,
  hapticSuccess,
  requestPhoneContact,
  showAlert,
} from '../telegram';
import type { CreateOrderPayload, DeliveryType, MenuResponse, OrderResponse } from '../types';

const PHONE_REGEX = /^\+?\d{10,15}$/;
const MAX_PHONE_DIGITS = 15;
const MAX_PHONE_LENGTH = 24;
const MIN_ADDRESS_LENGTH = 5;
const MAX_ADDRESS_LENGTH = 300;
const MAX_COMMENT_LENGTH = 500;

function sanitizePhoneInput(raw: string): string {
  let result = '';
  let digitCount = 0;

  for (const ch of raw) {
    if (ch === '+' && result.length === 0) {
      result += ch;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      if (digitCount < MAX_PHONE_DIGITS) {
        result += ch;
        digitCount += 1;
      }
      continue;
    }
    if (result.length > 0 && (ch === ' ' || ch === '-' || ch === '(' || ch === ')')) {
      result += ch;
    }
  }

  return result;
}

function scrollFieldIntoView(event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>): void {
  event.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

export function CartPage() {
  useBackButton();
  const navigate = useNavigate();
  const { cart, addItem, removeItem, clearCart, syncWithMenu } = useCart();

  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [deliveryType, setDeliveryType] = useState<DeliveryType>('delivery');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const showContactBtn = canRequestContact();

  const reloadMenu = useCallback(() => {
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
        setError(err instanceof Error ? err.message : 'Не удалось загрузить корзину');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey, syncWithMenu]);

  const { lines, totalPrice } = useMemo(
    () => buildCartLines(cart, menu?.items ?? []),
    [cart, menu?.items]
  );

  const hasUnavailable = useMemo(
    () => lines.some((line) => !line.isAvailable),
    [lines]
  );

  const handleDeliveryTypeChange = (nextType: DeliveryType) => {
    setDeliveryType(nextType);
    if (nextType === 'pickup') {
      setAddress('');
    }
    setValidationErrors([]);
  };

  const validateForm = useCallback((): string[] => {
    const errs: string[] = [];

    if (lines.length === 0) {
      errs.push('Корзина пуста');
    }

    if (hasUnavailable) {
      const names = lines
        .filter((line) => !line.isAvailable)
        .map((line) => line.name)
        .join(', ');
      errs.push(`Уберите из корзины недоступные блюда: ${names}`);
    }

    if (deliveryType === 'delivery' && address.trim().length < MIN_ADDRESS_LENGTH) {
      errs.push(`Укажите адрес доставки (минимум ${MIN_ADDRESS_LENGTH} символов)`);
    }

    if (deliveryType === 'delivery' && address.trim().length > MAX_ADDRESS_LENGTH) {
      errs.push(`Адрес доставки не должен превышать ${MAX_ADDRESS_LENGTH} символов`);
    }

    const normalizedPhone = phone.replace(/[^\d+]/g, '');
    if (!PHONE_REGEX.test(normalizedPhone)) {
      errs.push('Укажите корректный номер телефона (например, +373 777 12-345 — 10–15 цифр)');
    }

    if (comment.trim().length > MAX_COMMENT_LENGTH) {
      errs.push(`Комментарий не должен превышать ${MAX_COMMENT_LENGTH} символов`);
    }

    return errs;
  }, [lines, hasUnavailable, deliveryType, address, phone, comment]);

  const handleSubmit = useCallback(async () => {
    if (submittingRef.current) return;

    const errs = validateForm();
    if (errs.length > 0) {
      setValidationErrors(errs);
      return;
    }

    setValidationErrors([]);
    submittingRef.current = true;
    setSubmitting(true);

    try {
      await ensureWriteAccess();

      const payload: CreateOrderPayload = {
        items: lines.map((line) => ({ itemId: line.itemId, qty: line.qty })),
        deliveryType,
        phone: phone.trim(),
        comment: comment.trim(),
      };

      if (deliveryType === 'delivery') {
        payload.address = address.trim();
      }

      const res = await apiFetch<OrderResponse>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      clearCart();
      hapticSuccess();
      navigate(`/orders/${res.order.id}`, { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Не удалось оформить заказ';
      showAlert(message);

      if (err instanceof ApiError && err.status === 409) {
        reloadMenu();
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [validateForm, lines, deliveryType, address, phone, comment, clearCart, navigate, reloadMenu]);

  if (loading && !menu) {
    return <p className="status-msg">Загрузка корзины...</p>;
  }

  if (error && !menu) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn" onClick={reloadMenu}>
          Повторить
        </button>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <section className="page empty-state">
        <h2>Корзина пуста</h2>
        <p className="hint-text">Добавьте блюда из меню, чтобы оформить заказ.</p>
        <Link to="/" className="btn btn--primary">
          Перейти в меню
        </Link>
      </section>
    );
  }

  return (
    <section className="page cart-page">
      <h2 className="section-title">Ваш заказ</h2>

      <ul className="cart-list">
        {lines.map((line) => (
          <li
            key={line.itemId}
            className={`cart-line ${!line.isAvailable ? 'cart-line--unavailable' : ''}`}
          >
            <div className="cart-line__info">
              <span className="cart-line__name">{line.name}</span>
              <span className="cart-line__meta">
                {line.price} ₽ × {line.qty} = {line.lineTotal} ₽
              </span>
              {!line.isAvailable && (
                <span className="badge-unavailable">Нет в наличии</span>
              )}
            </div>

            <div className="cart-line__controls">
              <div className="qty-control">
                <button
                  type="button"
                  className="qty-btn"
                  aria-label="Уменьшить"
                  onClick={() => {
                    hapticLight();
                    addItem(line.itemId, -1);
                  }}
                >
                  −
                </button>
                <span className="qty-value">{line.qty}</span>
                <button
                  type="button"
                  className="qty-btn"
                  aria-label="Увеличить"
                  disabled={!line.isAvailable}
                  onClick={() => {
                    hapticLight();
                    addItem(line.itemId, 1);
                  }}
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  hapticLight();
                  removeItem(line.itemId);
                }}
              >
                Удалить
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="cart-total">
        <span>Итого</span>
        <strong>{totalPrice} ₽</strong>
      </div>

      <form
        className="checkout-form"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <div className="segmented" role="group" aria-label="Способ получения">
          <button
            type="button"
            className={`segmented__btn ${deliveryType === 'delivery' ? 'is-active' : ''}`}
            onClick={() => handleDeliveryTypeChange('delivery')}
          >
            Доставка
          </button>
          <button
            type="button"
            className={`segmented__btn ${deliveryType === 'pickup' ? 'is-active' : ''}`}
            onClick={() => handleDeliveryTypeChange('pickup')}
          >
            Самовывоз
          </button>
        </div>

        {deliveryType === 'delivery' && (
          <label className="field">
            <span className="field__label">Адрес доставки *</span>
            <input
              type="text"
              className="field__input"
              maxLength={MAX_ADDRESS_LENGTH}
              placeholder="Город, улица, дом, подъезд, квартира"
              value={address}
              onFocus={scrollFieldIntoView}
              onChange={(e) => {
                setAddress(e.target.value);
                if (validationErrors.length > 0) setValidationErrors([]);
              }}
            />
          </label>
        )}

        <div className="field">
          <span className="field__label">Телефон *</span>
          <div className="phone-row">
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={MAX_PHONE_LENGTH}
              className="field__input"
              placeholder="+373 777 12-345"
              value={phone}
              onFocus={scrollFieldIntoView}
              onChange={(e) => {
                setPhone(sanitizePhoneInput(e.target.value));
                if (validationErrors.length > 0) setValidationErrors([]);
              }}
            />
            {showContactBtn && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() =>
                  requestPhoneContact((tgPhone) => {
                    setPhone(sanitizePhoneInput(tgPhone));
                    setValidationErrors([]);
                  })
                }
              >
                Из Telegram
              </button>
            )}
          </div>
        </div>

        <label className="field">
          <span className="field__label">Комментарий к заказу</span>
          <textarea
            className="field__input field__textarea"
            rows={2}
            maxLength={MAX_COMMENT_LENGTH}
            placeholder="Без лука, позвонить за 5 минут..."
            value={comment}
            onFocus={scrollFieldIntoView}
            onChange={(e) => {
              setComment(e.target.value);
              if (validationErrors.length > 0) setValidationErrors([]);
            }}
          />
          <span className="hint-text">
            {comment.length}/{MAX_COMMENT_LENGTH}
          </span>
        </label>

        {validationErrors.length > 0 && (
          <ul className="form-errors" role="alert">
            {validationErrors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
      </form>

      <div className="main-btn-slot">
        <MainButton
          text={`Оформить заказ · ${totalPrice} ₽`}
          onClick={() => void handleSubmit()}
          disabled={hasUnavailable}
          loading={submitting}
        />
      </div>
    </section>
  );
}
