import { Prisma, Vendor } from '@prisma/client';
import {
  GetVendorQueryDto,
  ShopStatusBooleanMap,
  UserStatusBooleanMap,
} from '../dto/get-vendor-query.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  buildShopInfoCityFilter,
  isUuid,
} from 'src/common/functions/city-filter.utils';

export async function buildVendorWhereFilter({
  query,
  limit,
  offset,
  prisma,
}: {
  query: GetVendorQueryDto;
  limit: number;
  offset: number;
  prisma: PrismaService;
}) {
  const where: Prisma.VendorWhereInput = {};

  const {
    vendorCategoryType,
    vendorName,
    vendorStatus,
    vendorTypeId,
    shopStatus,
    keywordId,
    latitude,
    longitude,
    serviceOptionId,
    vendorId,
    city,
    shopCityId,
  } = query;

  if (latitude && longitude) {
    const filters: Prisma.Sql[] = [];

    if (city || shopCityId) {
      const targetCity = shopCityId || city;
      if (isUuid(targetCity!)) {
        filters.push(Prisma.sql`s."shopCityId" = ${targetCity}`);
      } else {
        filters.push(
          Prisma.sql`(LOWER(sc.name) LIKE LOWER(${`%${targetCity}%`}) OR LOWER(sc."tamilName") LIKE LOWER(${`%${targetCity}%`}))`,
        );
      }
    }

    if (vendorTypeId) {
      filters.push(Prisma.sql`vt.id = ${vendorTypeId}`);
    }
    if (vendorCategoryType) {
      filters.push(
        Prisma.sql`vt.type = ${vendorCategoryType}::"VendorCategoryType"`,
      );
    }
    if (vendorName) {
      filters.push(Prisma.sql`LOWER(u.name) LIKE LOWER(${`%${vendorName}%`})`);
    }
    if (vendorStatus) {
      filters.push(
        Prisma.sql`u.status = ${UserStatusBooleanMap[vendorStatus]}`,
      );
    }
    if (shopStatus) {
      filters.push(
        Prisma.sql`s."isShopOpen" = ${ShopStatusBooleanMap[shopStatus]}`,
      );
    }
    if (keywordId) {
      filters.push(Prisma.sql`svk."keywordId" = ${keywordId}`);
    }
    if (serviceOptionId) {
      filters.push(Prisma.sql`vso."serviceOptionId" = ${serviceOptionId}`);
    }
    if (vendorId) {
      filters.push(Prisma.sql`v.id = ${vendorId}`);
    }

    const rawVendors = await prisma.$queryRaw<
      { vendorId: string }[]
    >(Prisma.sql`
  SELECT s."vendorId"
  FROM "ShopInfo" s
  JOIN "Vendor" v ON v.id = s."vendorId"
  JOIN "User" u ON u.id = v."userId"
  LEFT JOIN "VendorServiceOption" vso ON vso."vendorId" = s."vendorId"
  LEFT JOIN "VendorType" vt ON vt.id = v."vendorTypeId"
  LEFT JOIN "ServiceVendorKeyword" svk ON svk."vendorId" = v.id
  LEFT JOIN "ShopCity" sc ON sc.id = s."shopCityId"
  WHERE s."location" IS NOT NULL
    AND ST_DWithin(
      s."location",
      ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography,
      5000
    )
    ${filters.length ? Prisma.sql`AND ${Prisma.join(filters, ' AND ')}` : Prisma.sql``}
  ORDER BY ST_Distance(
    s."location",
    ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography
  ) ASC
  LIMIT ${limit} OFFSET ${offset};
  `);

    const vendorIds = rawVendors.map((v) => v.vendorId);

    if (vendorIds.length === 0) {
      where.id = { in: [''] };
    } else {
      where.id = { in: vendorIds };
    }

    return where;
  }

  if (vendorCategoryType || vendorTypeId) {
    where.vendorType = {
      ...(vendorCategoryType ? { type: vendorCategoryType } : {}),
      ...(vendorTypeId ? { id: vendorTypeId } : {}),
    };
  }

  if (serviceOptionId) {
    where.vendorServiceOption = {
      some: {
        serviceOptionId,
      },
    };
  }

  if (vendorName || vendorStatus) {
    where.User = {
      ...(vendorName
        ? { name: { contains: vendorName, mode: 'insensitive' } }
        : {}),
      ...(vendorStatus ? { status: UserStatusBooleanMap[vendorStatus] } : {}),
    };
  }

  if (shopStatus) {
    where.shopInfo = {
      isShopOpen: ShopStatusBooleanMap[shopStatus],
    };
  }

  if (keywordId) {
    where.serviceVendorKeyword = {
      some: {
        keywordId: keywordId,
      },
    };
  }

  const cityFilter = buildShopInfoCityFilter(city, shopCityId);
  if (cityFilter) {
    where.shopInfo = {
      ...(where.shopInfo as Prisma.ShopInfoWhereInput),
      ...cityFilter,
    };
  }

  if (vendorId) {
    where.id = vendorId;
  }

  return where;
}

