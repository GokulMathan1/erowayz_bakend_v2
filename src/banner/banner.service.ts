import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Response } from 'express';
import { FileUploadService } from 'src/file-upload/file-upload.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { BannerItemInputDto } from './dto/manage-banner-items.dto';
import {
  MultipleFileUploadInterface,
  VendorService,
} from 'src/vendor/vendor.service';
import {
  Banner,
  BannerReactionType,
  BannerStatus,
  BannerType,
  OfferType,
  Prisma,
  Role,
  VendorCategoryType,
  VendorSubscription,
} from '@prisma/client';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { RedisService } from 'src/redis/redis.service';
import { BannerReactionInputType } from './dto/react-banner.dto';
import { ImageTypeEnum } from 'src/file-upload/dto/file-upload.dto';
import { UpdateBannerStatusDto } from './dto/updatestatus-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import {
  cleanupOldImages,
  getImageUpdateFields,
  rollbackImageUpload,
} from './utils/bannerhelper';
import {
  buildBannerWhereFilter,
  getBannerVendorsAvgRating,
} from './utils/banner-wherefilter';
import {
  BannerOfferRange,
  fetchBannerOfferChips,
} from './utils/offer-chips.utils';
import { calculateBayesianScore } from 'src/common/functions/rating.utils';
import { buildQueryParams } from 'src/common/functions/buildQueryParams';
import { ItemService } from 'src/item/item.service';
import {
  buildCreateBannerData,
  CreateBannerValidation,
} from './utils/create-banner.utils';
import { KeywordService } from 'src/keyword/keyword.service';
import {
  buildUpdateBannerData,
  UpdateBannerValidation,
} from './utils/update-banner.utils';
import { GetBannerForAdminQueryDto } from './dto/get-banner-for-admin.dto';
import { buildBannerForAdminWhereFilter } from './utils/get-banner-for-admin-filter';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';
import { ProductUnitService } from 'src/product-unit/product-unit.service';

const itemInclude: Prisma.ItemInclude = {
  vendor: {
    select: {
      id: true,
      paymentMethod: true,
      shopInfo: {
        include: {
          shopCategory: true,
          shopCity: true,
        },
      },
      vendorServiceOption: {
        include: {
          serviceOption: true,
        },
      },
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      tamilName: true,
    },
  },
  subCategory: {
    select: {
      id: true,
      name: true,
      tamilName: true,
    },
  },
  itemImage: {
    select: {
      id: true,
      absoluteUrl: true,
      relativeUrl: true,
    },
  },
  productUnit: true,
  itemFoodPreferences: {
    where: {
      foodPreference: {
        isActive: true,
      },
    },
    select: {
      id: true,
      foodPreferenceId: true,
      foodPreference: {
        select: {
          id: true,
          name: true,
          nameTamil: true,
        },
      },
    },
  },
};

@Injectable()
export class BannerService {
  constructor(
    readonly prisma: PrismaService,
    private readonly response: ResponseService,
    private readonly metaDataService: MetadataService,
    private readonly fileUploadService: FileUploadService,
    private readonly vendorService: VendorService,
    private readonly itemService: ItemService,
    private readonly keywordService: KeywordService,
    private readonly vendorSubscriptionService: VendorSubscriptionService,
    private readonly productUnitService: ProductUnitService,
    @InjectQueue('bannerViews') private readonly bannerViewsQueue: Queue,
    private readonly redisService: RedisService,
  ) {}

  async recordViewsForCustomer({
    bannerIds,
    userId,
    userRole,
  }: {
    bannerIds: string[];
    userId?: string;
    userRole?: Role;
  }): Promise<void> {
    if (
      !userId ||
      userRole !== Role.CUSTOMER ||
      !bannerIds ||
      bannerIds.length === 0
    ) {
      return;
    }

    try {
      const newBannerIdsToQueue: string[] = [];
      const TTL_2_HOURS = 7200; // 2 hours

      for (const bannerId of bannerIds) {
        if (!bannerId) continue;
        const cacheKey = `banner:view:${bannerId}:${userId}`;
        const isNew = await this.redisService.setNx(cacheKey, '1', TTL_2_HOURS);
        if (isNew) {
          newBannerIdsToQueue.push(bannerId);
        }
      }

      if (newBannerIdsToQueue.length > 0) {
        await this.bannerViewsQueue.add(
          'record-banner-views',
          {
            bannerIds: newBannerIdsToQueue,
            userId,
          },
          {
            removeOnComplete: true,
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
          },
        );
      }
    } catch {
      // Fail-safe: do not let redis/queue logging fail customer GET queries
    }
  }

