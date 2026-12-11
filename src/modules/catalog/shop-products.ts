export const SHOP_PRODUCT_TYPES = ['DIAMONDS', 'HEARTS', 'GEMS', 'XP', 'LESSON_FREE_TIME'] as const;

export type ShopProductType = (typeof SHOP_PRODUCT_TYPES)[number];

export interface ShopProduct {
  id: string;
  name: string;
  description: string;
  productType: ShopProductType;
  amount: number;
  priceUsd: number;
  active: boolean;
  sortOrder: number;
}

export function defaultShopProducts(): ShopProduct[] {
  return [
    {
      id: 'shop-diamonds-50',
      name: '50 Diamonds',
      description: 'Diamonds for questions.',
      productType: 'DIAMONDS',
      amount: 50,
      priceUsd: 1.99,
      active: true,
      sortOrder: 1,
    },
    {
      id: 'shop-hearts-5',
      name: '5 Hearts',
      description: 'Hearts added to your balance.',
      productType: 'HEARTS',
      amount: 5,
      priceUsd: 0.99,
      active: true,
      sortOrder: 2,
    },
    {
      id: 'shop-gems-100',
      name: '100 Gems',
      description: 'Gems for questions and refills.',
      productType: 'GEMS',
      amount: 100,
      priceUsd: 1.99,
      active: true,
      sortOrder: 3,
    },
    {
      id: 'shop-xp-100',
      name: '100 XP',
      description: 'XP added to today.',
      productType: 'XP',
      amount: 100,
      priceUsd: 0.99,
      active: true,
      sortOrder: 4,
    },
    {
      id: 'shop-lesson-30',
      name: '30 minute lesson free time',
      description: 'Choose one lesson and do it without spending Gems for this time.',
      productType: 'LESSON_FREE_TIME',
      amount: 30,
      priceUsd: 1.49,
      active: true,
      sortOrder: 5,
    },
  ];
}

export function normalizeShopProducts(value: unknown): ShopProduct[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      const row = item as Record<string, unknown>;
      const productType = String(row.productType ?? '');
      if (!SHOP_PRODUCT_TYPES.includes(productType as ShopProductType)) return null;
      const name = String(row.name ?? '').trim();
      if (!name) return null;
      return {
        id: String(row.id ?? `shop-${index + 1}`).trim() || `shop-${index + 1}`,
        name,
        description: String(row.description ?? '').trim(),
        productType: productType as ShopProductType,
        amount: Math.max(1, Math.round(Number(row.amount ?? 1))),
        priceUsd: Math.max(0, Math.round(Number(row.priceUsd ?? 0) * 100) / 100),
        active: row.active !== false,
        sortOrder: Math.max(0, Math.round(Number(row.sortOrder ?? index + 1))),
      };
    })
    .filter((item): item is ShopProduct => Boolean(item))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
