import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { GetAdminFoodPreferenceQueryDto } from '../dto/get-admin-food-preference-query.dto';
import { GetVendorFoodPreferenceQueryDto } from '../dto/get-vendor-food-preference-query.dto';

/**
 * Builds the Prisma where clause for Admin food preference listings.
 */
export function buildAdminFoodPreferenceWhereFilter({
  query,
}: {
  query: GetAdminFoodPreferenceQueryDto;
}): Prisma.FoodPreferenceWhereInput {
  const { subCategoryId, isActive, search } = query;
  const where: Prisma.FoodPreferenceWhereInput = {};

  if (subCategoryId) {
    where.subCategories = {
      some: { subCategoryId },
    };
  }

  if (isActive !== undefined) {
    where.isActive = isActive === 'true' || isActive === '1';
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { nameTamil: { contains: search, mode: 'insensitive' } },
    ];
  }

  return where;
}

/**
 * Builds the Prisma where clause for Vendor per-item food preference listings.
 * Always restricts to Admin-active preferences and supports search, subCategory, and item isEnabled filters.
 */
export function buildVendorFoodPreferenceWhereFilter({
  itemId,
  subCategoryId: resolvedSubCategoryId,
  query,
}: {
  itemId?: string;
  subCategoryId?: string;
  query: GetVendorFoodPreferenceQueryDto;
}): Prisma.FoodPreferenceWhereInput {
  const { subCategoryId, isEnabled, search } = query;
  const targetSubCategoryId = subCategoryId ?? resolvedSubCategoryId;
  const where: Prisma.FoodPreferenceWhereInput = {
    isActive: true,
  };

  if (targetSubCategoryId) {
    where.subCategories = {
      some: { subCategoryId: targetSubCategoryId },
    };
  }

  if (isEnabled !== undefined && itemId) {
    const wantEnabled = isEnabled === 'true' || isEnabled === '1';
    where.itemPreferences = wantEnabled
      ? { some: { itemId } }
      : { none: { itemId } };
  }

  if (search && search.trim().length > 0) {
    const trimmed = search.trim();
    where.OR = [
      { name: { contains: trimmed, mode: 'insensitive' } },
      { nameTamil: { contains: trimmed, mode: 'insensitive' } },
    ];
  }

  return where;
}

/**
 * Validates customer cart ownership and extracts vendorId & deduplicated SubCategory IDs.
 */
export async function fetchCustomerCartWithSubCategories({
  prisma,
  userId,
  cartId,
}: {
  prisma: PrismaService;
  userId: string;
  cartId?: string;
}) {
  const cartInclude = {
    cartItem: {
      select: {
        id: true,
        itemId: true,
        item: {
          select: { subCategoryId: true },
        },
      },
    },
    cartBanner: {
      select: {
        banner: {
          select: {
            bannerItems: {
              select: {
                itemId: true,
                item: {
                  select: { subCategoryId: true },
                },
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.CartInclude;

  const cart = cartId
    ? await prisma.cart.findFirst({
        where: { id: cartId, userId },
        include: cartInclude,
      })
    : await prisma.cart.findFirst({
        where: { userId },
        include: cartInclude,
      });

  if (!cart) {
    if (cartId) {
      throw new NotFoundException(
        'Cart not found or does not belong to the authenticated user',
      );
    }
    return {
      cart: null,
      vendorId: null as string | null,
      uniqueSubCategoryIds: [] as string[],
      uniqueItemIds: [] as string[],
    };
  }

  const itemSubCategoryIds = cart.cartItem.map((ci) => ci.item.subCategoryId);
  const bannerItemSubCategoryIds = (cart.cartBanner || []).flatMap((cb) =>
    (cb.banner?.bannerItems || []).map((bi) => bi.item?.subCategoryId),
  );

  const uniqueSubCategoryIds = [
    ...new Set(
      [...itemSubCategoryIds, ...bannerItemSubCategoryIds].filter(
        Boolean,
      ) as string[],
    ),
  ];

  const uniqueItemIds = [
    ...new Set([
      ...cart.cartItem.map((ci) => ci.itemId),
      ...(cart.cartBanner || []).flatMap((cb) =>
        (cb.banner?.bannerItems || []).map((bi) => bi.itemId),
      ),
    ]),
  ];

  return {
    cart,
    vendorId: cart.vendorId,
    uniqueSubCategoryIds,
    uniqueItemIds,
  };
}

/**
 * Fetches paginated active food preferences matching item IDs & SubCategory IDs
 * that are explicitly enabled per item by the vendor.
 */
export async function fetchPaginatedFoodPreferencesForSubCategories({
  prisma,
  uniqueItemIds,
  uniqueSubCategoryIds,
  offset,
  limit,
}: {
  prisma: PrismaService;
  uniqueItemIds: string[];
  uniqueSubCategoryIds: string[];
  offset: number;
  limit: number;
}) {
  const where: Prisma.FoodPreferenceWhereInput = {
    isActive: true,
    itemPreferences: {
      some: {
        itemId: { in: uniqueItemIds },
      },
    },
    subCategories: {
      some: {
        subCategoryId: { in: uniqueSubCategoryIds },
      },
    },
  };

  const [totalCount, preferences] = await Promise.all([
    prisma.foodPreference.count({ where }),
    prisma.foodPreference.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        nameTamil: true,
        itemPreferences: {
          where: { itemId: { in: uniqueItemIds } },
          select: { itemId: true },
        },
        subCategories: {
          select: {
            subCategoryId: true,
            subCategory: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
  ]);

  return { totalCount, preferences };
}
