export const tg = window.Telegram.WebApp;

/** true — открыто внутри Telegram (есть подписанные данные пользователя). */
export const inTelegram = tg.initData !== '';

export interface MockUser {
  id: number;
  first_name: string;
  username?: string;
}

export const devMock: { user: MockUser | null } = { user: null };

export function authHeader(): string | null {
  if (inTelegram) return `tma ${tg.initData}`;
  if (import.meta.env.DEV && devMock.user)
    return `mock ${encodeURIComponent(JSON.stringify(devMock.user))}`;
  return null; // вне Telegram и без мока — не авторизованы
}

export function hapticLight(): void {
  if (!inTelegram) return;
  tg.HapticFeedback?.impactOccurred('light');
}

export function hapticSuccess(): void {
  if (!inTelegram) return;
  tg.HapticFeedback?.notificationOccurred('success');
}