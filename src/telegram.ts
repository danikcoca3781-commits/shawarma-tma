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

export function showAlert(message: string): void {
  if (inTelegram && tg.isVersionAtLeast('6.2')) {
    tg.showAlert(message);
    return;
  }
  window.alert(message);
}

export function showConfirm(message: string): Promise<boolean> {
  if (inTelegram && tg.isVersionAtLeast('6.2')) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };
      try {
        tg.showConfirm(message, (ok) => done(Boolean(ok)));
      } catch {
        done(window.confirm(message));
      }
    });
  }
  return Promise.resolve(window.confirm(message));
}

export function canRequestContact(): boolean {
  return inTelegram && tg.isVersionAtLeast('6.9');
}

export function requestPhoneContact(onPhone: (phone: string) => void): void {
  if (!canRequestContact()) return;
  tg.requestContact((shared, res) => {
    if (shared && res?.status === 'sent') {
      onPhone(res.responseUnsafe.contact.phone_number);
    }
  });
}

export function ensureWriteAccess(): Promise<void> {
  if (!inTelegram || !tg.isVersionAtLeast('6.9')) {
    return Promise.resolve();
  }
  if (tg.initDataUnsafe.user?.allows_write_to_pm) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    try {
      tg.requestWriteAccess(() => done());
    } catch {
      done();
    }
  });
}
