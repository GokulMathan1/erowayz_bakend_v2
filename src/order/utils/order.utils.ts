import { BadRequestException } from '@nestjs/common';
import {
  Banner,
  Item,
  OfferType,
  OrderStatus,
  PaymentMethod,
  ProductStatus,
  Role,
  ShopInfo,
  Staff,
  User,
  Vendor,
} from '@prisma/client';
import { CartItemWithItem } from 'src/cart/utils/cartItem_raw_types.utils';
import * as _ from 'lodash';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';
import { capitalize } from 'src/common/functions/utils';
import { PrismaService } from 'src/prisma/prisma.service';
import { calculateBannerPrices } from 'src/cart/cart.service';

export const ORDER_BANNERS_INLINE_INCLUDE = {
  include: {
    banner: {
      select: {
        id: true,
        name: true,
        nameTamil: true,
        bannerType: true,
        fgImageRef: true,
        bgImageRef: true,
      },
    },
    orderBannerItems: {
      include: {
        item: {
          include: {
            itemImage: true,
            productUnit: true,
          },
        },
      },
    },
    orderBannerVendorServiceOption: {
      include: {
        vendorServiceOption: {
          include: {
            serviceOption: true,
          },
        },
      },
    },
  },
};

export interface OrderCartItemInput {
  itemId: string;
  quantity: number;
  item: {
    price: number;
    discountPrice?: number | null;
  };
  cartItemVendorServiceOption?: Array<{
    vendorServiceOptionId?: string | null;
  }>;
}

export interface OrderBannerItemInput {
  itemId: string;
  quantity: number;
  item?: {
    name?: string | null;
    price: number;
    discountPrice?: number | null;
  } | null;
}

export interface OrderCartBannerInput {
  bannerId: string;
  quantity: number;
  banner: {
    name: string;
    offerType: OfferType;
    offerValue: number;
    originalPricePerUnit?: number | null;
    fgImageRef?: string | null;
    bgImageRef?: string | null;
    bannerItems?: OrderBannerItemInput[];
  };
  cartBannerVendorServiceOption?: Array<{
    vendorServiceOptionId?: string | null;
  }>;
}

export function buildRegularOrderItemsData({
  cartItems,
}: {
  cartItems: OrderCartItemInput[];
}) {
  const itemMap = new Map<
    string,
    {
      itemId: string;
      quantity: number;
      price: number;
      discountPrice?: number | null;
      serviceOptionIds: Set<string>;
    }
  >();

  for (const ci of cartItems) {
    const existing = itemMap.get(ci.itemId) || {
      itemId: ci.itemId,
      quantity: 0,
      price: ci.item.price,
      discountPrice: ci.item.discountPrice,
      serviceOptionIds: new Set<string>(),
    };
    existing.quantity += ci.quantity;
    if (ci.cartItemVendorServiceOption) {
      for (const so of ci.cartItemVendorServiceOption) {
        if (so.vendorServiceOptionId) {
          existing.serviceOptionIds.add(so.vendorServiceOptionId);
        }
      }
    }
    itemMap.set(ci.itemId, existing);
  }

  return Array.from(itemMap.values()).map((item) => ({
    itemId: item.itemId,
    quantity: item.quantity,
    price: item.price,
    discountPrice: item.discountPrice,
    orderItemVendorServiceOption: {
      create: Array.from(item.serviceOptionIds).map((vsoId) => ({
        vendorServiceOptionId: vsoId,
      })),
    },
  }));
}

export function buildOrderBannersData({
  cartBanners,
}: {
  cartBanners: OrderCartBannerInput[];
}) {
  return (cartBanners || []).map((cb) => {
    const prices = calculateBannerPrices(cb.banner);
    const unitDiscount = Math.max(
      0,
      prices.originalPrice - prices.discountedPrice,
    );
    const totalDiscount = unitDiscount * cb.quantity;

    const bannerItemsCreate = (cb.banner?.bannerItems || []).map((bi) => ({
      itemId: bi.itemId ?? null,
      itemName: bi.item?.name || 'Combo Item',
      quantity: bi.quantity,
      price: bi.item?.price ?? 0,
      discountPrice: bi.item?.discountPrice ?? null,
    }));

    const serviceOptionsCreate = (cb.cartBannerVendorServiceOption || [])
      .map((so) => ({
        vendorServiceOptionId: so.vendorServiceOptionId ?? '',
      }))
      .filter((so) => Boolean(so.vendorServiceOptionId));

    return {
      bannerId: cb.bannerId,
      bannerName: cb.banner.name,
      quantity: cb.quantity,
      originalPrice: prices.originalPrice,
      price: prices.discountedPrice,
      discountApplied: totalDiscount,
      offerType: cb.banner.offerType ?? null,
      offerValue: cb.banner.offerValue ?? null,
      fgImageRef: cb.banner.fgImageRef ?? null,
      bgImageRef: cb.banner.bgImageRef ?? null,
      orderBannerItems: {
        create: bannerItemsCreate,
      },
      ...(serviceOptionsCreate.length > 0 && {
        orderBannerVendorServiceOption: {
          create: serviceOptionsCreate,
        },
      }),
    };
  });
}

