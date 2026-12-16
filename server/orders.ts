import { getAdminIds, type AuthUser } from './auth.js';
import { sql } from './db.js';
import { HttpError } from './errors.js';
import { sendNewOrderAdminNotification, sendOrderStatusNotification } from './telegram.js';

export type DeliveryType = 'pickup' | 'delivery';
export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'cooking'
  | 'delivering'
  | 'done'
  | 'cancelled';

export interface OrderItemDto {
  id: number;
  itemId: number | null;
  name: string;
  price: number;
  qty: number;
}

export interface OrderDto {
  id: number;
  tgUserId: number;
  tgUsername: string | null;
  customerName: string;
  phone: string;
  deliveryType: DeliveryType;
  address: string | null;
  comment: string;
  total: number;
  status: OrderStatus;
  notifyError: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
}

interface NormalizedOrderInput {
  items: Array<{ itemId: number; qty: number }>;
  deliveryType: DeliveryType;
  address: string | null;
  phone: string;
  comment: string;
}

interface MenuItemDbRow {
  id: number;
  name: string;
  price: number;
  is_available: boolean;
  is_hidden: boolean;
}

const MAX_ITEMS_PER_ORDER = 30;
const MAX_QTY_PER_ITEM = 50;
const MIN_ADDRESS_LENGTH = 5;
const MAX_ADDRESS_LENGTH = 300;
const MAX_COMMENT_LENGTH = 500;
const PHONE_REGEX = /^\+?\d{10,15}$/;
const ORDER_STATUSES = new Set<OrderStatus>([
  'new',
  'accepted',
  'cooking',
  'delivering',
  'done',
  'cancelled',
]);

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'Укажите номер телефона');
  }
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!PHONE_REGEX.test(cleaned)) {
    throw new HttpError(400, 'Укажите корректный номер телефона (10–15 цифр)');
  }
  return cleaned;
}

function validateOrderInput(body: unknown): NormalizedOrderInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Некорректные данные заказа');
  }

  const record = body as Record<string, unknown>;

  if (!Array.isArray(record.items) || record.items.length === 0) {
    throw new HttpError(400, 'Корзина пуста');
  }
  if (record.items.length > MAX_ITEMS_PER_ORDER) {
    throw new HttpError(400, `Слишком много позиций в заказе (максимум ${MAX_ITEMS_PER_ORDER})`);
  }

  const qtyByItemId = new Map<number, number>();
  for (const rawItem of record.items) {
    if (typeof rawItem !== 'object' || rawItem === null || Array.isArray(rawItem)) {
      throw new HttpError(400, 'Некорректная позиция в заказе');
    }
    const item = rawItem as Record<string, unknown>;
    const itemId = item.itemId;
    const qty = item.qty;

    if (typeof itemId !== 'number' || !Number.isInteger(itemId) || itemId <= 0) {
      throw new HttpError(400, 'Некорректный идентификатор блюда');
    }
    if (
      typeof qty !== 'number' ||
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > MAX_QTY_PER_ITEM
    ) {
      throw new HttpError(400, `Количество каждого блюда должно быть от 1 до ${MAX_QTY_PER_ITEM}`);
    }

    const nextQty = (qtyByItemId.get(itemId) ?? 0) + qty;
    if (nextQty > MAX_QTY_PER_ITEM) {
      throw new HttpError(400, `Количество каждого блюда должно быть от 1 до ${MAX_QTY_PER_ITEM}`);
    }
    qtyByItemId.set(itemId, nextQty);
  }

  const deliveryType = record.deliveryType;
  if (deliveryType !== 'delivery' && deliveryType !== 'pickup') {
    throw new HttpError(400, 'Выберите способ получения: доставка или самовывоз');
  }

  let address: string | null = null;
  if (deliveryType === 'delivery') {
    if (typeof record.address !== 'string') {
      throw new HttpError(400, 'Укажите адрес доставки');
    }
    const trimmedAddress = record.address.trim();
    if (trimmedAddress.length < MIN_ADDRESS_LENGTH) {
      throw new HttpError(400, `Адрес доставки должен содержать минимум ${MIN_ADDRESS_LENGTH} символов`);
    }
    if (trimmedAddress.length > MAX_ADDRESS_LENGTH) {
      throw new HttpError(400, `Адрес доставки не должен превышать ${MAX_ADDRESS_LENGTH} символов`);
    }
    address = trimmedAddress;
  }

  const phone = normalizePhone(record.phone);

  let comment = '';
  if (record.comment !== undefined && record.comment !== null) {
    if (typeof record.comment !== 'string') {
      throw new HttpError(400, 'Некорректный комментарий');
    }
    comment = record.comment.trim();
    if (comment.length > MAX_COMMENT_LENGTH) {
      throw new HttpError(400, `Комментарий не должен превышать ${MAX_COMMENT_LENGTH} символов`);
    }
  }

  const items = Array.from(qtyByItemId.entries()).map(([itemId, qty]) => ({ itemId, qty }));
  return { items, deliveryType, address, phone, comment };
}

