import { Injectable, NotFoundException } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponseService } from 'src/response/response.service';
import { MetadataService } from 'src/metadata/metadata.service';
import { VendorRatingService } from 'src/vendor-rating/vendor-rating.service';
import { BannerStatus, BannerType, Role, Status, UserType, VendorCategoryType } from '@prisma/client';
import { GetUnifiedStorefrontQueryDto } from './dto/get-unified-storefront-query.dto';
import { GetUnifiedCustomerHomeDto } from './dto/get-unified-customer-home.dto';
import { GetUnifiedCustomerBootstrapDto } from './dto/get-unified-customer-bootstrap.dto';
import { GetUnifiedVendorOverviewDto } from './dto/get-unified-vendor-overview.dto';
import { captureServiceResponse } from './utils/capture-service-response.utils';
import { NotificationService } from 'src/notification/notification.service';
import { UserService } from 'src/user/user.service';
import { WalletService } from 'src/wallet/wallet.service';
import { VendorService } from 'src/vendor/vendor.service';
import { BannerService } from 'src/banner/banner.service';
import { ItemService } from 'src/item/item.service';
import { CategoryService } from 'src/category/category.service';
import { CityService } from 'src/city/city.service';
import { PosterService } from 'src/poster/poster.service';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';
import { CoinImageService } from 'src/coin-image/coin-image.service';
import { ShopTimingService } from 'src/shop-timing/shop-timing.service';
import {
  fetchCustomerExistingRating,
  fetchShopTimings,
  fetchUnifiedVendorProfile,
  formatUnifiedVendorProfile,
} from './utils/unified-common.utils';
import {
  fetchActiveVendorCategories,
  fetchLastDeliveredOrder,
  fetchPaginatedStoreItems,
  fetchStoreItemsCount,
} from './utils/unified-product.utils';
import {
  fetchActiveVendorServiceOptions,
  fetchLastCompletedBooking,
  fetchPaginatedStoreServices,
  fetchStoreServicesCount,
} from './utils/unified-service.utils';
import {
  fetchPaginatedStoreBanners,
  fetchStoreBannersCount,
} from './utils/unified-banner.utils';
import { BusinessLoadService } from 'src/business-load/business-load.service';