  async enrichBannersWithReactions({
    banners,
    userId,
    userRole,
  }: {
    banners: any[];
    userId?: string;
    userRole?: Role;
  }) {
    if (!banners || banners.length === 0) return banners;

    let userReactionMap = new Map<string, BannerReactionType>();
    if (userId && userRole === Role.CUSTOMER) {
      const bannerIds = banners.map((b) => b.id).filter(Boolean);
      if (bannerIds.length > 0) {
        const reactions = await this.prisma.bannerReaction.findMany({
          where: {
            bannerId: { in: bannerIds },
            userId,
          },
          select: {
            bannerId: true,
            reactionType: true,
          },
        });
        for (const r of reactions) {
          userReactionMap.set(r.bannerId, r.reactionType);
        }
      }
    }

    const isVendorOrStaff =
      userRole === Role.VENDOR || userRole === Role.STAFF;

    return banners.map((banner) => {
      return {
        ...banner,
        likesCount: banner.likesCount ?? 0,
        // Vendor sees full analytics
        ...(isVendorOrStaff && {
          viewsCount: banner.viewsCount ?? 0,
          dislikesCount: banner.dislikesCount ?? 0,
        }),
        // Customer sees their own reaction if authenticated
        ...(userRole === Role.CUSTOMER && {
          userReaction: userReactionMap.get(banner.id) ?? null,
        }),
      };
    });
  }

  async reactToBanner({
    bannerId,
    userId,
    reaction,
    res,
  }: {
    bannerId: string;
    userId: string;
    reaction: BannerReactionInputType;
    res: Response;
  }) {
    const initialDate = new Date();

    const banner = await this.prisma.banner.findUnique({
      where: { id: bannerId },
      select: { id: true, likesCount: true, dislikesCount: true },
    });

    if (!banner) {
      throw new NotFoundException('Banner not found');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existingReaction = await tx.bannerReaction.findUnique({
        where: {
          bannerId_userId: {
            bannerId,
            userId,
          },
        },
      });

      let likesIncrement = 0;
      let dislikesIncrement = 0;

      if (reaction === BannerReactionInputType.NONE) {
        if (existingReaction) {
          await tx.bannerReaction.delete({
            where: { id: existingReaction.id },
          });
          if (existingReaction.reactionType === BannerReactionType.LIKE) {
            likesIncrement = -1;
          } else if (
            existingReaction.reactionType === BannerReactionType.DISLIKE
          ) {
            dislikesIncrement = -1;
          }
        }
      } else {
        const targetType =
          reaction === BannerReactionInputType.LIKE
            ? BannerReactionType.LIKE
            : BannerReactionType.DISLIKE;

        if (!existingReaction) {
          await tx.bannerReaction.create({
            data: {
              bannerId,
              userId,
              reactionType: targetType,
            },
          });
          if (targetType === BannerReactionType.LIKE) {
            likesIncrement = 1;
          } else {
            dislikesIncrement = 1;
          }
        } else if (existingReaction.reactionType !== targetType) {
          await tx.bannerReaction.update({
            where: { id: existingReaction.id },
            data: { reactionType: targetType },
          });
          if (targetType === BannerReactionType.LIKE) {
            likesIncrement = 1;
            dislikesIncrement = -1;
          } else {
            likesIncrement = -1;
            dislikesIncrement = 1;
          }
        }
      }

      // Update counter on Banner
      const updatedBanner = await tx.banner.update({
        where: { id: bannerId },
        data: {
          ...(likesIncrement !== 0 && {
            likesCount: {
              increment: likesIncrement,
            },
          }),
          ...(dislikesIncrement !== 0 && {
            dislikesCount: {
              increment: dislikesIncrement,
            },
          }),
        },
        select: {
          id: true,
          likesCount: true,
          dislikesCount: true,
        },
      });

      return {
        bannerId: updatedBanner.id,
        likesCount: Math.max(0, updatedBanner.likesCount),
        userReaction:
          reaction === BannerReactionInputType.NONE ? null : reaction,
      };
    });