function toIsoTimestamp(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapOrderRow(row: Record<string, unknown>, items: OrderItemDto[]): OrderDto {
  return {
    id: Number(row.id),
    tgUserId: Number(row.tgUserId),
    tgUsername: typeof row.tgUsername === 'string' ? row.tgUsername : null,
    customerName: String(row.customerName),
    phone: String(row.phone),
    deliveryType: row.deliveryType as DeliveryType,
    address: typeof row.address === 'string' ? row.address : null,
    comment: String(row.comment ?? ''),
    total: Number(row.total),
    status: row.status as OrderStatus,
    notifyError: typeof row.notifyError === 'string' ? row.notifyError : null,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt ?? row.createdAt),
    items,
  };
}

async function fetchOrderItems(orderId: number): Promise<OrderItemDto[]> {
  return (await sql`
    select
      id,
      menu_item_id as "itemId",
      item_name as "name",
      unit_price as "price",
      quantity as "qty"
    from order_items
    where order_id = ${orderId}
    order by id asc
  `) as OrderItemDto[];
}

export async function createOrder(user: AuthUser, body: unknown): Promise<OrderDto> {
  const input = validateOrderInput(body);
  const itemIds = input.items.map((item) => item.itemId);

  const menuRows = (await sql`
    select
      m.id,
      m.name,
      m.price,
      m.is_available,
      (m.is_hidden or c.is_hidden) as is_hidden
    from menu_items m
    join categories c on c.id = m.category_id
    where m.id = any(${itemIds}::int[])
  `) as MenuItemDbRow[];

  const byId = new Map<number, MenuItemDbRow>();
  for (const row of menuRows) {
    byId.set(row.id, row);
  }

  if (byId.size !== itemIds.length) {
    throw new HttpError(409, 'Некоторые выбранные блюда больше не доступны в меню');
  }

  const unavailableNames: string[] = [];
  for (const reqItem of input.items) {
    const dbItem = byId.get(reqItem.itemId)!;
    if (dbItem.is_hidden || !dbItem.is_available) {
      unavailableNames.push(dbItem.name);
    }
  }

  if (unavailableNames.length > 0) {
    throw new HttpError(409, `Нет в наличии: ${unavailableNames.join(', ')}`);
  }

  const lineNames: string[] = [];
  const linePrices: number[] = [];
  const lineQtys: number[] = [];
  let totalPrice = 0;

  for (const reqItem of input.items) {
    const dbItem = byId.get(reqItem.itemId)!;
    lineNames.push(dbItem.name);
    linePrices.push(dbItem.price);
    lineQtys.push(reqItem.qty);
    totalPrice += dbItem.price * reqItem.qty;
  }

  const [createdRow] = (await sql`
    with inserted_order as (
      insert into orders (
        tg_user_id,
        tg_username,
        customer_name,
        customer_phone,
        delivery_type,
        delivery_address,
        comment,
        total_price,
        status
      )
      values (
        ${user.id},
        ${user.username ?? null},
        ${user.firstName},
        ${input.phone},
        ${input.deliveryType},
        ${input.address},
        ${input.comment},
        ${totalPrice},
        'new'
      )
      returning
        id,
        tg_user_id as "tgUserId",
        tg_username as "tgUsername",
        customer_name as "customerName",
        customer_phone as "phone",
        delivery_type as "deliveryType",
        delivery_address as "address",
        comment,
        total_price as "total",
        status,
        notify_error as "notifyError",
        created_at as "createdAt",
        updated_at as "updatedAt"
    ),
    inserted_items as (
      insert into order_items (
        order_id,
        menu_item_id,
        item_name,
        unit_price,
        quantity
      )
      select
        o.id,
        req.item_id,
        req.item_name,
        req.unit_price,
        req.qty
      from inserted_order o
      cross join unnest(
        ${itemIds}::int[],
        ${lineNames}::text[],
        ${linePrices}::int[],
        ${lineQtys}::int[]
      ) as req(item_id, item_name, unit_price, qty)
      returning
        id,
        menu_item_id as "itemId",
        item_name as "name",
        unit_price as "price",
        quantity as "qty"
    )
    select
      o.*,
      coalesce(
        (select json_agg(row_to_json(i) order by i.id) from inserted_items i),
        '[]'::json
      ) as items
    from inserted_order o
  `) as Array<Record<string, unknown>>;

  const items = Array.isArray(createdRow.items) ? (createdRow.items as OrderItemDto[]) : [];
  const order = mapOrderRow(createdRow, items);
  await sendNewOrderAdminNotification(order, getAdminIds());
  return order;
}

