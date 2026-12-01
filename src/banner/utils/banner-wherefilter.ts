import { BadRequestException } from '@nestjs/common';
import {
  Banner,
  BannerStatus,
  BannerType,
  OfferType,
  Prisma,
  Role,
} from '@prisma/client';
import { KeywordService } from 'src/keyword/keyword.service';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  buildShopInfoCityFilter,
  isUuid,
} from 'src/common/functions/city-filter.utils';
import { BannerOfferRange, resolveOfferFilter } from './offer-chips.utils';

export async function buildBannerWhereFilter({
  name,
  status,
  vendorId,
  inDateRange,
  bannerType,
  shopName,
  keywordId,
  keywordService,
  latitude,
  longitude,
  prisma,
  limit = 50,
  offset = 0,
  userRole,
  city,
  shopCityId,
  offerRange,
  offerType,
  minOfferValue,
  maxOfferValue,
}: {
  name?: string;
  status?: BannerStatus | 'ALL';
  vendorId?: string;
  inDateRange?: boolean;
  bannerType: BannerType;
  shopName?: string;
  keywordId?: string;
  keywordService: KeywordService;
  latitude?: number;
  longitude?: number;
  prisma: PrismaService;
  limit?: number;
  offset?: number;
  userRole?: Role;
  city?: string;
  shopCityId?: string;
  offerRange?: BannerOfferRange;
  offerType?: OfferType;
  minOfferValue?: number;
  maxOfferValue?: number;
}): Promise<Prisma.BannerWhereInput> {
  const currentDate = new Date();
  const where: Prisma.BannerWhereInput = {
    bannerType,
    ...(userRole !== 'VENDOR' && userRole !== 'STAFF'
      ? {
          vendor: {
            vendorSubscription: {
              some: {
                endDate: {
                  gte: currentDate,
                },
                isActive: true,
              },
            },
          },
        }
      : {}),
  };

  // Basic filters
  if (name) {
    where.name = { contains: name, mode: 'insensitive' };
  }

  if (vendorId) {
    where.vendorId = vendorId;
  }

  if (status && status !== 'ALL') {
    where.status = status;
  }

  if (inDateRange) {
    where.startDateTime = { lte: currentDate };
    where.endDateTime = { gte: currentDate };
  }

  const resolvedOffer = resolveOfferFilter({
    offerRange,
    offerType,
    minOfferValue,
    maxOfferValue,
  });

  if (resolvedOffer.offerType) {
    where.offerType = resolvedOffer.offerType;
  }
  if (
    resolvedOffer.minOfferValue !== undefined ||
    resolvedOffer.maxOfferValue !== undefined
  ) {
    where.offerValue = {
      ...(resolvedOffer.minOfferValue !== undefined
        ? { gte: resolvedOffer.minOfferValue }
        : {}),
      ...(resolvedOffer.maxOfferValue !== undefined
        ? { lte: resolvedOffer.maxOfferValue }
        : {}),
    };
  }

  if (shopName) {
    where.vendor = {
      ...(userRole !== 'VENDOR' && userRole !== 'STAFF'
        ? {
            vendorSubscription: {
              some: {
                endDate: {
                  gte: currentDate,
                },
                isActive: true,
              },
            },
          }
        : {}),
      shopInfo: {
        name: {
          contains: shopName,
          mode: 'insensitive',
        },
      },
    };
  }

  if (keywordId && keywordId.length > 0) {
    const keyword = await keywordService.findKeyWordById(keywordId);
    if (!keyword) {
      throw new BadRequestException('Keyword is invalid');
    }

    where.keyWordBanner = {
      some: {
        keywordId,
      },
    };
  }

  // Geo filtering like buildVendorWhereFilter
  if (latitude && longitude) {
    const filters: Prisma.Sql[] = [];

    if (city || shopCityId) {
      const targetCity = shopCityId || city;
      if (isUuid(targetCity!)) {
        filters.push(Prisma.sql`si."shopCityId" = ${targetCity}`);
      } else {
        filters.push(
          Prisma.sql`(LOWER(sc.name) LIKE LOWER(${`%${targetCity}%`}) OR LOWER(sc."tamilName") LIKE LOWER(${`%${targetCity}%`}))`,
        );
      }
    }

    if (vendorId) {
      filters.push(Prisma.sql`b."vendorId" = ${vendorId}`);
    }
    if (status && status !== 'ALL') {
      filters.push(Prisma.sql`b.status = ${status}::"BannerStatus"`);
    }
    if (bannerType) {
      filters.push(Prisma.sql`b."bannerType" = ${bannerType}::"BannerType"`);
    }
    if (shopName) {
      filters.push(Prisma.sql`LOWER(si.name) LIKE LOWER(${`%${shopName}%`})`);
    }
    if (keywordId) {
      filters.push(Prisma.sql`kb."keywordId" = ${keywordId}`);
    }
    if (resolvedOffer.offerType) {
      filters.push(
        Prisma.sql`b."offerType" = ${resolvedOffer.offerType}::"OfferType"`,
      );
    }
    if (resolvedOffer.minOfferValue !== undefined) {
      filters.push(
        Prisma.sql`b."offerValue" >= ${resolvedOffer.minOfferValue}`,
      );
    }
    if (resolvedOffer.maxOfferValue !== undefined) {
      filters.push(
        Prisma.sql`b."offerValue" <= ${resolvedOffer.maxOfferValue}`,
      );
    }

    const rawBanners = await prisma.$queryRaw<
      { bannerId: string }[]
    >(Prisma.sql`
      SELECT b.id AS "bannerId"
      FROM "Banner" b
      JOIN "Vendor" v ON v.id = b."vendorId"
      JOIN "ShopInfo" si ON si."vendorId" = v.id
      LEFT JOIN "ShopCity" sc ON sc.id = si."shopCityId"
      LEFT JOIN "KeywordBanner" kb ON kb."bannerId" = b.id
      WHERE si."location" IS NOT NULL
        AND ST_DWithin(
          si."location",
          ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography,
          5000
        )
        ${filters.length ? Prisma.sql`AND ${Prisma.join(filters, ' AND ')}` : Prisma.sql``}
      ORDER BY ST_Distance(
        si."location",
        ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography
      ) ASC
      LIMIT ${limit} OFFSET ${offset};
    `);

    const bannerIds = rawBanners.map((b) => b.bannerId);

    if (bannerIds.length === 0) {
      where.id = { in: [''] }; // no matches
    } else {
      where.id = { in: bannerIds };
    }
  }

  const cityFilter = buildShopInfoCityFilter(city, shopCityId);
  if (cityFilter) {
    const existingVendor = (where.vendor as Prisma.VendorWhereInput) || {};
    const existingShopInfo =
      (existingVendor.shopInfo as Prisma.ShopInfoWhereInput) || {};
    where.vendor = {
      ...existingVendor,
      shopInfo: {
        ...existingShopInfo,
        ...cityFilter,
      },
    };
  }

  return where;
}

