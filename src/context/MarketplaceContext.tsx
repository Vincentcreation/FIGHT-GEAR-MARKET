"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getProductById } from "@/data/catalog";
import { usePortal } from "@/context/PortalContext";
import { calcCommission, roundMoney } from "@/lib/money";
import {
  BROWSER_STORAGE_WARNING,
  restoreCart,
  restoreOrders,
  writeBrowserJson,
} from "@/lib/marketplace-storage";
import {
  COMMISSION_RATES,
  DEFAULT_COMMISSION_RATE,
  type CartItem,
  type Product,
  type SimulatedOrder,
} from "@/lib/types";

type CartLine = CartItem & {
  lineTotalUsd: number;
  unitPriceUsd: number;
  productName: string;
  variantLabel: string;
  stock: number;
};

type MarketplaceContextValue = {
  cart: CartItem[];
  unavailableCart: CartItem[];
  commissionRate: number;
  orders: SimulatedOrder[];
  hydrated: boolean;
  storageWarning: string | null;
  storageRecovered: boolean;
  itemCount: number;
  brandGroups: Array<{
    brandId: string;
    brandName: string;
    items: CartLine[];
    subtotalUsd: number;
  }>;
  cartSubtotalUsd: number;
  setCommissionRate: (rate: number) => void;
  addToCart: (
    productId: string,
    variantId: string,
    quantity?: number,
  ) => boolean;
  updateQuantity: (
    productId: string,
    variantId: string,
    quantity: number,
  ) => boolean;
  removeFromCart: (productId: string, variantId: string) => void;
  clearBrandFromCart: (brandId: string) => void;
  placeOrderForBrand: (input: {
    brandId: string;
    buyerName: string;
    destination: string;
  }) => SimulatedOrder | null;
  getOrder: (id: string) => SimulatedOrder | undefined;
};

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const {
    catalogProducts,
    mode,
    hydrated: catalogHydrated,
    brands: marketplaceBrands,
  } = usePortal();
  const cartKey = "fgm-" + mode + "-cart";
  const rateKey = "fgm-" + mode + "-commission-rate";
  const ordersKey = "fgm-" + mode + "-orders";
  const [cart, setCart] = useState<CartItem[]>([]);
  const latestCart = useRef<CartItem[]>([]);
  const storeCart = useCallback((next: CartItem[]) => {
    latestCart.current = next;
    setCart(next);
  }, []);
  const [commissionRate, setCommissionRateState] = useState(
    DEFAULT_COMMISSION_RATE,
  );
  const [orders, setOrders] = useState<SimulatedOrder[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [storageRecovered, setStorageRecovered] = useState(false);
  const persist = useCallback((key: string, value: unknown) => {
    if (!writeBrowserJson(key, value)) setStorageWarning(BROWSER_STORAGE_WARNING);
  }, []);

  const resolveProduct = useCallback(
    (productId: string): Product | undefined =>
      catalogProducts.find((product) => product.id === productId) ??
      (mode === "demo" ? getProductById(productId) : undefined),
    [catalogProducts, mode],
  );

  const resolveVariant = useCallback(
    (productId: string, variantId: string) =>
      resolveProduct(productId)?.variants.find(
        (variant) => variant.id === variantId,
      ),
    [resolveProduct],
  );

  useEffect(() => {
    try {
      const savedCart = restoreCart(window.localStorage.getItem(cartKey));
      const savedOrders = restoreOrders(window.localStorage.getItem(ordersKey));
      storeCart(savedCart.value);
      setOrders(savedOrders.value);
      setStorageRecovered(savedCart.recovered || savedOrders.recovered);
    } catch {
      setStorageWarning(BROWSER_STORAGE_WARNING);
    }
    const savedRate = readJson<number>(rateKey, DEFAULT_COMMISSION_RATE);
    setCommissionRateState(
      COMMISSION_RATES.includes(savedRate as (typeof COMMISSION_RATES)[number])
        ? savedRate
        : DEFAULT_COMMISSION_RATE,
    );
    setHydrated(true);
  }, [cartKey, rateKey, ordersKey, storeCart]);

  useEffect(() => {
    if (!hydrated) return;
    persist(cartKey, cart);
  }, [cart, hydrated, cartKey, persist]);

  useEffect(() => {
    if (!hydrated) return;
    persist(rateKey, commissionRate);
  }, [commissionRate, hydrated, rateKey, persist]);

  useEffect(() => {
    if (!hydrated) return;
    persist(ordersKey, orders);
  }, [orders, hydrated, ordersKey, persist]);

  const setCommissionRate = useCallback((rate: number) => {
    if (!COMMISSION_RATES.includes(rate as (typeof COMMISSION_RATES)[number]))
      return;
    setCommissionRateState(rate);
  }, []);

  const addToCart = useCallback(
    (productId: string, variantId: string, quantity = 1) => {
      const variant = resolveVariant(productId, variantId);
      const previous = latestCart.current;
      const existing = previous.find(
        (item) => item.productId === productId && item.variantId === variantId,
      );
      const total = (existing?.quantity ?? 0) + quantity;
      if (
        !variant ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        total > variant.stock
      )
        return false;
      storeCart(
        existing
          ? previous.map((item) =>
              item === existing ? { ...item, quantity: total } : item,
            )
          : [...previous, { productId, variantId, quantity }],
      );
      return true;
    },
    [resolveVariant, storeCart],
  );

  const updateQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      const variant = resolveVariant(productId, variantId);
      if (
        !variant ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > variant.stock
      )
        return false;
      storeCart(
        latestCart.current.map((item) =>
          item.productId === productId && item.variantId === variantId
            ? { ...item, quantity }
            : item,
        ),
      );
      return true;
    },
    [resolveVariant, storeCart],
  );

  const removeFromCart = useCallback(
    (productId: string, variantId: string) => {
      storeCart(
        latestCart.current.filter(
          (item) =>
            !(item.productId === productId && item.variantId === variantId),
        ),
      );
    },
    [storeCart],
  );

  const clearBrandFromCart = useCallback(
    (brandId: string) => {
      storeCart(
        latestCart.current.filter(
          (item) => resolveProduct(item.productId)?.brandId !== brandId,
        ),
      );
    },
    [resolveProduct, storeCart],
  );

  const brandGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        brandId: string;
        brandName: string;
        items: CartLine[];
        subtotalUsd: number;
      }
    >();

    for (const item of cart) {
      const product = resolveProduct(item.productId);
      const variant = resolveVariant(item.productId, item.variantId);
      const brand = marketplaceBrands.find(
        (entry) => entry.id === product?.brandId,
      );
      if (!product || !variant || !brand) continue;

      const lineTotalUsd = roundMoney(variant.priceUsd * item.quantity);
      const current = groups.get(brand.id) ?? {
        brandId: brand.id,
        brandName: brand.name,
        items: [],
        subtotalUsd: 0,
      };
      current.items.push({
        ...item,
        lineTotalUsd,
        unitPriceUsd: variant.priceUsd,
        productName: product.name,
        variantLabel: variant.label,
        stock: variant.stock,
      });
      current.subtotalUsd = roundMoney(current.subtotalUsd + lineTotalUsd);
      groups.set(brand.id, current);
    }

    return Array.from(groups.values()).sort((a, b) =>
      a.brandName.localeCompare(b.brandName),
    );
  }, [cart, resolveProduct, resolveVariant, marketplaceBrands]);

  const cartSubtotalUsd = useMemo(
    () =>
      roundMoney(
        brandGroups.reduce((sum, group) => sum + group.subtotalUsd, 0),
      ),
    [brandGroups],
  );

  const itemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const placeOrderForBrand = useCallback(
    ({
      brandId,
      buyerName,
      destination,
    }: {
      brandId: string;
      buyerName: string;
      destination: string;
    }) => {
      const group = brandGroups.find((entry) => entry.brandId === brandId);
      const brand = marketplaceBrands.find((entry) => entry.id === brandId);
      if (storageWarning || !group || !brand || group.items.length === 0) return null;
      if (
        group.items.some(
          (item) =>
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > item.stock ||
            !latestCart.current.some(
              (current) =>
                current.productId === item.productId &&
                current.variantId === item.variantId &&
                current.quantity === item.quantity,
            ),
        )
      )
        return null;

      const { commissionUsd, sellerPayoutUsd } = calcCommission(
        group.subtotalUsd,
        commissionRate,
      );
      const shippingUsd = 18;

      const order: SimulatedOrder = {
        id: `DEMO-${Date.now().toString(36).toUpperCase()}`,
        createdAt: new Date().toISOString(),
        brandId: brand.id,
        brandName: brand.name,
        items: group.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          unitPriceUsd: item.unitPriceUsd,
          lineTotalUsd: item.lineTotalUsd,
        })),
        itemsSubtotalUsd: group.subtotalUsd,
        shippingUsd,
        commissionRate,
        commissionUsd,
        sellerPayoutUsd,
        buyerName: buyerName.trim() || "Demo Buyer",
        destination: destination.trim() || "Canada",
        status: "simulated",
      };

      setOrders((prev) => [order, ...prev]);
      clearBrandFromCart(brandId);
      return order;
    },
    [brandGroups, clearBrandFromCart, commissionRate, marketplaceBrands, storageWarning],
  );

  const getOrder = useCallback(
    (id: string) => orders.find((order) => order.id === id),
    [orders],
  );

  const value: MarketplaceContextValue = {
    cart,
    unavailableCart: cart.filter(
      (item) =>
        !resolveProduct(item.productId) ||
        !resolveVariant(item.productId, item.variantId),
    ),
    commissionRate,
    orders,
    hydrated: hydrated && catalogHydrated,
    storageWarning,
    storageRecovered,
    itemCount,
    brandGroups,
    cartSubtotalUsd,
    setCommissionRate,
    addToCart,
    updateQuantity,
    removeFromCart,
    clearBrandFromCart,
    placeOrderForBrand,
    getOrder,
  };

  return (
    <MarketplaceContext.Provider value={value}>
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error("useMarketplace must be used within MarketplaceProvider");
  }
  return context;
}
