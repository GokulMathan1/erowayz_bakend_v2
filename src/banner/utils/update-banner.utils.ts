import { BannerService } from '../banner.service';
import { UpdateBannerDto } from '../dto/update-banner.dto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  Banner,
  BannerItemImages,
  BannerType,
  KeyWordType,
  OfferType,
  Prisma,
  VendorType,
} from '@prisma/client';
import { createBannerItemImages } from './create-banner.utils';
import { MultipleFileUploadInterface } from 'src/vendor/vendor.service';
import { KeywordService } from 'src/keyword/keyword.service';
import { ProductUnitService } from 'src/product-unit/product-unit.service';
import { VendorSubscriptionService } from 'src/vendor-subscription/vendor-subscription.service';

export const UpdateBannerValidation = async ({
  bannerService,
  body,
  vendorId,
  bannerId,
  keywordService,
  productUnitService,
  vendorSubscriptionService,
}: {
  bannerService: BannerService;
  body: UpdateBannerDto;
  keywordService: KeywordService;
  vendorId: string;
  bannerId: string;
  productUnitService: ProductUnitService;
  vendorSubscriptionService: VendorSubscriptionService;
}) => {
  const { deletedItemImageIds } = body;
  //check banner is associated with vendor
  const banner = await bannerService.checkBannerByVendor({
    vendorId,
    bannerId,
  });
  if (!banner) {
    throw new BadRequestException(
      'Banner not found or not associated with Vendor',
    );
  }

  if (body.productUnitId) {
    const productUnit = await productUnitService.getProductUnitById(
      body.productUnitId,
    );
    if (!productUnit || productUnit.status == 'INACTIVE') {
      throw new BadRequestException('Product Unit is inavlid');
    }
  }

  //check unique name if name is provided
  if (body.name) {
    const bannerByName = await bannerService.checkBannerByName({
      name: body.name,
      vendorId,
    });
    if (bannerByName && bannerByName.id !== bannerId) {
      throw new BadRequestException('Banner name must be unique');
    }
  }

  //checking amount
  checkOfferVal({
    body,
    banner,
  });

  //checking time
  if (
    (body.startDateTime && !body.endDateTime) ||
    (!body.startDateTime && body.endDateTime) ||
    (body.startDateTime && body.endDateTime)
  ) {
    checkTime({
      bannerStartTime: banner.startDateTime,
      bannerEndTime: banner.endDateTime,
      bodyStartTime: body.startDateTime,
      bodyEndTime: body.endDateTime,
    });
  }

  // Check subscription validity & active banner limits
  if (
    body.endDateTime ||
    (body.status === 'ACTIVE' && banner.status !== 'ACTIVE')
  ) {
    const currentVendorSubscription =
      await vendorSubscriptionService.checkCurrentVendorSubscriptionForPlanFeatures(
        { vendorId },
      );

    if (body.endDateTime) {
      const bannerEnd = new Date(body.endDateTime);
      const subEnd = new Date(currentVendorSubscription.endDate);
      if (bannerEnd > subEnd) {
        throw new BadRequestException(
          'Banner end date cannot exceed your current subscription validity.',
        );
      }
    }

    const resultingStatus = body.status ?? banner.status;
    const resultingEnd = body.endDateTime
      ? new Date(body.endDateTime)
      : new Date(banner.endDateTime);
    const isBecomingActive =
      resultingStatus === 'ACTIVE' &&
      resultingEnd >= new Date() &&
      (banner.status !== 'ACTIVE' || new Date(banner.endDateTime) < new Date());

    if (isBecomingActive) {
      const planFeatures =
        currentVendorSubscription.planFeatures as Record<string, any>;
      const bannerLimit = planFeatures['bannerCount'] as number | null;
      if (!bannerLimit) {
        throw new BadRequestException(
          'You are not allowed to access this feature',
        );
      }

      const activeBannersCount = await bannerService.prisma.banner.count({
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
  }

  //check banner fields
  checkBannerFieldsForUpdate({
    bannerType: banner.bannerType,
    body,
    vendorType: banner.vendor.vendorType,
  });

  let deletedBannerItemImages: BannerItemImages[] = [];

  //checking images
  if (deletedItemImageIds && deletedItemImageIds.length > 0) {
    const deletedImages =
      await bannerService.findBannerItemImages(deletedItemImageIds);
    if (deletedImages.length !== deletedItemImageIds.length) {
      throw new BadRequestException(
        'Some of the deleted item Images are invalid',
      );
    }
    deletedBannerItemImages = deletedImages;
  }

  //checking keyWords
  if (body.keyWordIds) {
    const keywordsCount = await keywordService.checkKeyWordCountForRegistration(
      body.keyWordIds,
      banner.vendor.vendorTypeId,
      KeyWordType.BANNER,
    );
    if (keywordsCount !== body.keyWordIds.length) {
      throw new BadRequestException(
        `Aplogies for the reason,Some of the Keywords is not associated with ${banner.vendor.vendorType.name}`,
      );
    }
  }

  return { banner, deletedBannerItemImages };
};

export function checkTime({
  bannerStartTime,
  bannerEndTime,
  bodyStartTime,
  bodyEndTime,
}: {
  bannerStartTime: Date;
  bannerEndTime: Date;
  bodyStartTime?: Date;
  bodyEndTime?: Date;
}) {
  const currentDateTime = new Date();
  const isOfferActive = bannerStartTime <= currentDateTime;

  if (isOfferActive) {
    if (bodyStartTime) {
      throw new ConflictException(
        'You cannot change the start time because the offer is already active or has ended.',
      );
    }
    if (bodyEndTime && bodyEndTime <= currentDateTime) {
      throw new ConflictException(
        'The end time cannot be set in the past for an active offer.',
      );
    }
  }

  if (bodyStartTime && bodyStartTime >= bannerEndTime) {
    throw new ConflictException(
      'The start time must be earlier than the end time.',
    );
  }

  if (bodyEndTime && bodyEndTime <= bannerStartTime) {
    throw new ConflictException(
      'The end time must be later than the start time.',
    );
  }
}

export function checkOfferVal({
  body,
  banner,
}: {
  body: UpdateBannerDto;
  banner: Banner;
}) {
  // Street Food combo banners (PRODUCT) don't have minimum purchase thresholds
  if (banner.bannerType === BannerType.PRODUCT) {
    const offerType = body.offerType || banner.offerType;
    const offerValue =
      body.offerValue !== undefined
        ? Number(body.offerValue)
        : banner.offerValue;

    if (offerType === OfferType.PERCENTAGE && offerValue >= 100) {
      throw new BadRequestException(
        'Offer value should be less than 100 if OfferType is PERCENTAGE.',
      );
    }
    return;
  }

  // Common Shop banners (REGULAR)
  if (
    body.offerType ||
    body.minApplyValue !== undefined ||
    body.offerValue !== undefined
  ) {
    const offerType = body.offerType || banner.offerType;
    const offerValue =
      body.offerValue !== undefined
        ? Number(body.offerValue)
        : banner.offerValue;
    const minApplyValue =
      body.minApplyValue !== undefined
        ? Number(body.minApplyValue)
        : banner.minApplyValue;

    if (
      offerType === OfferType.FLAT &&
      minApplyValue !== null &&
      minApplyValue !== undefined &&
      minApplyValue > 0 &&
      offerValue >= minApplyValue
    ) {
      throw new BadRequestException(
        'Offer value should be less than Minimum Purchase Value if OfferType is FLAT.',
      );
    }

    if (offerType === OfferType.PERCENTAGE && offerValue >= 100) {
      throw new BadRequestException(
        'Offer value should be less than 100 if OfferType is PERCENTAGE.',
      );
    }
  }
}

export function checkBannerFieldsForUpdate({
  bannerType,
  body,
  vendorType,
}: {
  bannerType: BannerType;
  body: UpdateBannerDto;
  vendorType: VendorType;
}) {
  if (bannerType === 'PRODUCT') {
    if (body.qty || body.originalPricePerUnit || body.productUnitId) {
      throw new BadRequestException(
        `Quantity, Original Price Per Unit, and Product Unit should not be provided for ${vendorType.name}.`,
      );
    }
  }
}

export const buildUpdateBannerData = ({
  body,
  bgImageRef,
  bgImageRelativeUrl,
  fgImageRef,
  fgImageRelativeUrl,
  bannerProductImage,
}: {
  body: UpdateBannerDto;
  bgImageRef?: string | undefined;
  bgImageRelativeUrl?: string | undefined;
  fgImageRef?: string | undefined;
  fgImageRelativeUrl?: string | undefined;
  bannerProductImage: MultipleFileUploadInterface | undefined;
}): Prisma.BannerUpdateInput => {
  const {
    name,
    description,
    textColor,
    startDateTime,
    endDateTime,
    bgColor,
    fgImagePosition,
    minApplyValue,
    offerType,
    offerValue,
    status,
    originalPricePerUnit,
    productUnitId,
    keyWordIds,
    title,
    subHeading,
    subTitle,
    nameTamil,
    titleTamil,
    subHeadingTamil,
    subTitleTamil,
    descriptionTamil,
  } = body;

  const updateData: Prisma.BannerUpdateInput = {
    ...(name && { name }),
    ...(nameTamil && { nameTamil }),
    ...(titleTamil && { titleTamil }),
    ...(subHeadingTamil && { subHeadingTamil }),
    ...(subTitleTamil && { subTitleTamil }),
    ...(startDateTime && { startDateTime }),
    ...(endDateTime && { endDateTime }),
    ...(offerType && { offerType }),
    ...(offerValue && { offerValue }),
    ...(minApplyValue !== undefined && { minApplyValue }),
    ...(status && { status }),
    ...(description && { description }),
    ...(descriptionTamil && { descriptionTamil }),
    ...(title && { title }),
    ...(subHeading && { subHeading }),
    ...(textColor && { textColor }),
    ...(bgColor && { bgColor }),
    ...(bgImageRef && { bgImageRef }),
    ...(bgImageRelativeUrl && { bgImageRelativeUrl }),
    ...(fgImageRef && { fgImageRef }),
    ...(fgImageRelativeUrl && { fgImageRelativeUrl }),
    ...(fgImagePosition && { fgImagePosition }),
    ...(originalPricePerUnit && { originalPricePerUnit }),
    ...(productUnitId && {
      productUnit: {
        connect: {
          id: productUnitId,
        },
      },
    }),
    ...(subTitle && { subTitle }),
    bannerItemImages: bannerProductImage
      ? createBannerItemImages(bannerProductImage)
      : {},
    ...(keyWordIds?.length
      ? {
          keyWordBanner: {
            createMany: {
              data: keyWordIds.map((keywordId) => ({
                keywordId,
              })),
            },
          },
        }
      : {}),
  };

  return updateData;
};