export async function getOrderById(id: number, user: AuthUser): Promise<OrderDto> {
  const [orderRow] = (await sql`
    select
      id,
      tg_user_id as "tgUserId",
      tg_username as "tgUsername",
      customer_name as "customerName",
      customer_phone as "phone",
      delivery_type as "deliveryType",
      delivery_address as "address",
      comment,
      total_price as "total",
      status,
      notify_error as "notifyError",
      created_at as "createdAt",
      updated_at as "updatedAt"
    from orders
    where id = ${id}
  `) as Array<Record<string, unknown>>;

  if (!orderRow) {
    throw new HttpError(404, 'Заказ не найден');
  }

  if (!user.isAdmin && Number(orderRow.tgUserId) !== user.id) {
    throw new HttpError(404, 'Заказ не найден');
  }

  const items = await fetchOrderItems(id);
  return mapOrderRow(orderRow, items);
}

export interface ListOrdersOptions {
  scopeAll?: boolean;
  statusFilter?: string;
}

export async function listOrders(
  user: AuthUser,
  options: ListOrdersOptions = {}
): Promise<OrderDto[]> {
  const scopeAll = Boolean(options.scopeAll);
  if (scopeAll && !user.isAdmin) {
    throw new HttpError(403, 'Доступ разрешён только оператору');
  }

  const rawStatus = options.statusFilter?.trim();
  const statusFilter = rawStatus ? rawStatus : null;
  if (
    statusFilter !== null &&
    statusFilter !== 'active' &&
    !ORDER_STATUSES.has(statusFilter as OrderStatus)
  ) {
    throw new HttpError(400, 'Некорректный фильтр статуса');
  }

  const orderRows = (await sql`
    select
      id,
      tg_user_id as "tgUserId",
      tg_username as "tgUsername",
      customer_name as "customerName",
      customer_phone as "phone",
      delivery_type as "deliveryType",
      delivery_address as "address",
      comment,
      total_price as "total",
      status,
      notify_error as "notifyError",
      created_at as "createdAt",
      updated_at as "updatedAt"
    from orders
    where (${scopeAll}::boolean or tg_user_id = ${user.id})
      and (
        ${statusFilter}::text is null
        or (${statusFilter}::text = 'active' and status not in ('done', 'cancelled'))
        or (${statusFilter}::text <> 'active' and status = ${statusFilter}::text)
      )
    order by created_at desc, id desc
  `) as Array<Record<string, unknown>>;

  if (orderRows.length === 0) {
    return [];
  }

  const orderIds = orderRows.map((row) => Number(row.id));
  const itemRows = (await sql`
    select
      id,
      order_id as "orderId",
      menu_item_id as "itemId",
      item_name as "name",
      unit_price as "price",
      quantity as "qty"
    from order_items
    where order_id = any(${orderIds}::int[])
    order by id asc
  `) as Array<OrderItemDto & { orderId: number }>;

  const itemsByOrderId = new Map<number, OrderItemDto[]>();
  for (const row of itemRows) {
    const list = itemsByOrderId.get(row.orderId) ?? [];
    list.push({
      id: row.id,
      itemId: row.itemId,
      name: row.name,
      price: row.price,
      qty: row.qty,
    });
    itemsByOrderId.set(row.orderId, list);
  }

  return orderRows.map((row) =>
    mapOrderRow(row, itemsByOrderId.get(Number(row.id)) ?? [])
  );
}

