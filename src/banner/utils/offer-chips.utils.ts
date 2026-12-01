import { BannerType, OfferType, Prisma } from '@prisma/client';
import { isUuid } from 'src/common/functions/city-filter.utils';
import { PrismaService } from 'src/prisma/prisma.service';

export enum BannerOfferRange {
  PCT_1_10 = 'PCT_1_10',
  PCT_11_20 = 'PCT_11_20',
  PCT_21_30 = 'PCT_21_30',
  PCT_31_40 = 'PCT_31_40',
  PCT_41_50 = 'PCT_41_50',
  PCT_GT_50 = 'PCT_GT_50',
  FLAT_0_50 = 'FLAT_0_50',
  FLAT_51_100 = 'FLAT_51_100',
  FLAT_101_200 = 'FLAT_101_200',
  FLAT_201_300 = 'FLAT_201_300',
  FLAT_GT_300 = 'FLAT_GT_300',
}

export interface OfferChipDefinition {
  key: BannerOfferRange;
  label: string;
  offerType: OfferType;
  minOfferValue: number;
  maxOfferValue: number | null;
}

export const PERCENTAGE_CHIP_DEFINITIONS: OfferChipDefinition[] = [
  {
    key: BannerOfferRange.PCT_1_10,
    label: '1-10%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 1,
    maxOfferValue: 10,
  },
  {
    key: BannerOfferRange.PCT_11_20,
    label: '11-20%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 11,
    maxOfferValue: 20,
  },
  {
    key: BannerOfferRange.PCT_21_30,
    label: '21-30%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 21,
    maxOfferValue: 30,
  },
  {
    key: BannerOfferRange.PCT_31_40,
    label: '31-40%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 31,
    maxOfferValue: 40,
  },
  {
    key: BannerOfferRange.PCT_41_50,
    label: '41-50%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 41,
    maxOfferValue: 50,
  },
  {
    key: BannerOfferRange.PCT_GT_50,
    label: '>50%',
    offerType: OfferType.PERCENTAGE,
    minOfferValue: 51,
    maxOfferValue: null,
  },
];

export const FLAT_CHIP_DEFINITIONS: OfferChipDefinition[] = [
  {
    key: BannerOfferRange.FLAT_0_50,
    label: '₹0-50',
    offerType: OfferType.FLAT,
    minOfferValue: 0,
    maxOfferValue: 50,
  },
  {
    key: BannerOfferRange.FLAT_51_100,
    label: '₹51-100',
    offerType: OfferType.FLAT,
    minOfferValue: 51,
    maxOfferValue: 100,
  },
  {
    key: BannerOfferRange.FLAT_101_200,
    label: '₹101-200',
    offerType: OfferType.FLAT,
    minOfferValue: 101,
    maxOfferValue: 200,
  },
  {
    key: BannerOfferRange.FLAT_201_300,
    label: '₹201-300',
    offerType: OfferType.FLAT,
    minOfferValue: 201,
    maxOfferValue: 300,
  },
  {
    key: BannerOfferRange.FLAT_GT_300,
    label: '>₹300',
    offerType: OfferType.FLAT,
    minOfferValue: 301,
    maxOfferValue: null,
  },
];

const ALL_CHIP_MAP = new Map<BannerOfferRange, OfferChipDefinition>(
  [...PERCENTAGE_CHIP_DEFINITIONS, ...FLAT_CHIP_DEFINITIONS].map((c) => [
    c.key,
    c,
  ]),
);

export function resolveOfferFilter({
  offerRange,
  offerType,
  minOfferValue,
  maxOfferValue,
}: {
  offerRange?: BannerOfferRange;
  offerType?: OfferType;
  minOfferValue?: number;
  maxOfferValue?: number;
}): {
  offerType?: OfferType;
  minOfferValue?: number;
  maxOfferValue?: number;
} {
  if (offerRange) {
    const def = ALL_CHIP_MAP.get(offerRange);
    if (def) {
      return {
        offerType: def.offerType,
        minOfferValue: def.minOfferValue,
        maxOfferValue: def.maxOfferValue ?? undefined,
      };
    }
  }

  return {
    offerType,
    minOfferValue,
    maxOfferValue,
  };
}

interface OfferChipCountsRow {
  pct_1_10: number;
  pct_11_20: number;
  pct_21_30: number;
  pct_31_40: number;
  pct_41_50: number;
  pct_gt_50: number;
  flat_0_50: number;
  flat_51_100: number;
  flat_101_200: number;
  flat_201_300: number;
  flat_gt_300: number;
}

