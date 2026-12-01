import { BannerType, OfferType } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  BannerOfferRange,
  fetchBannerOfferChips,
  resolveOfferFilter,
} from './offer-chips.utils';

describe('offer-chips.utils', () => {
  describe('resolveOfferFilter', () => {
    it('resolves PERCENTAGE chip ranges accurately', () => {
      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.PCT_1_10 }),
      ).toEqual({
        offerType: OfferType.PERCENTAGE,
        minOfferValue: 1,
        maxOfferValue: 10,
      });

      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.PCT_11_20 }),
      ).toEqual({
        offerType: OfferType.PERCENTAGE,
        minOfferValue: 11,
        maxOfferValue: 20,
      });

      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.PCT_GT_50 }),
      ).toEqual({
        offerType: OfferType.PERCENTAGE,
        minOfferValue: 51,
        maxOfferValue: undefined,
      });
    });

    it('resolves FLAT chip ranges accurately', () => {
      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.FLAT_0_50 }),
      ).toEqual({
        offerType: OfferType.FLAT,
        minOfferValue: 0,
        maxOfferValue: 50,
      });

      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.FLAT_201_300 }),
      ).toEqual({
        offerType: OfferType.FLAT,
        minOfferValue: 201,
        maxOfferValue: 300,
      });

      expect(
        resolveOfferFilter({ offerRange: BannerOfferRange.FLAT_GT_300 }),
      ).toEqual({
        offerType: OfferType.FLAT,
        minOfferValue: 301,
        maxOfferValue: undefined,
      });
    });

    it('falls back to explicit offerType, minOfferValue, maxOfferValue when offerRange is omitted', () => {
      expect(
        resolveOfferFilter({
          offerType: OfferType.FLAT,
          minOfferValue: 25,
          maxOfferValue: 75,
        }),
      ).toEqual({
        offerType: OfferType.FLAT,
        minOfferValue: 25,
        maxOfferValue: 75,
      });
    });
  });

  describe('fetchBannerOfferChips', () => {
    it('executes a single query and returns separate percentageChips and flatChips', async () => {
      const prismaMock = {
        $queryRaw: jest.fn().mockResolvedValue([
          {
            pct_1_10: 4,
            pct_11_20: 0,
            pct_21_30: 2,
            pct_31_40: 0,
            pct_41_50: 0,
            pct_gt_50: 1,
            flat_0_50: 5,
            flat_51_100: 0,
            flat_101_200: 3,
            flat_201_300: 0,
            flat_gt_300: 0,
          },
        ]),
      } as unknown as PrismaService;

      const result = await fetchBannerOfferChips({
        prisma: prismaMock,
        bannerType: BannerType.REGULAR,
        city: 'Erode',
        onlyNonZero: true,
      });

      expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
      expect(result.percentageChips).toEqual([
        expect.objectContaining({
          key: BannerOfferRange.PCT_1_10,
          label: '1-10%',
          count: 4,
        }),
        expect.objectContaining({
          key: BannerOfferRange.PCT_21_30,
          label: '21-30%',
          count: 2,
        }),
        expect.objectContaining({
          key: BannerOfferRange.PCT_GT_50,
          label: '>50%',
          count: 1,
        }),
      ]);
      expect(result.flatChips).toEqual([
        expect.objectContaining({
          key: BannerOfferRange.FLAT_0_50,
          label: '₹0-50',
          count: 5,
        }),
        expect.objectContaining({
          key: BannerOfferRange.FLAT_101_200,
          label: '₹101-200',
          count: 3,
        }),
      ]);
    });

    it('returns all chips including zero counts when onlyNonZero is false', async () => {
      const prismaMock = {
        $queryRaw: jest.fn().mockResolvedValue([undefined]),
      } as unknown as PrismaService;

      const result = await fetchBannerOfferChips({
        prisma: prismaMock,
        onlyNonZero: false,
      });

      expect(result.percentageChips).toHaveLength(6);
      expect(result.flatChips).toHaveLength(5);
      expect(result.percentageChips.every((c) => c.count === 0)).toBe(true);
      expect(result.flatChips.every((c) => c.count === 0)).toBe(true);
    });
  });
});