export function vendorInclude(userId?: string, keywordId?: string) {
  const include: Prisma.VendorInclude = {
    vendorType: true,
    serviceVendorKeyword: {
      ...(keywordId ? { where: { keywordId } } : {}),
      include: {
        keyword: true,
      },
    },
    shopInfo: {
      include: {
        license: {
          include: {
            licenseCategory: true,
          },
        },
        shopCategory: true,
        shopCity: true,
      },
    },
    vendorServiceOption: {
      select: {
        id: true,
        status: true,
        serviceOption: {
          select: {
            id: true,
            name: true,
            tamilName: true,
            serviceOptImageRef: true,
            relativeUrl: true,
          },
        },
      },
    },
    User: {
      select: {
        id: true,
        name: true,
        nameTamil: true,
        imageRef: true,
        status: true,
        email: true,
        mobile: true,
        referrer: {
          select: {
            id: true,
            name: true,
            nameTamil: true,
            imageRef: true,
            status: true,
            email: true,
            mobile: true,
          },
        },
      },
    },
    service: {
      include: {
        serviceOption: true,
      },
    },
  };

  if (userId) {
    include.favouriteVendorForCustomer = {
      where: { userId },
      include: {
        user: {
          select: {
            name: true,
          },
        },
      },
    };
  }

  return include;
}

export async function getVendorAvgRating({
  vendors,
  prisma,
}: {
  vendors: Vendor[];
  prisma: PrismaService;
}) {
  const vendorIds = vendors.map((v) => v.id);

  if (vendorIds.length === 0) {
    return [];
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

  // Legacy Review table aggregate as fallback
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

  const ratingMap: Record<
    string,
    { overallRating: number | null; totalRatings: number }
  > = {};

  for (const r of legacyRatings) {
    if (r.vendorId) {
      ratingMap[r.vendorId] = {
        overallRating: r._avg.rating ? Number(r._avg.rating.toFixed(1)) : null,
        totalRatings: r._count._all,
      };
    }
  }

  // Modern VendorRating takes precedence
  for (const vr of vendorRatings) {
    if (vr.vendorId) {
      ratingMap[vr.vendorId] = {
        overallRating: vr._avg.overallRating
          ? Number(vr._avg.overallRating.toFixed(1))
          : null,
        totalRatings: vr._count._all,
      };
    }
  }

  const vendorsWithRating = vendors.map((vendor) => {
    const ratingInfo = ratingMap[vendor.id];
    const score = ratingInfo?.overallRating ?? null;
    const totalCount = ratingInfo?.totalRatings ?? 0;

    return {
      ...vendor,
      overallRating: score,
      avgRating: score,
      totalRatings: totalCount,
    };
  });

  return vendorsWithRating;
}
