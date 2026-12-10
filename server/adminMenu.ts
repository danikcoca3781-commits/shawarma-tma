import { sql } from './db.js';
import { HttpError } from './errors.js';

export interface CategoryDto {
  id: number;
  slug: string;
  name: string;
  sort: number;
  isHidden: boolean;
}

export interface MenuItemDto {
  id: number;
  categoryId: number;
  name: string;
  description: string;
  price: number;
  photoUrl: string | null;
  isAvailable: boolean;
  isHidden: boolean;
  sort: number;
}

const MAX_CATEGORY_NAME = 100;
const MAX_ITEM_NAME = 150;
const MAX_DESCRIPTION = 1000;
const MAX_PRICE = 1_000_000;
const MAX_PHOTO_URL = 1000;

const CYRILLIC_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function requireObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Некорректные данные');
  }
  return body as Record<string, unknown>;
}

function validateName(raw: unknown, maxLen: number, emptyMessage: string): string {
  if (typeof raw !== 'string') {
    throw new HttpError(400, emptyMessage);
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new HttpError(400, emptyMessage);
  }
  if (trimmed.length > maxLen) {
    throw new HttpError(400, `Название не должно превышать ${maxLen} символов`);
  }
  return trimmed;
}

function validateSort(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
  }
  return raw;
}

function validateBoolean(raw: unknown, fieldLabel: string): boolean {
  if (typeof raw !== 'boolean') {
    throw new HttpError(400, `Поле «${fieldLabel}» должно быть логическим значением`);
  }
  return raw;
}

function validatePrice(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > MAX_PRICE) {
    throw new HttpError(400, 'Цена должна быть целым неотрицательным числом');
  }
  return raw;
}

function validateDescription(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'Некорректное описание');
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_DESCRIPTION) {
    throw new HttpError(400, `Описание не должно превышать ${MAX_DESCRIPTION} символов`);
  }
  return trimmed;
}

function validatePhotoUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'Некорректная ссылка на фото');
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_PHOTO_URL) {
    throw new HttpError(400, `Ссылка на фото не должна превышать ${MAX_PHOTO_URL} символов`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HttpError(400, 'Ссылка на фото должна быть корректным https:// URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Ссылка на фото должна начинаться с https://');
  }

  return trimmed;
}

