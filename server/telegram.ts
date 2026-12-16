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

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function formatNewOrderText(order: OrderDto): string {
  const deliveryBadge =
    order.deliveryType === 'delivery' ? '🛵 <b>Доставка</b>' : '🏃 <b>Самовывоз</b>';

  const itemsBlock = order.items
    .map(
      (item) =>
        `${escapeHtml(item.name)} <b>× ${item.qty}</b> — ${item.price * item.qty} ₽`
    )
    .join('\n');

  const customer = order.tgUsername
    ? `${escapeHtml(order.customerName)} (@${escapeHtml(order.tgUsername)})`
    : escapeHtml(order.customerName);

  const lines = [
    `🔥 <b>Новый заказ №${order.id} · ${order.total} ₽</b>`,
    deliveryBadge,
    '',
    '<b>Состав заказа:</b>',
    `<blockquote>${itemsBlock}</blockquote>`,
  ];

  if (order.comment) {
    lines.push('', `⚠️ <b>Комментарий:</b> ${escapeHtml(order.comment)}`);
  }

  lines.push('');

  if (order.deliveryType === 'delivery') {
    lines.push(`📍 ${escapeHtml(order.address ?? 'Адрес не указан')}`);
  }

  lines.push(`👤 ${customer}`, `📞 ${escapeHtml(order.phone)}`);

  return lines.join('\n');
}

async function sendTelegramMessage(
  chatId: number,
  text: string,
  parseMode?: 'HTML'
): Promise<string | null> {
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
        ...(parseMode ? { parse_mode: parseMode } : {}),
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
 * Отправляет сообщение в Telegram-бот об изменении статуса заказа.
 * Возвращает null при успехе или строку с описанием ошибки при неудаче; никогда не выбрасывает исключение.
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
 * Уведомляет всех операторов из ADMIN_IDS о новом созданном заказе.
 * Логирует ошибки доставки, не выбрасывая исключение, чтобы создание заказа всегда проходило успешно.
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
      const error = await sendTelegramMessage(adminId, text, 'HTML');
      if (error) {
        console.warn(`Не удалось уведомить оператора ${adminId} о заказе №${order.id}: ${error}`);
      }
    })
  );
}
