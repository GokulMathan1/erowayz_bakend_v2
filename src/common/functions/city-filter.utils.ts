import { Prisma } from '@prisma/client';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(val: string): boolean {
  return UUID_REGEX.test(val);
}

/**
 * Builds a Prisma filter on ShopCity matching either by UUID ID or name/tamilName (case-insensitive)
 */
export function buildShopCityWhereFilter(
  city?: string,
  shopCityId?: string,
): Prisma.ShopCityWhereInput | undefined {
  const target = shopCityId || city;
  if (!target) return undefined;

  if (isUuid(target)) {
    return { id: target };
  }

  return {
    OR: [
      { id: target },
      { name: { contains: target, mode: 'insensitive' } },
      { tamilName: { contains: target, mode: 'insensitive' } },
    ],
  };
}

/**
 * Builds a Prisma filter on ShopInfo for city matching
 */
export function buildShopInfoCityFilter(
  city?: string,
  shopCityId?: string,
): Prisma.ShopInfoWhereInput | undefined {
  const target = shopCityId || city;
  if (!target) return undefined;

  if (isUuid(target)) {
    return { shopCityId: target };
  }

  return {
    shopCity: {
      OR: [
        { id: target },
        { name: { contains: target, mode: 'insensitive' } },
        { tamilName: { contains: target, mode: 'insensitive' } },
      ],
    },
  };
}
