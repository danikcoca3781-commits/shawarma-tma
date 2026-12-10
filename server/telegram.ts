import type { DeliveryType, OrderStatus } from './orders.js';

const TELEGRAM_TIMEOUT_MS = 5000;

interface TelegramApiResponse {
  ok?: boolean;
  description?: string;
}

function formatNotificationText(
  orderId: number,
  status: OrderStatus,
  deliveryType: DeliveryType
): string {
  switch (status) {
    case 'new':
      return `Заказ №${orderId}: новый`;
    case 'accepted':
      return `Заказ №${orderId}: принят`;
    case 'cooking':
      return `Заказ №${orderId}: готовится`;
    case 'delivering':
      return deliveryType === 'pickup'
        ? `Заказ №${orderId}: готов к выдаче`
        : `Заказ №${orderId}: в пути`;
    case 'done':
      return `Заказ №${orderId}: доставлен`;
    case 'cancelled':
      return `Заказ №${orderId}: отменён`;
  }
}

/**
 * Sends a Telegram bot message about order status change.
 * Returns null on success or an error description string on failure; never throws.
 */
export async function sendOrderStatusNotification(params: {
  tgUserId: number;
  orderId: number;
  status: OrderStatus;
  deliveryType: DeliveryType;
}): Promise<string | null> {
  const botToken = process.env.BOT_TOKEN?.trim();
  if (!botToken) {
    return 'BOT_TOKEN не задан на сервере';
  }

  const text = formatNotificationText(params.orderId, params.status, params.deliveryType);

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.tgUserId,
        text,
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    const body = (await res.json().catch(() => null)) as TelegramApiResponse | null;
    if (!res.ok || !body?.ok) {
      return body?.description?.trim() || `Ошибка Telegram (${res.status})`;
    }

    return null;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      return 'Таймаут ответа от Telegram';
    }
    return err instanceof Error ? err.message : 'Ошибка отправки уведомления';
  }
}
