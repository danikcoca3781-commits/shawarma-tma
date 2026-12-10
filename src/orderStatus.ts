import type { DeliveryType, OrderStatus } from './types';

export function formatStatusLabel(status: OrderStatus, deliveryType: DeliveryType): string {
  switch (status) {
    case 'new':
      return 'Новый';
    case 'accepted':
      return 'Принят';
    case 'cooking':
      return 'Готовится';
    case 'delivering':
      return deliveryType === 'pickup' ? 'Готов к выдаче' : 'В пути';
    case 'done':
      return 'Доставлен';
    case 'cancelled':
      return 'Отменён';
  }
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === 'done' || status === 'cancelled';
}

export interface NextStatusStep {
  nextStatus: OrderStatus;
  buttonLabel: string;
}

export function getNextStatusStep(
  status: OrderStatus,
  deliveryType: DeliveryType
): NextStatusStep | null {
  switch (status) {
    case 'new':
      return { nextStatus: 'accepted', buttonLabel: '→ Принят' };
    case 'accepted':
      return { nextStatus: 'cooking', buttonLabel: '→ Готовится' };
    case 'cooking':
      return {
        nextStatus: 'delivering',
        buttonLabel: deliveryType === 'pickup' ? '→ Готов к выдаче' : '→ В пути',
      };
    case 'delivering':
      return { nextStatus: 'done', buttonLabel: '→ Доставлен' };
    case 'done':
    case 'cancelled':
      return null;
  }
}

export function formatOrderDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
