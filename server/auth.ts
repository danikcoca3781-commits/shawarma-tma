import { parse, validate } from '@tma.js/init-data-node';
import { HttpError } from './errors.js';

export class AuthError extends HttpError {
  constructor(status: number, message: string) {
    super(status, message);
    this.name = 'AuthError';
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export interface AuthUser {
  id: number;
  firstName: string;
  username?: string;
  isAdmin: boolean;
}

export function mockAuthAllowed(req: Request): boolean {
  const vercelEnv = process.env.VERCEL_ENV ?? 'development';
  const local = LOCAL_HOSTS.has(new URL(req.url).hostname);
  return process.env.ALLOW_MOCK_AUTH === '1' && vercelEnv === 'development' && local;
}

export function getAdminIds(): Set<number> {
  const raw = process.env.ADMIN_IDS ?? '';
  const ids = raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  return new Set(ids);
}

function parseMockUser(encoded: string): { id: number; firstName: string; username?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(encoded));
  } catch {
    throw new AuthError(401, 'Некорректные данные мок-пользователя');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new AuthError(401, 'Некорректные данные мок-пользователя');
  }

  const record = parsed as Record<string, unknown>;
  const id = record.id;
  const firstName = record.first_name ?? record.firstName;
  const username = record.username;

  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    throw new AuthError(401, 'Некорректный ID мок-пользователя');
  }
  if (typeof firstName !== 'string' || firstName.trim() === '') {
    throw new AuthError(401, 'Не указано имя мок-пользователя');
  }

  return {
    id,
    firstName: firstName.trim(),
    username: typeof username === 'string' && username.trim() ? username.trim() : undefined,
  };
}

export async function authenticate(req: Request): Promise<AuthUser> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) {
    throw new AuthError(401, 'Нет авторизации');
  }

  const spaceIdx = authHeader.indexOf(' ');
  if (spaceIdx <= 0) {
    throw new AuthError(401, 'Неверный формат заголовка Authorization');
  }

  const scheme = authHeader.slice(0, spaceIdx);
  const payload = authHeader.slice(spaceIdx + 1).trim();
  if (!payload) {
    throw new AuthError(401, 'Пустые данные авторизации');
  }

  if (scheme === 'tma') {
    const botToken = process.env.BOT_TOKEN;
    if (!botToken) {
      throw new Error('BOT_TOKEN не задан на сервере');
    }

    try {
      validate(payload, botToken, { expiresIn: 86400 });
    } catch {
      throw new AuthError(401, 'Недействительный или просроченный initData');
    }

    const parsed = parse(payload);
    const tgUser = parsed.user;
    if (!tgUser || typeof tgUser.id !== 'number') {
      throw new AuthError(401, 'В initData отсутствует пользователь');
    }

    const isAdmin = getAdminIds().has(tgUser.id);
    return {
      id: tgUser.id,
      firstName: tgUser.first_name,
      username: tgUser.username,
      isAdmin,
    };
  }

  if (scheme === 'mock') {
    if (!mockAuthAllowed(req)) {
      throw new AuthError(401, 'Мок-авторизация недоступна');
    }

    const mockUser = parseMockUser(payload);
    const isAdmin = getAdminIds().has(mockUser.id);
    return {
      id: mockUser.id,
      firstName: mockUser.firstName,
      username: mockUser.username,
      isAdmin,
    };
  }

  throw new AuthError(401, 'Неподдерживаемая схема авторизации');
}

export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await authenticate(req);
  if (!user.isAdmin) {
    throw new AuthError(403, 'Доступ разрешён только оператору');
  }
  return user;
}