export function getTotalAndDiscountForItem(item: Item, totalQty: number) {
  const totalAmount = totalQty * item.price;
  const discountedAmount = item.discountPrice
    ? totalQty * item.discountPrice
    : totalAmount;

  return { discountedAmount, totalAmount };
}

export function getBestPrice({
  totalAmount,
  discountedAmount,
  banner,
}: {
  totalAmount: number;
  discountedAmount: number;
  banner?: Banner | null;
}) {
  let finalPrice = discountedAmount;

  if (banner) {
    if (banner.offerType === OfferType.FLAT) {
      finalPrice = totalAmount - banner.offerValue;
    } else if (banner.offerType === OfferType.PERCENTAGE) {
      finalPrice = totalAmount - (banner.offerValue / 100) * totalAmount;
    }
  }

  return finalPrice;
}

export function handleVendorForOrder({
  vendor,
}: {
  vendor: Vendor & {
    shopInfo: ShopInfo | null;
    User: User;
  };
}) {
  if (!vendor.shopInfo || !vendor.shopInfo.isShopOpen) {
    throw new BadRequestException(
      `Apologies for the inconvenience. ${
        vendor.shopInfo?.name ?? 'Shop'
      } is currently Closed`,
    );
  }

  if (!vendor.User.status) {
    throw new BadRequestException(
      `Apologies for the inconvenience. ${vendor.shopInfo?.name} is currently inactive`,
    );
  }
}

export const validatePreferredPaymentType = async ({
  preferredPaymentType,
  vendorId,
  vendorSubscriptionService,
}: {
  preferredPaymentType: PaymentMethod;
  vendorId: string;
  vendorSubscriptionService: VendorSubscriptionService;
}) => {
  const currentSubscription =
    await vendorSubscriptionService.checkCurrentVendorSubscriptionForPlanFeatures(
      { vendorId },
    );

  const planFeatures = currentSubscription.planFeatures as Record<string, any>;
  const paymentModes = planFeatures['paymentModes'] as
    | PaymentMethod[]
    | undefined;
  if (!paymentModes) {
    throw new BadRequestException('Currently vendor is not accepting orders');
  } else if (!paymentModes.includes(preferredPaymentType)) {
    throw new BadRequestException(
      `Currently vendor is not accepting ${capitalize(preferredPaymentType.toString())} mode of payment`,
    );
  }
};

export function handleItemVerification({
  item,
  totalQty,
}: {
  item: Item;
  totalQty: number;
}) {
  if (item.remainingQty < totalQty) {
    throw new BadRequestException(
      `Apologies, the requested quantity (${totalQty}) exceeds the available stock (${item.remainingQty}). Please adjust your Quantity.`,
    );
  }

  if (item.productstatus !== ProductStatus.AVAILABLE) {
    throw new BadRequestException(
      `Sorry for inconvenience, ${item.name} is Unavailable`,
    );
  }
}

export function extractUserAndVendorId(
  user: User & { vendor?: Vendor; staff?: Staff },
) {
  const role = user.role;
  const userId = user.id;
  let vendorId: string | undefined = undefined;

  switch (role) {
    case Role.CUSTOMER:
      break;
    case Role.VENDOR:
      vendorId = user.vendor!.id;
      break;
    case Role.STAFF:
      vendorId = user.staff!.vendorId;
      break;
    default:
      throw new BadRequestException(
        `You don't have permission to change the Status`,
      );
  }

  return { userId, vendorId };
}

export function checkValidStatus({
  userRole,
  currentStatus,
  newStatus,
  statusFlowMap,
}: {
  userRole: Role;
  currentStatus: OrderStatus;
  newStatus: OrderStatus;
  statusFlowMap: Record<OrderStatus, OrderStatus[]>;
}) {
  if (newStatus === currentStatus) {
    throw new BadRequestException(`Order is already ${newStatus}`);
  }
  if (userRole === Role.CUSTOMER) {
    if (newStatus !== 'CANCELLED') {
      throw new BadRequestException('Customers can only cancel the order');
    }
    if (currentStatus !== 'PENDING') {
      throw new BadRequestException('You can only cancel pending orders');
    }
  } else {
    const allowedStatuses = statusFlowMap[currentStatus];
    if (!allowedStatuses.includes(newStatus)) {
      throw new BadRequestException(
        `Cannot change status from ${currentStatus} to ${newStatus}`,
      );
    }
  }
}

export function groupedItem(cartItems: CartItemWithItem[]) {
  const grouped = _.groupBy(
    cartItems,
    (item) => `${item.cartId}_${item.itemId}`,
  );

  const orderItemsData = Object.values(grouped).map((group) => {
    const [baseItem] = group;

    return {
      itemId: baseItem.itemId,
      quantity: baseItem.quantity,
      price: baseItem.price,
      discountPrice: baseItem.discountPrice,
      orderItemVendorServiceOption: {
        create: group.map((item) => ({
          vendorServiceOptionId: item.vendorServiceOptionId,
        })),
      },
    };
  });

  return orderItemsData;
}