@Injectable()
export class UnifiedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vendorRatingService: VendorRatingService,
    private readonly responseService: ResponseService,
    private readonly metadataService: MetadataService,
    private readonly businessLoadService: BusinessLoadService,
    private readonly notificationService: NotificationService,
    private readonly userService: UserService,
    private readonly walletService: WalletService,
    private readonly vendorService: VendorService,
    private readonly bannerService: BannerService,
    private readonly itemService: ItemService,
    private readonly categoryService: CategoryService,
    private readonly cityService: CityService,
    private readonly posterService: PosterService,
    private readonly vendorSubscriptionService: VendorSubscriptionService,
    private readonly coinImageService: CoinImageService,
    private readonly shopTimingService: ShopTimingService,
  ) {}

  /**
   * Dynamic Unified Vendor Storefront (PRODUCT, SERVICE & BANNER)
   * Resolves categoryType from vendorType and dynamically executes
   * parallel queries tailored for the specific business model.
   */
  async getStorefront({
    vendorId,
    query,
    userId,
    res,
  }: {
    vendorId: string;
    query: GetUnifiedStorefrontQueryDto;
    userId?: string;
    res: Response;
  }) {
    const initialDate = new Date();
    const offset = Number(query.offset ?? 0);
    const limit = Number(query.limit ?? 10);
    const filterId = query.filterId;

    /*----- DB calling via utils: verify vendor existence & profile -----*/
    const vendor = await fetchUnifiedVendorProfile({
      vendorId,
      userId,
      prisma: this.prisma,
    });

    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const categoryType = vendor.vendorType.type;

    /*----- Common section promises across all categories -----*/
    const shopTimingPromise = fetchShopTimings({
      vendorId,
      prisma: this.prisma,
    });
    const ratingSummaryPromise =
      this.vendorRatingService.getVendorRatingSummary(vendorId, categoryType);
    const userRatingPromise = userId
      ? fetchCustomerExistingRating({
          prisma: this.prisma,
          userId,
          vendorId,
        })
      : Promise.resolve(null);
    const businessLoadPromise =
      this.businessLoadService.getVendorBusinessLoad(vendorId);

    let totalCount = 0;
    let dataPayload: Record<string, any> = {};

    /*----- Dynamic dispatch based on VendorCategoryType -----*/
    switch (categoryType) {
      case VendorCategoryType.SERVICE: {
        const [
          shopTiming,
          ratingSummary,
          userRating,
          businessLoad,
          serviceOptions,
          services,
          count,
          lastCompletedBooking,
        ] = await Promise.all([
          shopTimingPromise,
          ratingSummaryPromise,
          userRatingPromise,
          businessLoadPromise,
          fetchActiveVendorServiceOptions({ vendorId, prisma: this.prisma }),
          fetchPaginatedStoreServices({
            vendorId,
            offset,
            limit,
            serviceOptionId: filterId,
            prisma: this.prisma,
          }),
          fetchStoreServicesCount({
            vendorId,
            serviceOptionId: filterId,
            prisma: this.prisma,
          }),
          userId
            ? fetchLastCompletedBooking({
                vendorId,
                userId,
                prisma: this.prisma,
              })
            : Promise.resolve(null),
        ]);

        totalCount = count;
        const formattedVendor = formatUnifiedVendorProfile({
          vendor,
          ratingSummary,
          shopTiming,
          userId,
        });

        dataPayload = {
          categoryType,
          vendor: {
            ...formattedVendor,
            businessLoad,
          },
          businessLoad,
          serviceOptions,
          services,
          lastCompletedBooking,
          userRating,
        };
        break;
      }

      case VendorCategoryType.BANNER: {
        const [
          shopTiming,
          ratingSummary,
          userRating,
          businessLoad,
          banners,
          count,
          lastCompletedBooking,
        ] = await Promise.all([
          shopTimingPromise,
          ratingSummaryPromise,
          userRatingPromise,
          businessLoadPromise,
          fetchPaginatedStoreBanners({
            vendorId,
            offset,
            limit,
            prisma: this.prisma,
          }),
          fetchStoreBannersCount({ vendorId, prisma: this.prisma }),
          userId
            ? fetchLastCompletedBooking({
                vendorId,
                userId,
                prisma: this.prisma,
              })
            : Promise.resolve(null),
        ]);

        totalCount = count;
        const formattedVendor = formatUnifiedVendorProfile({
          vendor,
          ratingSummary,
          shopTiming,
          userId,
        });

        dataPayload = {
          categoryType,
          vendor: {
            ...formattedVendor,
            businessLoad,
          },
          businessLoad,
          banners,
          lastCompletedBooking,
          userRating,
        };
        break;
      }

      case VendorCategoryType.PRODUCT:
      default: {
        const [
          shopTiming,
          ratingSummary,
          userRating,
          businessLoad,
          categories,
          items,
          count,
          lastDeliveredOrder,
        ] = await Promise.all([
          shopTimingPromise,
          ratingSummaryPromise,
          userRatingPromise,
          businessLoadPromise,
          fetchActiveVendorCategories({ vendorId, prisma: this.prisma }),
          fetchPaginatedStoreItems({
            vendorId,
            offset,
            limit,
            categoryId: filterId,
            userId,
            prisma: this.prisma,
          }),
          fetchStoreItemsCount({
            vendorId,
            categoryId: filterId,
            prisma: this.prisma,
          }),
          userId
            ? fetchLastDeliveredOrder({
                prisma: this.prisma,
                userId,
                vendorId,
              })
            : Promise.resolve(null),
        ]);

        totalCount = count;
        const formattedVendor = formatUnifiedVendorProfile({
          vendor,
          ratingSummary,
          shopTiming,
          userId,
        });

        dataPayload = {
          categoryType,
          vendor: {
            ...formattedVendor,
            businessLoad,
          },
          businessLoad,
          categories,
          items,
          lastDeliveredOrder,
          userRating,
        };
        break;
      }
    }

    const meta = this.metadataService.createMetaData({
      totalCount,
      offset,
      limit,
      path: `unified/storefront/${vendorId}`,
    });

    return this.responseService.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Unified storefront retrieved successfully',
      data: dataPayload,
      meta,
    });
  }

  /**
   * Unified 1: Customer Account Bundle (Always Authorized)
   * Combines unread notification count, user profile, and wallet in parallel.
   */
  async getCustomerAccount({
  userId,
    res,
  }: {
    userId: string;
    res: Response;
  }) {
    const initialDate = new Date();

    const [unreadRes, userRes, walletRes] = await Promise.all([
      captureServiceResponse<{ unreadCount: number }>((mockRes) =>
        this.notificationService.getUnreadCount({ userId, res: mockRes }),
      ),
      captureServiceResponse((mockRes) =>
        this.userService.getUserById({ userId, res: mockRes }),
      ),
      captureServiceResponse((mockRes) =>
        this.walletService.getWalletForUser({ userId, res: mockRes }),
      ),
    ]);

    return this.responseService.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Customer account data retrieved successfully',
      data: {
        unreadCount: unreadRes.data?.unreadCount ?? 0,
        user: userRes.data,
        wallet: walletRes.data,
      },
    });
  }

  /**
   * Unified 2: Customer Home Feed (Optional Auth)
   * Combines popular vendors, active product banners, popular items,
   * popular categories, and popular product banners in parallel.
   */
  async getCustomerHome({
    query,
    userId,
    userRole,
    res,
  }: {
    query: GetUnifiedCustomerHomeDto;
    userId?: string;
    userRole?: Role;
    res: Response;
  }) {
    const initialDate = new Date();
    const offset = Number(query.offset ?? 0);
    const vendorLimit = Number(query.vendorLimit ?? 100);
    const bannerLimit = Number(query.bannerLimit ?? 10);
    const itemLimit = Number(query.itemLimit ?? 100);
    const categoryLimit = Number(query.categoryLimit ?? 10);
    const popularBannerLimit = Number(query.popularBannerLimit ?? 10);
    const { city, shopCityId } = query;

    const [
      popularVendorsRes,
      productBannersRes,
      popularItemsRes,
      popularCategoriesRes,
      popularProductBannersRes,
    ] = await Promise.all([
      captureServiceResponse((mockRes) =>
        this.vendorService.getPopularVendor({
          offset,
          limit: vendorLimit,
          res: mockRes,
          userId,
          city,
          shopCityId,
        }),
      ),
      captureServiceResponse((mockRes) =>
        this.bannerService.getProductBanner({
          inDateRange: true,
          status: BannerStatus.ACTIVE,
          offset,
          limit: bannerLimit,
          res: mockRes,
          userRole,
          userId,
          city,
          shopCityId,
        }),
      ),
      captureServiceResponse((mockRes) =>
        this.itemService.getPopularItem({
          offset,
          limit: itemLimit,
          res: mockRes,
          userId,
          city,
          shopCityId,
        }),
      ),
      captureServiceResponse((mockRes) =>
        this.categoryService.getPopularCategory({
          offset,
          limit: categoryLimit,
          res: mockRes,
          query: {
            offset: String(offset),
            limit: String(categoryLimit),
            status: Status.ACTIVE,
            city,
            shopCityId,
          },
        }),
      ),
      captureServiceResponse((mockRes) =>
        this.bannerService.getPopularityBanner({
          offset,
          limit: popularBannerLimit,
          res: mockRes,
          bannerType: BannerType.REGULAR,
          userId,
          userRole,
          city,
          shopCityId,
        }),
      ),
    ]);

    return this.responseService.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Customer home feed retrieved successfully',
      data: {
        popularVendors: popularVendorsRes.data,
        productBanners: productBannersRes.data,
        popularItems: popularItemsRes.data,
        popularCategories: popularCategoriesRes.data,
        popularProductBanners: popularProductBannersRes.data,
      },
      meta: {
        popularVendors: popularVendorsRes.meta,
        productBanners: productBannersRes.meta,
        popularItems: popularItemsRes.meta,
        popularCategories: popularCategoriesRes.meta,
        popularProductBanners: popularProductBannersRes.meta,
      },
    });
  }

  /**
   * Unified 3: Customer Bootstrap / Public Config (No Auth)
   * Combines active cities and active customer posters in parallel.
   */
  async getCustomerBootstrap({
    query,
    res,
  }: {
    query: GetUnifiedCustomerBootstrapDto;
    res: Response;
  }) {
    const initialDate = new Date();
    const offset = Number(query.offset ?? 0);
    const limit = Number(query.limit ?? 100);
    const status = query.status ?? Status.ACTIVE;

    const [citiesRes, postersRes] = await Promise.all([
      captureServiceResponse((mockRes) =>
        this.cityService.getCity({
          res: mockRes,
          query: {
            status,
            offset: String(offset),
            limit: String(limit),
          },
          offset,
          limit,
        }),
      ),
      captureServiceResponse((mockRes) =>
        this.posterService.getPoster({
          res: mockRes,
          query: {
            userType: UserType.CUSTOMER,
          },
          offset: 0,
          limit: 50,
        }),
      ),
    ]);

    return this.responseService.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Customer bootstrap data retrieved successfully',
      data: {
        cities: citiesRes.data,
        posters: postersRes.data,
      },
      meta: {
        cities: citiesRes.meta,
        posters: postersRes.meta,
      },
    });
  }

  /**
   * Unified Vendor Overview (Auth Required: VENDOR / STAFF)
   * Always returns: vendor, currentSubscription, shopTimings, ratingSummary.
   * Only for PRODUCT (Street Food) vendors: also returns coinImages, wallet, walletTransactions.
   * For SERVICE and BANNER vendors: skips coinImages, wallet, and walletTransactions.
   */
  async getVendorOverview({
    vendorId,
    walletOwnerUserId,
    query,
    res,
  }: {
    vendorId: string;
    walletOwnerUserId: string;
    query: GetUnifiedVendorOverviewDto;
    res: Response;
  }) {
    const initialDate = new Date();
    const walletOffset = Number(query.walletOffset ?? 0);
    const walletLimit = Number(query.walletLimit ?? 2);

    const [vendorRes, subscriptionRes, shopTimingsRes, ratingRes] =
      await Promise.all([
        captureServiceResponse<{
          vendorType?: { type?: VendorCategoryType };
          [key: string]: unknown;
        }>((mockRes) =>
          this.vendorService.getVendorByVendorId({
            res: mockRes,
            vendorId,
          }),
        ),
        captureServiceResponse((mockRes) =>
          this.vendorSubscriptionService.getVendorSubscriptionforVendor({
            res: mockRes,
            vendorId,
          }),
        ),
        captureServiceResponse((mockRes) =>
          this.shopTimingService.getShopTimingByVendor({
            res: mockRes,
            vendorId,
          }),
        ),
        captureServiceResponse((mockRes) =>
          this.vendorRatingService.getVendorRatings({
            vendorId,
            query: {
              offset: 0,
              limit: 1,
              isOverallSummaryNeeded: true,
              isMyRatingNeeded: false,
              isMyReviewNeeded: false,
              isMyLastTransactionNeeded: false,
            },
            res: mockRes,
          }),
        ),
      ]);

    const categoryType = vendorRes.data?.vendorType?.type;
    const isProductVendor = categoryType === VendorCategoryType.PRODUCT;

    let coinImages: unknown = null;
    let wallet: unknown = null;
    let walletTransactions: unknown = null;
    let walletTransactionsMeta: unknown = undefined;

    if (isProductVendor) {
      const [coinImagesRes, walletRes, walletTxnRes] = await Promise.all([
        captureServiceResponse((mockRes) =>
          this.coinImageService.getCoinImage({ res: mockRes }),
        ),
        captureServiceResponse((mockRes) =>
          this.walletService.getWalletForUser({
            res: mockRes,
            userId: walletOwnerUserId,
          }),
        ),
        captureServiceResponse((mockRes) =>
          this.walletService.getWalletTransaction({
            res: mockRes,
            offset: walletOffset,
            limit: walletLimit,
            origin: 'USER',
            query: {
              startDate: query.startDate,
              endDate: query.endDate,
              userId: walletOwnerUserId,
              vendorId,
            },
          }),
        ),
      ]);

      coinImages = coinImagesRes.data;
      wallet = walletRes.data;
      walletTransactions = walletTxnRes.data;
      walletTransactionsMeta = walletTxnRes.meta;
    }

    return this.responseService.successResponse({
      res,
      initialDate,
      statusCode: 200,
      message: 'Vendor overview retrieved successfully',
      data: {
        categoryType,
        vendor: vendorRes.data,
        currentSubscription: subscriptionRes.data,
        shopTimings: shopTimingsRes.data,
        rating: ratingRes.data,
        coinImages,
        wallet,
        walletTransactions,
      },
      meta: {
        rating: ratingRes.meta,
        ...(walletTransactionsMeta
          ? { walletTransactions: walletTransactionsMeta }
          : {}),
      },
    });
  }
}
