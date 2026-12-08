import { devMock, type MockUser } from '../telegram';

const ROLE_KEY = 'tma_mock_role';
const THEME_KEY = 'tma_mock_theme';

const MOCK_USERS: Record<'client' | 'admin', MockUser> = {
  client: { id: 111111, first_name: 'Клиент', username: 'mock_client' },
  admin: { id: 999999, first_name: 'Оператор', username: 'mock_admin' },
};

const DARK_THEME_VARS: Record<string, string> = {
  '--tg-theme-bg-color': '#17212b',
  '--tg-theme-text-color': '#f5f5f5',
  '--tg-theme-hint-color': '#708499',
  '--tg-theme-link-color': '#6ab2f2',
  '--tg-theme-button-color': '#5288c1',
  '--tg-theme-button-text-color': '#ffffff',
  '--tg-theme-secondary-bg-color': '#232e3c',
};

function applyTheme(theme: string | null): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    for (const [key, value] of Object.entries(DARK_THEME_VARS)) {
      root.style.setProperty(key, value);
    }
  } else {
    for (const key of Object.keys(DARK_THEME_VARS)) {
      root.style.removeProperty(key);
    }
  }
}

/** Настраивает мок-режим разработки по параметрам URL (?mock=client|admin|off, &theme=dark). */
export function setupMock(): void {
  const params = new URLSearchParams(window.location.search);
  const mockParam = params.get('mock');
  const themeParam = params.get('theme');

  if (mockParam === 'off') {
    sessionStorage.removeItem(ROLE_KEY);
    sessionStorage.removeItem(THEME_KEY);
    devMock.user = null;
    applyTheme(null);
    console.info('[mock] Мок-режим выключен');
    return;
  }

  if (mockParam === 'client' || mockParam === 'admin') {
    sessionStorage.setItem(ROLE_KEY, mockParam);
  }

  if (themeParam === 'dark' || themeParam === 'light') {
    sessionStorage.setItem(THEME_KEY, themeParam);
  }

  const role = sessionStorage.getItem(ROLE_KEY);
  if (role === 'client' || role === 'admin') {
    devMock.user = MOCK_USERS[role];
    const theme = sessionStorage.getItem(THEME_KEY);
    applyTheme(theme);
    console.info(`[mock] Включён мок-режим: ${role}`, devMock.user);
  } else {
    devMock.user = null;
  }
}