export function buildCombinedOrderItemsData({
  cartItems,
  cartBanners,
}: {
  cartItems: Array<
    OrderCartItemInput & {
      instruction?: string | null;
      cartItemFoodPreferences?: Array<{ foodPreferenceId: string }>;
    }
  >;
  cartBanners: Array<
    OrderCartBannerInput & {
      cartBannerItemFoodPreferences?: Array<{
        itemId: string;
        foodPreferenceId: string;
      }>;
    }
  >;
}) {
  const itemMap = new Map<
    string,
    {
      itemId: string;
      quantity: number;
      price: number;
      discountPrice?: number | null;
      instruction?: string | null;
      serviceOptionIds: Set<string>;
      foodPreferenceIds: Set<string>;
    }
  >();

  for (const ci of cartItems) {
    const existing = itemMap.get(ci.itemId) || {
      itemId: ci.itemId,
      quantity: 0,
      price: ci.item.price,
      discountPrice: ci.item.discountPrice,
      instruction: ci.instruction ?? null,
      serviceOptionIds: new Set<string>(),
      foodPreferenceIds: new Set<string>(),
    };
    existing.quantity += ci.quantity;
    if (ci.instruction && !existing.instruction) {
      existing.instruction = ci.instruction;
    }
    if (ci.cartItemVendorServiceOption) {
      for (const so of ci.cartItemVendorServiceOption) {
        if (so.vendorServiceOptionId) {
          existing.serviceOptionIds.add(so.vendorServiceOptionId);
        }
      }
    }
    if (ci.cartItemFoodPreferences) {
      for (const fp of ci.cartItemFoodPreferences) {
        if (fp.foodPreferenceId) {
          existing.foodPreferenceIds.add(fp.foodPreferenceId);
        }
      }
    }
    itemMap.set(ci.itemId, existing);
  }

  for (const cb of cartBanners) {
    if (cb.banner?.bannerItems) {
      for (const bi of cb.banner.bannerItems) {
        if (!bi.item) continue;
        const existing = itemMap.get(bi.itemId) || {
          itemId: bi.itemId,
          quantity: 0,
          price: bi.item.price,
          discountPrice: bi.item.discountPrice,
          instruction: null,
          serviceOptionIds: new Set<string>(),
          foodPreferenceIds: new Set<string>(),
        };
        existing.quantity += cb.quantity * bi.quantity;
        if (cb.cartBannerVendorServiceOption) {
          for (const so of cb.cartBannerVendorServiceOption) {
            if (so.vendorServiceOptionId) {
              existing.serviceOptionIds.add(so.vendorServiceOptionId);
            }
          }
        }
        if (cb.cartBannerItemFoodPreferences) {
          for (const fp of cb.cartBannerItemFoodPreferences) {
            if (fp.itemId === bi.itemId && fp.foodPreferenceId) {
              existing.foodPreferenceIds.add(fp.foodPreferenceId);
            }
          }
        }
        itemMap.set(bi.itemId, existing);
      }
    }
  }

  return Array.from(itemMap.values()).map((item) => ({
    itemId: item.itemId,
    quantity: item.quantity,
    price: item.price,
    discountPrice: item.discountPrice,
    ...(item.instruction ? { instruction: item.instruction } : {}),
    orderItemVendorServiceOption: {
      create: Array.from(item.serviceOptionIds).map((vsoId) => ({
        vendorServiceOptionId: vsoId,
      })),
    },
    ...(item.foodPreferenceIds.size > 0
      ? {
          orderItemFoodPreferences: {
            create: Array.from(item.foodPreferenceIds).map((fpId) => ({
              foodPreferenceId: fpId,
            })),
          },
        }
      : {}),
  }));
}

export async function validateOrderFoodPreferences({
  prisma,
  itemId,
  foodPreferenceIds,
}: {
  prisma: PrismaService;
  itemId?: string;
  foodPreferenceIds?: string[];
}): Promise<string[]> {
  if (!foodPreferenceIds || foodPreferenceIds.length === 0 || !itemId) {
    return [];
  }

  const uniqueIds = [...new Set(foodPreferenceIds)];
  const maxAllowed = Number(process.env.MAX_FOOD_PREFERENCES_PER_ORDER) || 3;

  if (uniqueIds.length > maxAllowed) {
    throw new BadRequestException(
      `You can select at most ${maxAllowed} food preferences per item`,
    );
  }

  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { subCategoryId: true },
  });
  if (!item) return [];

  const validPreferences = await prisma.foodPreference.findMany({
    where: {
      id: { in: uniqueIds },
      isActive: true,
      itemPreferences: {
        some: { itemId },
      },
      subCategories: {
        some: { subCategoryId: item.subCategoryId },
      },
    },
    select: { id: true },
  });

  return validPreferences.map((p) => p.id);
}
