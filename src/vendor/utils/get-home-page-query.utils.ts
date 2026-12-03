import { BannerStatus, Prisma, Status } from '@prisma/client';
import { GetHomePageQueryDto } from '../dto/get-home-page-query.dto';
import { buildShopInfoCityFilter } from 'src/common/functions/city-filter.utils';

export enum MatchedBy {
  ITEM = 'item',
  SHOP = 'shop',
  BANNER = 'banner',
  BANNER_KEYWORD = 'bannerKeyword',
  SERVICE = 'service',
  SERVICE_KEYWORD = 'serviceKeyword',
}

export function getHomePageUtils({ query }: { query: GetHomePageQueryDto }) {
  const now = new Date();
  const where: Prisma.VendorWhereInput = {
    User: {
      status: true,
    },
    vendorSubscription: {
      some: {
        isActive: true,
        startDate: { lte: now },
        endDate: { gt: now },
      },
    },
  };
  const { name, city, shopCityId } = query;

  const cityFilter = buildShopInfoCityFilter(city, shopCityId);
  if (cityFilter) {
    where.shopInfo = {
      ...(where.shopInfo as Prisma.ShopInfoWhereInput),
      ...cityFilter,
    };
  }

  if (name) {
    const orConditions: Prisma.VendorWhereInput[] = [];

    orConditions.push({
      item: {
        some: {
          status: Status.ACTIVE,
          name: {
            contains: name,
            mode: 'insensitive',
          },
        },
      },
    });

    orConditions.push({
      shopInfo: {
        name: {
          contains: name,
          mode: 'insensitive',
        },
      },
    });

    orConditions.push({
      banner: {
        some: {
          status: BannerStatus.ACTIVE,
          startDateTime: { lte: now },
          endDateTime: { gte: now },
          name: {
            contains: name,
            mode: 'insensitive',
          },
        },
      },
    });

    orConditions.push({
      banner: {
        some: {
          status: BannerStatus.ACTIVE,
          startDateTime: { lte: now },
          endDateTime: { gte: now },
          keyWordBanner: {
            some: {
              keyWord: {
                name: {
                  contains: name,
                  mode: 'insensitive',
                },
              },
            },
          },
        },
      },
    });

    orConditions.push({
      service: {
        some: {
          status: Status.ACTIVE,
          name: {
            contains: name,
            mode: 'insensitive',
          },
        },
      },
    });

    orConditions.push({
      serviceVendorKeyword: {
        some: {
          keyword: {
            name: {
              contains: name,
              mode: 'insensitive',
            },
          },
        },
      },
    });

    where.OR = orConditions;
  }

  return { where };
}

export function getIncludeHomePageUtils({
  query,
}: {
  query: GetHomePageQueryDto;
}): Prisma.VendorInclude {
  const { name } = query;
  const now = new Date();

  const include: Prisma.VendorInclude = {
    vendorType: true,
    User: {
      select: {
        id: true,
        name: true,
        nameTamil: true,
        imageRef: true,
        status: true,
      },
    },
  };

  if (name) {
    include.shopInfo = {
      where: {
        name: {
          contains: name,
          mode: 'insensitive',
        },
      },
      include: {
        license: true,
      },
    };

    include.item = {
      where: {
        status: Status.ACTIVE,
        name: {
          contains: name,
          mode: 'insensitive',
        },
      },
      include: {
        itemImage: true,
      },
    };

    include.banner = {
      where: {
        status: BannerStatus.ACTIVE,
        startDateTime: { lte: now },
        endDateTime: { gte: now },
        OR: [
          {
            name: {
              contains: name,
              mode: 'insensitive',
            },
          },
          {
            keyWordBanner: {
              some: {
                keyWord: {
                  name: {
                    contains: name,
                    mode: 'insensitive',
                  },
                },
              },
            },
          },
        ],
      },
      include: {
        keyWordBanner: {
          // Only include keyWordBanner records where the keyword name matches
          where: {
            keyWord: {
              name: {
                contains: name,
                mode: 'insensitive',
              },
            },
          },
          include: {
            keyWord: true,
          },
        },
      },
    };

    include.service = {
      where: {
        status: Status.ACTIVE,
        name: {
          contains: name,
          mode: 'insensitive',
        },
      },
    };

    include.serviceVendorKeyword = {
      where: {
        keyword: {
          name,
        },
      },
      include: {
        keyword: true,
      },
    };
  }

  return include;
}
