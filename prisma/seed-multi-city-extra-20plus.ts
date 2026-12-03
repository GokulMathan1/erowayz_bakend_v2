import {
  BannerStatus,
  BannerType,
  OfferType,
  PrismaClient,
  ProductStatus,
  Status,
} from '@prisma/client';

const prisma = new PrismaClient();

async function ensureExtraCategory(
  vendorTypeId: string,
  catName: string,
  subName: string,
) {
  let category = await prisma.category.findFirst({
    where: { vendorTypeId, name: { equals: catName, mode: 'insensitive' } },
  });
  if (!category) {
    category = await prisma.category.create({
      data: {
        name: catName,
        vendorTypeId,
        imageRef: `https://placehold.co/200x200?text=${encodeURIComponent(catName)}`,
        relativeUrl: `/seed/categories/${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
        status: Status.ACTIVE,
      },
    });
  }

  let subCategory = await prisma.subCategory.findFirst({
    where: {
      categoryId: category.id,
      name: { equals: subName, mode: 'insensitive' },
    },
  });
  if (!subCategory) {
    subCategory = await prisma.subCategory.create({
      data: {
        name: subName,
        categoryId: category.id,
        imageRef: `https://placehold.co/200x200?text=${encodeURIComponent(subName)}`,
        relativeUrl: `/seed/subcategories/${subName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
        status: Status.ACTIVE,
      },
    });
  }

  return { category, subCategory };
}

async function seedExtraItemsAndBanners(
  mobile: string,
  cityLabel: string,
  extraCatName: string,
  extraSubName: string,
  itemPrefix: string,
  unitId: string,
) {
  const user = await prisma.user.findUnique({
    where: { mobile },
    include: { vendor: true },
  });
  if (!user?.vendor) {
    console.warn(`⚠️ Skipping ${mobile} (${cityLabel}) — vendor not found.`);
    return;
  }

  const vendorId = user.vendor.id;
  const vendorTypeId = user.vendor.vendorTypeId;
  const { category, subCategory } = await ensureExtraCategory(
    vendorTypeId,
    extraCatName,
    extraSubName,
  );

  // 1. Upsert 15 extra items (bringing total to 27 items per vendor)
  const itemIds: string[] = [];
  for (let i = 1; i <= 15; i++) {
    const name = `${itemPrefix} Special #${i}`;
    const isAvailable = i % 5 !== 0; // 12 AVAILABLE, 3 OUT_OF_STOCK
    const item = await prisma.item.upsert({
      where: { name_vendorId: { name, vendorId } },
      update: {},
      create: {
        name,
        description: `${name} from ${cityLabel} test catalog`,
        price: 50 + i * 15,
        discountPrice: i % 2 === 0 ? 45 + i * 15 : null,
        vendorId,
        categoryId: category.id,
        subCategoryId: subCategory.id,
        productUnitId: unitId,
        dailyTotalQty: 60,
        remainingQty: isAvailable ? 45 : 0,
        productstatus: isAvailable
          ? ProductStatus.AVAILABLE
          : ProductStatus.OUT_OF_STOCK,
        status: Status.ACTIVE,
      },
    });
    itemIds.push(item.id);
  }

  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + 20);

  // 2. Upsert 20 extra PRODUCT banners (total 26 PRODUCT banners -> limit=20 has 2 pages!)
  for (let i = 1; i <= 20; i++) {
    const name = `${cityLabel} Product Combo #${i}`;
    const banner = await prisma.banner.upsert({
      where: { name_vendorId: { name, vendorId } },
      update: {},
      create: {
        name,
        title: `${cityLabel} Combo Deal #${i}`,
        subHeading: `Save ${10 + (i % 15)}% today`,
        description: `Pagination test combo #${i} in ${cityLabel}`,
        vendorId,
        bannerType: BannerType.PRODUCT,
        offerType: i % 2 === 0 ? OfferType.FLAT : OfferType.PERCENTAGE,
        offerValue: i % 2 === 0 ? 25 + i * 2 : 10 + (i % 15),
        minApplyValue: 100,
        originalPricePerUnit: 150 + i * 10,
        qty: 1,
        productUnitId: unitId,
        startDateTime: now,
        endDateTime: endDate,
        bgColor: '#FFF3CD',
        textColor: '#664D03',
        status: BannerStatus.ACTIVE,
      },
    });

    const itemA = itemIds[(i - 1) % itemIds.length];
    const itemB = itemIds[i % itemIds.length];
    await prisma.bannerItem.createMany({
      data: [
        { bannerId: banner.id, itemId: itemA, quantity: 1 },
        { bannerId: banner.id, itemId: itemB, quantity: 1 },
      ],
      skipDuplicates: true,
    });
  }

  // 3. Upsert 5 extra REGULAR banners
  for (let i = 1; i <= 5; i++) {
    const name = `${cityLabel} Regular Promo #${i}`;
    await prisma.banner.upsert({
      where: { name_vendorId: { name, vendorId } },
      update: {},
      create: {
        name,
        title: name,
        subHeading: `Min order ₹${100 + i * 25}`,
        vendorId,
        bannerType: BannerType.REGULAR,
        offerType: OfferType.FLAT,
        offerValue: 20 + i * 5,
        minApplyValue: 100 + i * 25,
        startDateTime: now,
        endDateTime: endDate,
        bgColor: '#D1E7DD',
        textColor: '#0F5132',
        status: BannerStatus.ACTIVE,
      },
    });
  }

  console.log(`✅ ${cityLabel} (${mobile}): +15 items, +20 PRODUCT banners, +5 REGULAR banners`);
}

async function seedExtraServicesAndBanners(mobile: string, cityLabel: string) {
  const user = await prisma.user.findUnique({
    where: { mobile },
    include: { vendor: true },
  });
  if (!user?.vendor) {
    console.warn(`⚠️ Skipping ${mobile} (${cityLabel}) — vendor not found.`);
    return;
  }

  const vendorId = user.vendor.id;
  const serviceOption = await prisma.serviceOption.findFirst({
    where: { vendorTypeId: user.vendor.vendorTypeId, status: Status.ACTIVE },
  });
  if (!serviceOption) {
    console.warn(`⚠️ No ServiceOption found for ${cityLabel} puncture vendor.`);
    return;
  }

  // 1. Upsert 15 extra services (bringing total to 27 services)
  for (let i = 1; i <= 15; i++) {
    const name = `${cityLabel} Tyre Service #${i}`;
    await prisma.service.upsert({
      where: {
        name_vendorId_serviceOptionId: {
          name,
          vendorId,
          serviceOptionId: serviceOption.id,
        },
      },
      update: {},
      create: {
        name,
        description: `Roadside tyre & puncture service package #${i} in ${cityLabel}`,
        serviceOptionId: serviceOption.id,
        vendorId,
        status: Status.ACTIVE,
        vendorSubService: {
          create: [
            { name: `Standard Tier #${i}`, price: 90 + i * 10 },
            { name: `Express Tier #${i}`, price: 150 + i * 15 },
          ],
        },
      },
    });
  }

  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + 20);

  // 2. Upsert 15 extra REGULAR banners (bringing total to 27 banners)
  for (let i = 1; i <= 15; i++) {
    const name = `${cityLabel} Service Offer #${i}`;
    await prisma.banner.upsert({
      where: { name_vendorId: { name, vendorId } },
      update: {},
      create: {
        name,
        title: name,
        subHeading: `Min service ₹${100 + i * 15}`,
        vendorId,
        bannerType: BannerType.REGULAR,
        offerType: i % 2 === 0 ? OfferType.FLAT : OfferType.PERCENTAGE,
        offerValue: i % 2 === 0 ? 30 + i * 5 : 10 + (i % 15),
        minApplyValue: 100 + i * 15,
        startDateTime: now,
        endDateTime: endDate,
        bgColor: '#F8D7DA',
        textColor: '#842029',
        status: BannerStatus.ACTIVE,
      },
    });
  }

  console.log(`✅ ${cityLabel} (${mobile}): +15 services (+30 sub-services), +15 REGULAR banners`);
}

async function main() {
  console.log('🌱 Adding 20+ extra items, banners, and services to multi-city vendors...');

  const unit = await prisma.productUnit.findFirst({
    where: { status: Status.ACTIVE },
  });
  if (!unit) {
    throw new Error('No active ProductUnit found. Run seed:multi-city first.');
  }

  await seedExtraItemsAndBanners(
    '9000000012',
    'Coimbatore',
    'Kovai Combos & Beverages',
    'Cold Drinks & Meals',
    'Kovai',
    unit.id,
  );

  await seedExtraItemsAndBanners(
    '9000000014',
    'Salem',
    'Salem Household & Snacks',
    'Packaged Foods',
    'Salem',
    unit.id,
  );

  await seedExtraServicesAndBanners('9000000013', 'Madurai');

  console.log('✅ Done! All 3 multi-city vendors now have 25+ records across items, banners, and services.');
}

main()
  .catch((e) => {
    console.error('❌ Extra seed failed:', e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