    return this.response.successResponse({
      initialDate,
      res,
      statusCode: 200,
      message: 'Reaction updated successfully',
      data: result,
    });
  }

  /*---- Get Banners -----*/
  async getRegularBanner({
    res,
    name,
    vendorId,
    status,
    offset,
    limit,
    inDateRange = true,
    shopName,
    keywordId,
    latitude,
    longitude,
    userRole,
    userId,
    city,
    shopCityId,
    offerRange,
    offerType,
    minOfferValue,
    maxOfferValue,
  }: {
    res: Response;
    name?: string;
    vendorId?: string;
    status?: BannerStatus | 'ALL';
    offset: number;
    limit: number;
    inDateRange?: boolean;
    shopName?: string;
    keywordId?: string;
    latitude?: number;
    longitude?: number;
    userRole?: Role;
    userId?: string;
    city?: string;
    shopCityId?: string;
    offerRange?: BannerOfferRange;
    offerType?: OfferType;
    minOfferValue?: number;
    maxOfferValue?: number;
  }) {
    const initialDate = new Date();

    const where = await buildBannerWhereFilter({
      name,
      status,
      vendorId,
      inDateRange,
      bannerType: BannerType.REGULAR,
      keywordService: this.keywordService,
      keywordId,
      latitude,
      longitude,
      prisma: this.prisma,
      userRole,
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue,
      maxOfferValue,
    });

    const totalCount = await this.prisma.banner.count({ where });

    const banners = await this.prisma.banner.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },

      include: {
        vendor: {
          include: {
            shopInfo: {
              include: {
                shopCategory: true,
                shopCity: true,
              },
            },
          },
        },
        keyWordBanner: {
          include: {
            keyWord: true,
          },
        },
        bannerItemImages: true,
        productUnit: true,
        bannerItems: {
          include: {
            item: true,
          },
        },
      },
    });

    const queries = buildQueryParams({
      name,
      vendorId,
      status,
      inDateRange: inDateRange ? 'true' : 'false',
      shopName,
      keywordId,
      latitude: latitude?.toString(),
      longitude: longitude?.toString(),
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue: minOfferValue?.toString(),
      maxOfferValue: maxOfferValue?.toString(),
    });

    const bannersWithVendorRating = await getBannerVendorsAvgRating({
      banners,
      prisma: this.prisma,
    });

    await this.recordViewsForCustomer({
      bannerIds: bannersWithVendorRating.map((b) => b.id),
      userId,
      userRole,
    });

    const enrichedBanners = await this.enrichBannersWithReactions({
      banners: bannersWithVendorRating,
      userId,
      userRole,
    });

    const meta = this.metaDataService.createMetaData({
      queries,
      totalCount,
      offset,
      limit,
      path: 'banner/regular',
    });

    return this.response.successResponse({
      res,
      data: enrichedBanners,
      meta,
      message: 'Regular banners retrieved successfully',
      statusCode: 200,
      initialDate,
    });
  }

  async getProductBanner({
    res,
    name,
    vendorId,
    status,
    offset,
    limit,
    inDateRange = true,
    shopName,
    keywordId,
    latitude,
    longitude,
    userRole,
    userId,
    city,
    shopCityId,
    offerRange,
    offerType,
    minOfferValue,
    maxOfferValue,
  }: {
    res: Response;
    name?: string;
    vendorId?: string;
    status?: BannerStatus | 'ALL';
    offset: number;
    limit: number;
    inDateRange?: boolean;
    shopName?: string;
    keywordId?: string;
    latitude?: number;
    longitude?: number;
    userRole?: Role;
    userId?: string;
    city?: string;
    shopCityId?: string;
    offerRange?: BannerOfferRange;
    offerType?: OfferType;
    minOfferValue?: number;
    maxOfferValue?: number;
  }) {
    const initialDate = new Date();
    const where = await buildBannerWhereFilter({
      name,
      status,
      vendorId,
      inDateRange,
      bannerType: BannerType.PRODUCT,
      shopName,
      keywordService: this.keywordService,
      keywordId,
      latitude,
      longitude,
      prisma: this.prisma,
      userRole,
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue,
      maxOfferValue,
    });

    const totalCount = await this.prisma.banner.count({ where });

    const banners = await this.prisma.banner.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        vendor: {
          include: {
            shopInfo: {
              include: {
                shopCategory: true,
                shopCity: true,
              },
            },
          },
        },
        keyWordBanner: {
          include: {
            keyWord: true,
          },
        },
        bannerItemImages: true,
        productUnit: true,
        bannerItems: {
          include: {
            item: true,
          },
        },
      },
    });

    const bannersWithVendorRating = await getBannerVendorsAvgRating({
      banners,
      prisma: this.prisma,
    });

    await this.recordViewsForCustomer({
      bannerIds: bannersWithVendorRating.map((b) => b.id),
      userId,
      userRole,
    });

    const enrichedBanners = await this.enrichBannersWithReactions({
      banners: bannersWithVendorRating,
      userId,
      userRole,
    });

    const queries = buildQueryParams({
      name,
      vendorId,
      status,
      keywordId,
      inDateRange: inDateRange ? 'true' : 'false',
      shopName,
      latitude: latitude?.toString(),
      longitude: longitude?.toString(),
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue: minOfferValue?.toString(),
      maxOfferValue: maxOfferValue?.toString(),
    });

    const meta = this.metaDataService.createMetaData({
      queries,
      totalCount,
      offset,
      limit,
      path: 'banner/product',
    });

    return this.response.successResponse({
      res,
      data: enrichedBanners,
      meta,
      message: 'Product banners retrieved successfully',
      statusCode: 200,
      initialDate,
    });
  }

  async getBannerForAdmin({
    res,
    query,
    type,
    offset,
    limit,
  }: {
    res: Response;
    query: GetBannerForAdminQueryDto;
    type: BannerType;
    offset: number;
    limit: number;
  }) {
    const initialDate = new Date();

    const where = buildBannerForAdminWhereFilter({
      query,
      bannerType: type,
    });

    const totalCount = await this.prisma.banner.count({ where });
    // const include = getIncludeVendorUtilsForAdmin();

    const banners = await this.prisma.banner.findMany({
      where,
      skip: offset,
      take: limit,
      include: {
        vendor: {
          include: {
            shopInfo: {
              include: {
                shopCategory: true,
                shopCity: true,
              },
            },
            User: {
              select: {
                name: true,
                nameTamil: true,
              },
            },
          },
        },
        keyWordBanner: {
          include: {
            keyWord: true,
          },
        },
        productUnit: true,
        bannerItemImages: true,
      },
      orderBy: [{ status: 'asc' }, { endDateTime: 'desc' }],
    });

    const { shopName, bannerName } = query;
    const queries = buildQueryParams({ shopName, bannerName });

    const meta = this.metaDataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: `banner/getAllBanner/admin`,
      queries,
    });

    return this.response.successResponse({
      initialDate,
      res,
      data: banners,
      meta,
      message: 'Vendor retrieved successfully',
      statusCode: 200,
    });
  }

  async getBannerById({
    res,
    bannerId,
    userId,
    userRole,
  }: {
    res: Response;
    bannerId: string;
    userId?: string;
    userRole?: Role;
  }) {
    const initialDate = new Date();
    const banner = await this.findBannerById(bannerId);

    if (banner) {
      await this.recordViewsForCustomer({
        bannerIds: [banner.id],
        userId,
        userRole,
      });
    }

    const [enrichedBanner] = await this.enrichBannersWithReactions({
      banners: banner ? [banner] : [],
      userId,
      userRole,
    });

    return this.response.successResponse({
      res,
      data: enrichedBanner ?? null,
      message: 'Banner retrieved successfully',
      statusCode: 200,
      initialDate,
    });
  }

  async getOfferChips({
    res,
    bannerType,
    city,
    shopCityId,
    inDateRange = true,
    onlyNonZero = true,
  }: {
    res: Response;
    bannerType?: BannerType;
    city?: string;
    shopCityId?: string;
    inDateRange?: boolean;
    onlyNonZero?: boolean;
  }) {
    const initialDate = new Date();

    const chips = await fetchBannerOfferChips({
      prisma: this.prisma,
      bannerType,
      city,
      shopCityId,
      inDateRange,
      onlyNonZero,
    });

    return this.response.successResponse({
      res,
      data: chips,
      message: 'Banner offer chips retrieved successfully',
      statusCode: 200,
      initialDate,
    });
  }

  async getPopularityBanner({
    res,
    offset,
    limit,
    bannerType,
    userId,
    userRole,
    city,
    shopCityId,
    offerRange,
    offerType,
    minOfferValue,
    maxOfferValue,
  }: {
    res: Response;
    offset: number;
    limit: number;
    bannerType: BannerType;
    userId?: string;
    userRole?: Role;
    city?: string;
    shopCityId?: string;
    offerRange?: BannerOfferRange;
    offerType?: OfferType;
    minOfferValue?: number;
    maxOfferValue?: number;
  }) {
    const initialDate = new Date();
    const where = await buildBannerWhereFilter({
      inDateRange: true,
      bannerType,
      keywordService: this.keywordService,
      prisma: this.prisma,
      userRole,
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue,
      maxOfferValue,
    });

    const candidateBanners = await this.prisma.banner.findMany({
      where,
      select: { id: true, vendorId: true, createdAt: true },
    });

    const totalCount = candidateBanners.length;

    const queries = buildQueryParams({
      city,
      shopCityId,
      offerRange,
      offerType,
      minOfferValue: minOfferValue?.toString(),
      maxOfferValue: maxOfferValue?.toString(),
    });

    const meta = this.metaDataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: `banner/popular/${bannerType === 'REGULAR' ? 'product' : 'service'}`,
      queries,
    });

    if (totalCount === 0) {
      return this.response.successResponse({
        res,
        data: [],
        meta,
        message: 'Popular banners retrieved successfully',
        statusCode: 200,
        initialDate,
      });
    }

    const vendorIds = Array.from(
      new Set(
        candidateBanners
          .map((b) => b.vendorId)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    // Modern VendorRating (overallRating)
    const vendorRatings = await this.prisma.vendorRating.groupBy({
      by: ['vendorId'],
      where: {
        vendorId: { in: vendorIds },
        overallRating: { not: null },
      },
      _avg: {
        overallRating: true,
      },
      _count: {
        _all: true,
      },
    });

    // Legacy Review fallback
    const legacyRatings = await this.prisma.review.groupBy({
      by: ['vendorId'],
      where: {
        vendorId: { in: vendorIds },
        rating: { not: null },
      },
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    });

    const ratingMap = new Map<
      string,
      { overallRating: number | null; totalRatings: number }
    >();

    for (const r of legacyRatings) {
      if (r.vendorId) {
        ratingMap.set(r.vendorId, {
          overallRating: r._avg.rating
            ? Number(r._avg.rating.toFixed(1))
            : null,
          totalRatings: r._count._all,
        });
      }
    }

    for (const vr of vendorRatings) {
      if (vr.vendorId) {
        ratingMap.set(vr.vendorId, {
          overallRating: vr._avg.overallRating
            ? Number(vr._avg.overallRating.toFixed(1))
            : null,
          totalRatings: vr._count._all,
        });
      }
    }

    // Score candidate banners by vendor Bayesian score
    const scoredBanners = candidateBanners.map((b) => {
      const r = b.vendorId ? ratingMap.get(b.vendorId) : undefined;
      const avg = r?.overallRating ?? null;
      const count = r?.totalRatings ?? 0;
      const score = calculateBayesianScore(avg, count);
      return {
        id: b.id,
        createdAt: b.createdAt,
        score,
        avgRating: avg,
        totalRatings: count,
      };
    });

    // Sort: highest Bayesian score, totalRatings, avgRating, createdAt desc
    scoredBanners.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.totalRatings !== a.totalRatings) return b.totalRatings - a.totalRatings;
      if ((b.avgRating ?? 0) !== (a.avgRating ?? 0)) return (b.avgRating ?? 0) - (a.avgRating ?? 0);
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    const pagedBannerIds = scoredBanners
      .slice(offset, offset + limit)
      .map((b) => b.id);

    if (pagedBannerIds.length === 0) {
      return this.response.successResponse({
        res,
        data: [],
        meta,
        message: 'Popular banners retrieved successfully',
        statusCode: 200,
        initialDate,
      });
    }

    const banners = await this.prisma.banner.findMany({
      where: {
        id: { in: pagedBannerIds },
      },
      include: {
        vendor: {
          include: {
            shopInfo: {
              include: {
                shopCategory: true,
                shopCity: true,
              },
            },
          },
        },
        keyWordBanner: {
          include: {
            keyWord: true,
          },
        },
        bannerItemImages: true,
        productUnit: true,
        bannerItems: {
          include: {
            item: true,
          },
        },
      },
    });

    const bannerMap = new Map(banners.map((b) => [b.id, b]));
    const orderedBanners = pagedBannerIds
      .map((id) => bannerMap.get(id))
      .filter((b): b is NonNullable<typeof b> => !!b);

    const bannersWithRating = orderedBanners.map((banner) => {
      const r = banner.vendorId ? ratingMap.get(banner.vendorId) : undefined;
      const score = r?.overallRating ?? null;
      return {
        ...banner,
        vendorAvgRating: score,
        vendorOverallRating: score,
      };
    });

    await this.recordViewsForCustomer({
      bannerIds: bannersWithRating.map((b) => b.id),
      userId,
      userRole,
    });

    const enrichedBanners = await this.enrichBannersWithReactions({
      banners: bannersWithRating,
      userId,
      userRole,
    });

    return this.response.successResponse({
      res,
      data: enrichedBanners,
      meta,
      message: 'Popular banners retrieved successfully',
      statusCode: 200,
      initialDate,
    });
  }

  /*---- Create Banner ----*/
  async createBanner({
    vendorId,
    res,
    body,
    itemImages,
    fgImage,
    bgImage,
    currentVendorSubscription,
  }: {
    vendorId: string;
    res: Response;
    body: CreateBannerDto;
    itemImages: Express.Multer.File[];
    fgImage?: Express.Multer.File;
    bgImage?: Express.Multer.File;
    currentVendorSubscription: VendorSubscription;
  }) {
    const initialDate = new Date();

    //validation
    const { bannerType, updateVendorUsageQuery } = await CreateBannerValidation(
      {
        bannerService: this,
        vendorService: this.vendorService,
        body,
        vendorId,
        keywordService: this.keywordService,
        vendorSubscriptionService: this.vendorSubscriptionService,
        currentVendorSubscription,
        productUnitService: this.productUnitService,
      },
    );

    //upload images
    // file is Express.Multer.File  => type predicate
    const imageFiles = [fgImage, bgImage]
      .filter((file): file is Express.Multer.File => Boolean(file))
      .flat();

    if (imageFiles.length === 0) {
      throw new BadRequestException(
        'Either fgImage(Foreground Image) or bgImage(Background Image) is required',
      );
    }

    const imageUrls: MultipleFileUploadInterface =
      this.fileUploadService.handleMultipleFileUpload({
        files: imageFiles,
        body: { type: ImageTypeEnum.BANNER },
      });

    //BannerProduct Image
    const bannerProductImage: MultipleFileUploadInterface | undefined =
      itemImages.length > 0
        ? this.fileUploadService.handleMultipleFileUpload({
            files: itemImages,
            body: { type: ImageTypeEnum.BANNERPRODUCT },
          })
        : undefined;

    const createBannerQuery = buildCreateBannerData({
      vendorId,
      bannerType,
      body,
      ...getImageUpdateFields(fgImage, bgImage, imageUrls),
      bannerProductImage,
    });

    try {
      const banner = await this.prisma.$transaction(async (tx) => {
        if (updateVendorUsageQuery) {
          await tx.vendorFeatureUsage.update(updateVendorUsageQuery);
        }

        return tx.banner.create({
          data: createBannerQuery,
          include: {
            bannerItemImages: true,
            keyWordBanner: {
              include: {
                keyWord: true,
              },
            },
          },
        });
      });

      return this.response.successResponse({
        res,
        initialDate,
        statusCode: 200,
        message: 'Banner created successfully',
        data: banner,
      });
    } catch (err) {
      rollbackImageUpload({
        imageUrls,
        bannerProductImage,
        fileUploadService: this.fileUploadService,
      });
      throw err;
    }
  }

  /*---- Update Banner -----*/
  async updateBanner({
    res,
    body,
    bannerId,
    vendorId,
    itemImages,
    fgImage,
    bgImage,
  }: {
    res: Response;
    body: UpdateBannerDto;
    bannerId: string;
    vendorId: string;
    itemImages?: Express.Multer.File[] | null;
    fgImage?: Express.Multer.File[] | null;
    bgImage?: Express.Multer.File[] | null;
  }) {
    const initialDate = new Date();
    if (
      !body ||
      (Object.keys(body).length == 0 &&
        itemImages === undefined &&
        fgImage === undefined &&
        bgImage === undefined)
    ) {
      throw new BadRequestException('No valid fields are provided to update');
    }

    //verification
    const { banner, deletedBannerItemImages } = await UpdateBannerValidation({
      keywordService: this.keywordService,
      bannerService: this,
      body,
      vendorId,
      bannerId,
      productUnitService: this.productUnitService,
      vendorSubscriptionService: this.vendorSubscriptionService,
    });

    //check fg ground and bg image
    const imageFiles = [fgImage, bgImage]
      .filter((file): file is Express.Multer.File[] => Boolean(file))
      .flat();

    const imageUrls: MultipleFileUploadInterface | undefined =
      imageFiles.length > 0
        ? this.fileUploadService.handleMultipleFileUpload({
            files: imageFiles,
            body: { type: ImageTypeEnum.BANNER },
          })
        : undefined;
    const bannerProductImage: MultipleFileUploadInterface | undefined =
      itemImages && itemImages.length > 0
        ? this.fileUploadService.handleMultipleFileUpload({
            files: itemImages,
            body: { type: ImageTypeEnum.BANNERPRODUCT },
          })
        : undefined;

    const updateQuery: Prisma.BannerUpdateInput = buildUpdateBannerData({
      body,
      bannerProductImage,
      ...((fgImage || bgImage) &&
        getImageUpdateFields(fgImage, bgImage, imageUrls)),
    });

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        //delete itemImages
        if (body.deletedItemImageIds && body.deletedItemImageIds.length > 0) {
          await tx.bannerItemImages.deleteMany({
            where: {
              id: {
                in: body.deletedItemImageIds,
              },
            },
          });
        }
        //delete keywords
        if (body.keyWordIds && body.keyWordIds.length > 0) {
          await tx.keywordBanner.deleteMany({
            where: {
              bannerId,
            },
          });
        }
        //update banner
        const updatedBanner = await tx.banner.update({
          where: { id: bannerId },
          data: updateQuery,
          include: {
            bannerItemImages:
              itemImages != null || body.deletedItemImageIds ? true : false,
            keyWordBanner: {
              include: {
                keyWord: true,
              },
            },
          },
        });
        return updatedBanner;
      });

      cleanupOldImages({
        banner,
        fgImage,
        bgImage,
        fileUploadService: this.fileUploadService,
        deletedBannerItemImages,
      });

      return this.response.successResponse({
        res,
        initialDate,
        statusCode: 200,
        message: 'Banner updated successfully',
        data: result,
      });
    } catch (err) {
      rollbackImageUpload({
        imageUrls,
        bannerProductImage,
        fileUploadService: this.fileUploadService,
      });
      throw err;
    }
  }

  async checkBannerByName({
    name,
    vendorId,
    id,
  }: {
    name: string;
    vendorId: string;
    id?: string;
  }) {
    const banner = await this.prisma.banner.findFirst({
      where: {
        name,
        vendorId,
        ...(id ? { not: id } : {}),
      },
    });

    return banner;
  }

  async updatedBannerStatus({
    res,
    body,
    bannerId,
    vendorId,
  }: {
    res: Response;
    body: UpdateBannerStatusDto;
    bannerId: string;
    vendorId: string;
  }) {
    const initialDate = new Date();

    //check banner is associated with vendor
    const banner = await this.checkBannerByVendor({
      vendorId,
      bannerId,
    });
    if (!banner) {
      throw new BadRequestException(
        'Banner not found or not associated with Vendor',
      );
    }

    if (body.status === 'ACTIVE' && banner.status !== 'ACTIVE') {
      const currentVendorSubscription =
        await this.vendorSubscriptionService.checkCurrentVendorSubscriptionForPlanFeatures(
          { vendorId },
        );
      const planFeatures =
        currentVendorSubscription.planFeatures as Record<string, any>;
      const bannerLimit = planFeatures['bannerCount'] as number | null;
      if (!bannerLimit) {
        throw new BadRequestException(
          'You are not allowed to access this feature',
        );
      }

      const activeBannersCount = await this.prisma.banner.count({
        where: {
          vendorId,
          status: 'ACTIVE',
          endDateTime: { gte: new Date() },
          id: { not: bannerId },
        },
      });

      if (activeBannersCount >= bannerLimit) {
        throw new BadRequestException(
          `Your plan allows up to ${bannerLimit} active banners. Please pause an existing active banner or upgrade your plan.`,
        );
      }
    }

    const updatedStatus = await this.prisma.banner.update({
      where: { id: bannerId },
      data: { status: body.status },
    });

    return this.response.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Banner status updated successfully',
      data: updatedStatus,
    });
  }

  async deleteBanner({
    res,
    bannerId,
    vendorId,
  }: {
    res: Response;
    bannerId: string;
    vendorId: string;
  }) {
    const initialDate = new Date();

    //check banner is associated with vendor
    const banner = await this.checkBannerByVendor({
      vendorId,
      bannerId,
    });
    if (!banner) {
      throw new BadRequestException(
        'Banner not found or not associated with Vendor',
      );
    }

    const deletedBanner = await this.prisma.banner.delete({
      where: { id: bannerId },
      include: { bannerItemImages: true },
    });

    cleanupOldImages({
      banner,
      fgImage: banner.fgImageRelativeUrl,
      bgImage: banner.bgImageRelativeUrl,
      fileUploadService: this.fileUploadService,
      deletedBannerItemImages: banner.bannerItemImages,
    });

    return this.response.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Banner deleted successfully',
      data: deletedBanner,
    });
  }

  /*----- helper query -----*/
  async checkBannerByVendor({
    bannerId,
    vendorId,
  }: {
    bannerId: string;
    vendorId: string;
  }) {
    const banner = await this.prisma.banner.findFirst({
      where: {
        id: bannerId,
        vendorId,
      },
      include: {
        bannerItemImages: true,
        vendor: {
          include: {
            vendorType: true,
          },
        },
      },
    });
    return banner;
  }

  async getBannerByVendor(vendorId: string, bannerId: string) {
    const banner = await this.prisma.banner.findFirst({
      where: {
        id: bannerId,
        vendor: {
          id: vendorId,
        },
      },
    });
    return banner;
  }

  async findBestBanner(totalAmount: number, vendorId: string) {
    const currentTime = new Date();

    // const availableBanners = await this.prisma.banner.findMany({})

    const banners = await this.prisma.banner.findMany({
      where: {
        vendorId,
        bannerType: BannerType.PRODUCT,
        bannerItems: {
          none: {},
        },
        status: 'ACTIVE',
        startDateTime: {
          lte: currentTime,
        },
        endDateTime: {
          gte: currentTime,
        },
        OR: [
          { minApplyValue: null },
          { minApplyValue: { lte: totalAmount } },
        ],
      },
    });

    // console.log(banners);

    let bestBanner: Banner | null = null;
    let maxDiscount = 0;
    for (const banner of banners) {
      let discount = 0;

      if (banner.offerType === 'FLAT') {
        discount = banner.offerValue;
      } else if (banner.offerType === 'PERCENTAGE') {
        discount = Math.floor((banner.offerValue / 100) * totalAmount);
      }

      if (discount > maxDiscount) {
        maxDiscount = discount;
        bestBanner = banner;
      }
    }

    const discountedAmount = totalAmount - maxDiscount;

    return {
      bestBanner,
      originalTotal: totalAmount,
      finalTotal: discountedAmount,
      discountValue: maxDiscount,
    };
  }

  async checkIsBannerValid({
    bannerId,
    totalAmount,
    vendorId,
  }: {
    bannerId: string;
    totalAmount: number;
    vendorId: string;
  }) {
    const currentTime = new Date();
    const banner = await this.prisma.banner.findFirst({
      where: {
        id: bannerId,
        vendorId,
        bannerType: BannerType.PRODUCT,
        bannerItems: {
          none: {},
        },
        status: 'ACTIVE',
        startDateTime: {
          lte: currentTime,
        },
        endDateTime: {
          gte: currentTime,
        },
        OR: [
          { minApplyValue: null },
          { minApplyValue: { lte: totalAmount } },
        ],
      },
    });
    return banner;
  }

  async findBannerById(bannerId: string) {
    return await this.prisma.banner.findUnique({
      where: { id: bannerId },
      include: {
        vendor: true,
        bannerItemImages: true,
        keyWordBanner: {
          include: {
            keyWord: true,
          },
        },
        bannerItems: {
          include: {
            item: {
              include: itemInclude,
            },
          },
        },
      },
    });
  }

  async setBannerItems({
    bannerId,
    vendorId,
    items,
    res,
  }: {
    bannerId: string;
    vendorId: string;
    items: BannerItemInputDto[];
    res: Response;
  }) {
    const initialDate = new Date();

    const banner = await this.prisma.banner.findFirst({
      where: {
        id: bannerId,
        vendorId,
      },
      include: {
        vendor: {
          include: {
            vendorType: true,
          },
        },
      },
    });

    if (!banner) {
      throw new NotFoundException(
        'Banner not found or not associated with vendor',
      );
    }

    const isOfferActive =
      banner.status === 'ACTIVE' &&
      banner.startDateTime <= new Date() &&
      banner.endDateTime >= new Date();

    if (isOfferActive) {
      throw new BadRequestException(
        'Cannot modify combo items while the banner is currently active. Please pause the banner first or create a new combo banner.',
      );
    }

    const isStreetFoodProductVendor =
      banner.vendor?.vendorType?.type === VendorCategoryType.PRODUCT;

    const maxItemsLimit =
      Number(process.env.STREET_FOOD_BANNER_MAX_ITEMS) || 10;

    if (isStreetFoodProductVendor && items && items.length > maxItemsLimit) {
      throw new BadRequestException(
        `Street food vendors can attach a maximum of ${maxItemsLimit} products under a combo banner.`,
      );
    }

    if (items && items.length > 0) {
      const itemIds = items.map((i) => i.itemId);
      const vendorItems = await this.prisma.item.findMany({
        where: {
          id: { in: itemIds },
          vendorId,
        },
        select: { id: true },
      });

      if (vendorItems.length !== itemIds.length) {
        throw new BadRequestException(
          'One or more items do not belong to this vendor',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.bannerItem.deleteMany({
        where: { bannerId },
      });

      if (items && items.length > 0) {
        await tx.bannerItem.createMany({
          data: items.map((item) => ({
            bannerId,
            itemId: item.itemId,
            quantity: item.quantity,
          })),
        });
      }
    });

    const updatedBanner = await this.findBannerById(bannerId);

    return this.response.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Banner combo items updated successfully',
      data: {
        ...updatedBanner,
        maxItemsLimit: isStreetFoodProductVendor ? maxItemsLimit : undefined,
      },
    });
  }

  async findBannerForBooking(bannerId: string) {
    const currentDateTime = new Date();

    return await this.prisma.banner.findUnique({
      where: {
        id: bannerId,
        startDateTime: {
          lte: currentDateTime,
        },
        endDateTime: {
          gte: currentDateTime,
        },
      },
      include: {
        vendor: {
          include: {
            User: true,
          },
        },
        bannerItemImages: true,
      },
    });
  }

  async findBannerItemImages(bannerItemImageIds: string[]) {
    return await this.prisma.bannerItemImages.findMany({
      where: {
        id: {
          in: bannerItemImageIds,
        },
      },
    });
  }
}