export async function updateOrderStatus(
  id: number,
  user: AuthUser,
  body: unknown
): Promise<OrderDto> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Некорректные данные для обновления статуса');
  }

  const nextStatus = (body as Record<string, unknown>).status;
  if (typeof nextStatus !== 'string' || !ORDER_STATUSES.has(nextStatus as OrderStatus)) {
    throw new HttpError(400, 'Некорректный статус заказа');
  }

  const [existing] = (await sql`
    select
      id,
      tg_user_id as "tgUserId",
      status
    from orders
    where id = ${id}
  `) as Array<{ id: number; tgUserId: string | number; status: OrderStatus }>;

  if (!existing) {
    throw new HttpError(404, 'Заказ не найден');
  }

  if (!user.isAdmin) {
    if (Number(existing.tgUserId) !== user.id) {
      throw new HttpError(404, 'Заказ не найден');
    }
    if (nextStatus !== 'cancelled') {
      throw new HttpError(403, 'Доступ разрешён только оператору');
    }
    if (existing.status !== 'new') {
      throw new HttpError(409, 'Отменить можно только заказ в статусе «Новый»');
    }
  } else {
    if (existing.status === 'done' || existing.status === 'cancelled') {
      throw new HttpError(409, 'Закрытый заказ нельзя изменить');
    }
    if (existing.status === nextStatus) {
      throw new HttpError(409, 'Заказ уже находится в этом статусе');
    }
  }

  const [updatedRow] = (await sql`
    update orders
    set
      status = ${nextStatus},
      updated_at = now()
    where id = ${id} and status = ${existing.status}
    returning
      id,
      tg_user_id as "tgUserId",
      tg_username as "tgUsername",
      customer_name as "customerName",
      customer_phone as "phone",
      delivery_type as "deliveryType",
      delivery_address as "address",
      comment,
      total_price as "total",
      status,
      notify_error as "notifyError",
      created_at as "createdAt",
      updated_at as "updatedAt"
  `) as Array<Record<string, unknown>>;

  if (!updatedRow) {
    throw new HttpError(409, 'Статус заказа уже изменился, обновите страницу');
  }

  const notifyError = await sendOrderStatusNotification({
    tgUserId: Number(updatedRow.tgUserId),
    orderId: id,
    status: nextStatus as OrderStatus,
    deliveryType: updatedRow.deliveryType as DeliveryType,
  });

  await sql`
    update orders
    set notify_error = ${notifyError}
    where id = ${id}
  `;
  updatedRow.notifyError = notifyError;

  const items = await fetchOrderItems(id);
  return mapOrderRow(updatedRow, items);
}
