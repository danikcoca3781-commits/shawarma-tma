export interface Category {
  id: number;
  slug: string;
  name: string;
  sort: number;
  isHidden: boolean;
}

export interface MenuItem {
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

export interface MenuResponse {
  categories: Category[];
  items: MenuItem[];
}

export interface CategoryResponse {
  category: Category;
}

export interface MenuItemResponse {
  item: MenuItem;
}

export interface CreateCategoryPayload {
  name: string;
  sort?: number;
}

export interface UpdateCategoryPayload {
  name?: string;
  sort?: number;
  isHidden?: boolean;
}

export interface CreateMenuItemPayload {
  categoryId: number;
  name: string;
  price: number;
  description?: string;
  photoUrl?: string | null;
  isAvailable?: boolean;
  isHidden?: boolean;
  sort?: number;
}

export interface UpdateMenuItemPayload {
  categoryId?: number;
  name?: string;
  price?: number;
  description?: string;
  photoUrl?: string | null;
  isAvailable?: boolean;
  isHidden?: boolean;
  sort?: number;
}

export type DeliveryType = 'pickup' | 'delivery';
export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'cooking'
  | 'delivering'
  | 'done'
  | 'cancelled';

export interface OrderItem {
  id: number;
  itemId: number | null;
  name: string;
  price: number;
  qty: number;
}

export interface Order {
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
  items: OrderItem[];
}

export interface CreateOrderPayload {
  items: Array<{ itemId: number; qty: number }>;
  deliveryType: DeliveryType;
  address?: string;
  phone: string;
  comment?: string;
}

export interface OrderResponse {
  order: Order;
}

export interface OrdersResponse {
  orders: Order[];
}