export async function getBannerVendorsAvgRating({
  banners,
  prisma,
}: {
  banners: Banner[];
  prisma: PrismaService;
}) {
  const vendorIds = banners.map((b) => b.vendorId);

  if (vendorIds.length === 0) {
    return banners.map((banner) => ({
      ...banner,
      vendorAvgRating: null,
    }));
  }

  // Modern VendorRating (5-parameter breakdown overallRating)
  const vendorRatings = await prisma.vendorRating.groupBy({
    by: ['vendorId'],
    where: {
      vendorId: {
        in: vendorIds,
      },
      overallRating: {
        not: null,
      },
    },
    _avg: {
      overallRating: true,
    },
    _count: {
      _all: true,
    },
  });

  // Legacy Review fallback
  const legacyRatings = await prisma.review.groupBy({
    by: ['vendorId'],
    where: {
      vendorId: {
        in: vendorIds,
      },
      rating: {
        not: null,
      },
    },
    _avg: {
      rating: true,
    },
    _count: {
      _all: true,
    },
  });

  const vendorRatingsMap: Record<string, number | null> = {};

  for (const r of legacyRatings) {
    if (r.vendorId) {
      vendorRatingsMap[r.vendorId] = r._avg.rating
        ? Number(r._avg.rating.toFixed(1))
        : null;
    }
  }

  for (const vr of vendorRatings) {
    if (vr.vendorId) {
      vendorRatingsMap[vr.vendorId] = vr._avg.overallRating
        ? Number(vr._avg.overallRating.toFixed(1))
        : null;
    }
  }

  // Attach avgRating and overallRating to each banner
  const bannersWithRating = banners.map((banner) => {
    const score = banner.vendorId
      ? (vendorRatingsMap[banner.vendorId] ?? null)
      : null;
    return {
      ...banner,
      vendorAvgRating: score,
      vendorOverallRating: score,
    };
  });

  return bannersWithRating;
}
