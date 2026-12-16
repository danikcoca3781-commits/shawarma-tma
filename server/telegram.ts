import type { DeliveryType, OrderDto, OrderStatus } from './orders.js';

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

function formatNewOrderText(order: OrderDto): string {
  const itemsLines = order.items.map(
    (item) => `• ${item.name} × ${item.qty} — ${item.price * item.qty} ₽`
  );
  const customer = order.tgUsername
    ? `${order.customerName} (@${order.tgUsername})`
    : order.customerName;
  const delivery =
    order.deliveryType === 'delivery'
      ? `Доставка: ${order.address ?? 'адрес не указан'}`
      : 'Самовывоз';

  const lines = [
    `Новый заказ №${order.id} · ${order.total} ₽`,
    ...itemsLines,
    `Клиент: ${customer}`,
    `Телефон: ${order.phone}`,
    delivery,
  ];

  if (order.comment) {
    lines.push(`Комментарий: ${order.comment}`);
  }

  return lines.join('\n');
}

async function sendTelegramMessage(chatId: number, text: string): Promise<string | null> {
  const botToken = process.env.BOT_TOKEN?.trim();
  if (!botToken) {
    return 'BOT_TOKEN не задан на сервере';
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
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
  const text = formatNotificationText(params.orderId, params.status, params.deliveryType);
  return sendTelegramMessage(params.tgUserId, text);
}

/**
 * Notifies all operators from ADMIN_IDS about a newly created order.
 * Logs delivery failures without throwing so order creation always succeeds.
 */
export async function sendNewOrderAdminNotification(
  order: OrderDto,
  adminIds: Iterable<number>
): Promise<void> {
  const uniqueIds = Array.from(new Set(adminIds)).filter(
    (id) => Number.isInteger(id) && id > 0
  );
  if (uniqueIds.length === 0) {
    return;
  }

  const text = formatNewOrderText(order);
  await Promise.all(
    uniqueIds.map(async (adminId) => {
      const error = await sendTelegramMessage(adminId, text);
      if (error) {
        console.warn(`Не удалось уведомить оператора ${adminId} о заказе №${order.id}: ${error}`);
      }
    })
  );
}