function buildBaseSlug(name: string): string {
  const transliterated = name
    .toLowerCase()
    .split('')
    .map((ch) => CYRILLIC_MAP[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return transliterated || 'category';
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = buildBaseSlug(name);
  const existing = (await sql`
    select slug from categories where slug = ${base} or slug like ${base + '-%'}
  `) as Array<{ slug: string }>;

  const taken = new Set(existing.map((r) => r.slug));
  if (!taken.has(base)) return base;

  let index = 2;
  while (taken.has(`${base}-${index}`)) {
    index += 1;
  }
  return `${base}-${index}`;
}

async function ensureCategoryExists(categoryId: number): Promise<void> {
  const [row] = (await sql`
    select id from categories where id = ${categoryId}
  `) as Array<{ id: number }>;
  if (!row) {
    throw new HttpError(404, 'Категория не найдена');
  }
}

export async function createCategory(body: unknown): Promise<CategoryDto> {
  const record = requireObject(body);
  const name = validateName(record.name, MAX_CATEGORY_NAME, 'Укажите название категории');
  const sort = record.sort === undefined ? 0 : validateSort(record.sort);
  const slug = await generateUniqueSlug(name);

  const [category] = (await sql`
    insert into categories (slug, name, sort_order, is_hidden)
    values (${slug}, ${name}, ${sort}, false)
    returning
      id,
      slug,
      name,
      sort_order as "sort",
      is_hidden as "isHidden"
  `) as CategoryDto[];

  return category;
}

export async function updateCategory(id: number, body: unknown): Promise<CategoryDto> {
  const record = requireObject(body);

  const [existing] = (await sql`
    select
      id,
      slug,
      name,
      sort_order as "sort",
      is_hidden as "isHidden"
    from categories
    where id = ${id}
  `) as CategoryDto[];

  if (!existing) {
    throw new HttpError(404, 'Категория не найдена');
  }

  let hasUpdates = false;
  let name = existing.name;
  let sort = existing.sort;
  let isHidden = existing.isHidden;

  if ('name' in record) {
    name = validateName(record.name, MAX_CATEGORY_NAME, 'Укажите название категории');
    hasUpdates = true;
  }
  if ('sort' in record) {
    sort = validateSort(record.sort);
    hasUpdates = true;
  }
  if ('isHidden' in record) {
    isHidden = validateBoolean(record.isHidden, 'isHidden');
    hasUpdates = true;
  }

  if (!hasUpdates) {
    throw new HttpError(400, 'Не переданы поля для обновления категории');
  }

  const [updated] = (await sql`
    update categories
    set
      name = ${name},
      sort_order = ${sort},
      is_hidden = ${isHidden}
    where id = ${id}
    returning
      id,
      slug,
      name,
      sort_order as "sort",
      is_hidden as "isHidden"
  `) as CategoryDto[];

  return updated;
}

export async function createMenuItem(body: unknown): Promise<MenuItemDto> {
  const record = requireObject(body);

  const categoryId = record.categoryId;
  if (typeof categoryId !== 'number' || !Number.isInteger(categoryId) || categoryId <= 0) {
    throw new HttpError(400, 'Выберите категорию');
  }
  await ensureCategoryExists(categoryId);

  const name = validateName(record.name, MAX_ITEM_NAME, 'Укажите название блюда');
  const price = validatePrice(record.price);
  const description = validateDescription(record.description);
  const photoUrl = validatePhotoUrl(record.photoUrl);
  const isAvailable =
    record.isAvailable === undefined ? true : validateBoolean(record.isAvailable, 'isAvailable');
  const isHidden =
    record.isHidden === undefined ? false : validateBoolean(record.isHidden, 'isHidden');
  const sort = record.sort === undefined ? 0 : validateSort(record.sort);

  const [item] = (await sql`
    insert into menu_items (
      category_id,
      name,
      description,
      price,
      image_url,
      is_available,
      is_hidden,
      sort_order
    )
    values (
      ${categoryId},
      ${name},
      ${description},
      ${price},
      ${photoUrl},
      ${isAvailable},
      ${isHidden},
      ${sort}
    )
    returning
      id,
      category_id as "categoryId",
      name,
      description,
      price,
      image_url as "photoUrl",
      is_available as "isAvailable",
      is_hidden as "isHidden",
      sort_order as "sort"
  `) as MenuItemDto[];

  return item;
}

export async function updateMenuItem(id: number, body: unknown): Promise<MenuItemDto> {
  const record = requireObject(body);

  const [existing] = (await sql`
    select
      id,
      category_id as "categoryId",
      name,
      description,
      price,
      image_url as "photoUrl",
      is_available as "isAvailable",
      is_hidden as "isHidden",
      sort_order as "sort"
    from menu_items
    where id = ${id}
  `) as MenuItemDto[];

  if (!existing) {
    throw new HttpError(404, 'Блюдо не найдено');
  }

  let hasUpdates = false;
  let categoryId = existing.categoryId;
  let name = existing.name;
  let description = existing.description;
  let price = existing.price;
  let photoUrl = existing.photoUrl;
  let isAvailable = existing.isAvailable;
  let isHidden = existing.isHidden;
  let sort = existing.sort;

  if ('categoryId' in record) {
    if (
      typeof record.categoryId !== 'number' ||
      !Number.isInteger(record.categoryId) ||
      record.categoryId <= 0
    ) {
      throw new HttpError(400, 'Некорректная категория');
    }
    await ensureCategoryExists(record.categoryId);
    categoryId = record.categoryId;
    hasUpdates = true;
  }
  if ('name' in record) {
    name = validateName(record.name, MAX_ITEM_NAME, 'Укажите название блюда');
    hasUpdates = true;
  }
  if ('description' in record) {
    description = validateDescription(record.description);
    hasUpdates = true;
  }
  if ('price' in record) {
    price = validatePrice(record.price);
    hasUpdates = true;
  }
  if ('photoUrl' in record) {
    photoUrl = validatePhotoUrl(record.photoUrl);
    hasUpdates = true;
  }
  if ('isAvailable' in record) {
    isAvailable = validateBoolean(record.isAvailable, 'isAvailable');
    hasUpdates = true;
  }
  if ('isHidden' in record) {
    isHidden = validateBoolean(record.isHidden, 'isHidden');
    hasUpdates = true;
  }
  if ('sort' in record) {
    sort = validateSort(record.sort);
    hasUpdates = true;
  }

  if (!hasUpdates) {
    throw new HttpError(400, 'Не переданы поля для обновления блюда');
  }

  const [updated] = (await sql`
    update menu_items
    set
      category_id = ${categoryId},
      name = ${name},
      description = ${description},
      price = ${price},
      image_url = ${photoUrl},
      is_available = ${isAvailable},
      is_hidden = ${isHidden},
      sort_order = ${sort}
    where id = ${id}
    returning
      id,
      category_id as "categoryId",
      name,
      description,
      price,
      image_url as "photoUrl",
      is_available as "isAvailable",
      is_hidden as "isHidden",
      sort_order as "sort"
  `) as MenuItemDto[];

  return updated;
}
