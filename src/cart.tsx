import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const CART_STORAGE_KEY = 'cart';

export type CartMap = Record<number, number>;

export interface MenuItemForCart {
  id: number;
  name: string;
  price: number;
  isAvailable?: boolean;
}

export interface ResolvedCartLine {
  itemId: number;
  qty: number;
  name: string;
  price: number;
  lineTotal: number;
  isAvailable: boolean;
}

interface CartContextValue {
  cart: CartMap;
  totalQty: number;
  setQty: (itemId: number, qty: number) => void;
  addItem: (itemId: number, delta?: number) => void;
  removeItem: (itemId: number) => void;
  clearCart: () => void;
  syncWithMenu: (menuItems: MenuItemForCart[]) => { removedIds: number[] };
}

function readCartFromStorage(): CartMap {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }

    const result: CartMap = {};
    for (const [key, val] of Object.entries(parsed)) {
      const id = Number(key);
      const qty = typeof val === 'number' ? Math.floor(val) : NaN;
      if (Number.isInteger(id) && id > 0 && Number.isFinite(qty) && qty > 0) {
        result[id] = qty;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeCartToStorage(cart: CartMap): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // игнорируем ошибки квоты/приватного режима
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartMap>(() => readCartFromStorage());

  useEffect(() => {
    writeCartToStorage(cart);
  }, [cart]);

  const setQty = useCallback((itemId: number, qty: number) => {
    const normalizedQty = Math.floor(qty);
    setCart((prev) => {
      const next = { ...prev };
      if (!Number.isInteger(itemId) || itemId <= 0 || normalizedQty <= 0) {
        delete next[itemId];
      } else {
        next[itemId] = normalizedQty;
      }
      return next;
    });
  }, []);

  const addItem = useCallback(
    (itemId: number, delta = 1) => {
      setCart((prev) => {
        const current = prev[itemId] ?? 0;
        const nextQty = current + Math.floor(delta);
        const next = { ...prev };
        if (!Number.isInteger(itemId) || itemId <= 0 || nextQty <= 0) {
          delete next[itemId];
        } else {
          next[itemId] = nextQty;
        }
        return next;
      });
    },
    []
  );

  const removeItem = useCallback((itemId: number) => {
    setCart((prev) => {
      if (!(itemId in prev)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart({});
  }, []);

  const syncWithMenu = useCallback((menuItems: MenuItemForCart[]) => {
    const validIds = new Set(menuItems.map((m) => m.id));
    const removedIds: number[] = [];

    setCart((prev) => {
      let changed = false;
      const next: CartMap = {};

      for (const [key, qty] of Object.entries(prev)) {
        const id = Number(key);
        if (validIds.has(id) && qty > 0) {
          next[id] = qty;
        } else {
          removedIds.push(id);
          changed = true;
        }
      }

      return changed ? next : prev;
    });

    return { removedIds };
  }, []);

  const totalQty = useMemo(
    () => Object.values(cart).reduce((sum, qty) => sum + qty, 0),
    [cart]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      totalQty,
      setQty,
      addItem,
      removeItem,
      clearCart,
      syncWithMenu,
    }),
    [cart, totalQty, setQty, addItem, removeItem, clearCart, syncWithMenu]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart должен использоваться внутри CartProvider');
  }
  return ctx;
}

export function buildCartLines(
  cart: CartMap,
  menuItems: MenuItemForCart[]
): { lines: ResolvedCartLine[]; totalPrice: number } {
  const byId = new Map<number, MenuItemForCart>();
  for (const item of menuItems) {
    byId.set(item.id, item);
  }

  const lines: ResolvedCartLine[] = [];
  let totalPrice = 0;

  for (const [key, qty] of Object.entries(cart)) {
    const itemId = Number(key);
    const menuItem = byId.get(itemId);
    if (!menuItem || qty <= 0) continue;

    const lineTotal = menuItem.price * qty;
    totalPrice += lineTotal;
    lines.push({
      itemId,
      qty,
      name: menuItem.name,
      price: menuItem.price,
      lineTotal,
      isAvailable: menuItem.isAvailable ?? true,
    });
  }

  return { lines, totalPrice };
}