const ROW_KEY_BY_RANGE: Record<BannerOfferRange, keyof OfferChipCountsRow> = {
  [BannerOfferRange.PCT_1_10]: 'pct_1_10',
  [BannerOfferRange.PCT_11_20]: 'pct_11_20',
  [BannerOfferRange.PCT_21_30]: 'pct_21_30',
  [BannerOfferRange.PCT_31_40]: 'pct_31_40',
  [BannerOfferRange.PCT_41_50]: 'pct_41_50',
  [BannerOfferRange.PCT_GT_50]: 'pct_gt_50',
  [BannerOfferRange.FLAT_0_50]: 'flat_0_50',
  [BannerOfferRange.FLAT_51_100]: 'flat_51_100',
  [BannerOfferRange.FLAT_101_200]: 'flat_101_200',
  [BannerOfferRange.FLAT_201_300]: 'flat_201_300',
  [BannerOfferRange.FLAT_GT_300]: 'flat_gt_300',
};

/**
 * Fetches offer range chips with live banner counts for both PERCENTAGE and FLAT
 * in a single PostgreSQL aggregation query, respecting active subscriptions, date range,
 * optional bannerType (REGULAR/PRODUCT), and optional city/shopCityId filter.
 */
export async function fetchBannerOfferChips({
  prisma,
  bannerType,
  city,
  shopCityId,
  inDateRange = true,
  onlyNonZero = true,
}: {
  prisma: PrismaService;
  bannerType?: BannerType;
  city?: string;
  shopCityId?: string;
  inDateRange?: boolean;
  onlyNonZero?: boolean;
}) {
  const now = new Date();
  const conditions: Prisma.Sql[] = [
    Prisma.sql`b."status" = 'ACTIVE'`,
    Prisma.sql`EXISTS (
      SELECT 1 FROM "VendorSubscription" vs
      WHERE vs."vendorId" = b."vendorId"
        AND vs."isActive" = true
        AND vs."endDate" >= ${now}
    )`,
  ];

  if (bannerType) {
    conditions.push(Prisma.sql`b."bannerType" = ${bannerType}::"BannerType"`);
  }

  if (inDateRange) {
    conditions.push(
      Prisma.sql`b."startDateTime" <= ${now} AND b."endDateTime" >= ${now}`,
    );
  }

  const cityTarget = shopCityId || city;
  if (cityTarget) {
    if (isUuid(cityTarget)) {
      conditions.push(Prisma.sql`si."shopCityId" = ${cityTarget}`);
    } else {
      const pattern = `%${cityTarget}%`;
      conditions.push(
        Prisma.sql`(sc."id" = ${cityTarget} OR sc."name" ILIKE ${pattern} OR sc."tamilName" ILIKE ${pattern})`,
      );
    }
  }

  const whereClause = Prisma.join(conditions, ' AND ');

  const [row] = await prisma.$queryRaw<OfferChipCountsRow[]>`
    SELECT
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" BETWEEN 1 AND 10)::int AS pct_1_10,
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" BETWEEN 11 AND 20)::int AS pct_11_20,
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" BETWEEN 21 AND 30)::int AS pct_21_30,
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" BETWEEN 31 AND 40)::int AS pct_31_40,
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" BETWEEN 41 AND 50)::int AS pct_41_50,
      COUNT(*) FILTER (WHERE b."offerType" = 'PERCENTAGE' AND b."offerValue" > 50)::int AS pct_gt_50,
      COUNT(*) FILTER (WHERE b."offerType" = 'FLAT' AND b."offerValue" BETWEEN 0 AND 50)::int AS flat_0_50,
      COUNT(*) FILTER (WHERE b."offerType" = 'FLAT' AND b."offerValue" BETWEEN 51 AND 100)::int AS flat_51_100,
      COUNT(*) FILTER (WHERE b."offerType" = 'FLAT' AND b."offerValue" BETWEEN 101 AND 200)::int AS flat_101_200,
      COUNT(*) FILTER (WHERE b."offerType" = 'FLAT' AND b."offerValue" BETWEEN 201 AND 300)::int AS flat_201_300,
      COUNT(*) FILTER (WHERE b."offerType" = 'FLAT' AND b."offerValue" > 300)::int AS flat_gt_300
    FROM "Banner" b
    INNER JOIN "Vendor" v ON v."id" = b."vendorId"
    LEFT JOIN "ShopInfo" si ON si."vendorId" = v."id"
    LEFT JOIN "ShopCity" sc ON sc."id" = si."shopCityId"
    WHERE ${whereClause}
  `;

  const counts = row ?? {
    pct_1_10: 0,
    pct_11_20: 0,
    pct_21_30: 0,
    pct_31_40: 0,
    pct_41_50: 0,
    pct_gt_50: 0,
    flat_0_50: 0,
    flat_51_100: 0,
    flat_101_200: 0,
    flat_201_300: 0,
    flat_gt_300: 0,
  };

  const mapChips = (defs: OfferChipDefinition[]) => {
    const mapped = defs.map((def) => ({
      ...def,
      count: Number(counts[ROW_KEY_BY_RANGE[def.key]] ?? 0),
    }));
    return onlyNonZero ? mapped.filter((c) => c.count > 0) : mapped;
  };

  return {
    percentageChips: mapChips(PERCENTAGE_CHIP_DEFINITIONS),
    flatChips: mapChips(FLAT_CHIP_DEFINITIONS),
  };
}
