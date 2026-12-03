import {
  BannerStatus,
  BannerType,
  OfferType,
  PaymentMethod,
  Prisma,
  PrismaClient,
  ProductStatus,
  Role,
  Status,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const TEST_MOBILES = ['9000000012', '9000000013', '9000000014'];

async function ensureCity(
  tx: Prisma.TransactionClient,
  name: string,
  tamilName: string,
) {
  const existing = await tx.shopCity.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
  });
  if (existing) return existing;

  return tx.shopCity.create({
    data: { name, tamilName, status: Status.ACTIVE },
  });
}

async function ensureProductUnit(tx: Prisma.TransactionClient) {
  const existing = await tx.productUnit.findFirst({
    where: { status: Status.ACTIVE },
  });
  if (existing) return existing;

  return tx.productUnit.create({
    data: {
      name: 'PIECE',
      tamilName: 'துண்டு',
      status: Status.ACTIVE,
    },
  });
}

async function ensureCategoryAndSub(
  tx: Prisma.TransactionClient,
  vendorTypeId: string,
  catName: string,
  subName: string,
) {
  let category = await tx.category.findFirst({
    where: { vendorTypeId, name: { equals: catName, mode: 'insensitive' } },
  });
  if (!category) {
    category = await tx.category.create({
      data: {
        name: catName,
        vendorTypeId,
        imageRef: `https://placehold.co/200x200?text=${encodeURIComponent(catName)}`,
        relativeUrl: `/seed/categories/${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
        status: Status.ACTIVE,
      },
    });
  }

  let subCategory = await tx.subCategory.findFirst({
    where: {
      categoryId: category.id,
      name: { equals: subName, mode: 'insensitive' },
    },
  });
  if (!subCategory) {
    subCategory = await tx.subCategory.create({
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

async function main() {
  console.log('🌱 Seeding multi-city test vendors, items, combos, banners & services...');

  const hashedPassword = await bcrypt.hash('12345678', 10);
  const now = new Date();
  const subEndDate = new Date(now);
  subEndDate.setDate(subEndDate.getDate() + 30);
  const bannerEndDate = new Date(now);
  bannerEndDate.setDate(bannerEndDate.getDate() + 15);

  await prisma.$transaction(async (tx) => {
    // 1. Idempotent cleanup of ONLY the 3 multi-city test users
    const existingUsers = await tx.user.findMany({
      where: { mobile: { in: TEST_MOBILES } },
      select: { id: true, vendor: { select: { id: true } } },
    });
    const vendorIds = existingUsers.flatMap((u) =>
      u.vendor ? [u.vendor.id] : [],
    );
    const userIds = existingUsers.map((u) => u.id);

    if (vendorIds.length > 0) {
      await tx.bannerItem.deleteMany({
        where: { banner: { vendorId: { in: vendorIds } } },
      });
      await tx.banner.deleteMany({ where: { vendorId: { in: vendorIds } } });
      await tx.item.deleteMany({ where: { vendorId: { in: vendorIds } } });
      await tx.service.deleteMany({ where: { vendorId: { in: vendorIds } } });
      await tx.vendorServiceOption.deleteMany({
        where: { vendorId: { in: vendorIds } },
      });
      await tx.vendorSubscription.deleteMany({
        where: { vendorId: { in: vendorIds } },
      });
      await tx.shopInfo.deleteMany({ where: { vendorId: { in: vendorIds } } });
      await tx.vendor.deleteMany({ where: { id: { in: vendorIds } } });
    }
    if (userIds.length > 0) {
      await tx.wallet.deleteMany({ where: { userId: { in: userIds } } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
    }

    // 2. Resolve existing VendorTypes (fallback to name match)
    const streetFoodType =
      (await tx.vendorType.findFirst({
        where: {
          OR: [
            { id: '50fe09e5-cb08-45f8-9f61-ae69bf1e8478' },
            { name: { contains: 'Street Food', mode: 'insensitive' } },
          ],
        },
      })) ?? (await tx.vendorType.findFirst());

    const commonShopType = await tx.vendorType.findFirst({
      where: {
        OR: [
          { id: '000de1ae-5d4d-48e7-9a5e-fcd6a794b879' },
          { name: { contains: 'Common Shop', mode: 'insensitive' } },
        ],
      },
    });

    const punctureType = await tx.vendorType.findFirst({
      where: {
        OR: [
          { id: 'eedcf593-6037-4a58-aa5a-64a296bcebed' },
          { name: { contains: 'Puncture', mode: 'insensitive' } },
        ],
      },
    });

    if (!streetFoodType || !commonShopType || !punctureType) {
      throw new Error(
        'Missing one or more VendorTypes (Street Food / Common Shop / Puncture Service). Run base seed first.',
      );
    }

    // 3. Ensure 3 different cities (separate from Erode)
    const coimbatore = await ensureCity(tx, 'Coimbatore', 'கோயம்புத்தூர்');
    const salem = await ensureCity(tx, 'Salem', 'சேலம்');
    const madurai = await ensureCity(tx, 'Madurai', 'மதுரை');
    const unit = await ensureProductUnit(tx);

    // =========================================================================
    // VENDOR 1: Street Food Vendor in COIMBATORE (12 items + 2 banners/combos)
    // =========================================================================
    const sfPlan = await tx.subscriptionPlan.findFirst({
      where: { vendorTypeId: streetFoodType.id, status: Status.ACTIVE },
      orderBy: { price: 'desc' },
    });

    const sfUser = await tx.user.create({
      data: {
        name: 'Coimbatore Street Food Vendor',
        mobile: '9000000012',
        email: 'streetfood.cbe@eroways.com',
        role: Role.VENDOR,
        password: hashedPassword,
        wallet: { create: { balance: 1500 } },
        vendor: {
          create: {
            vendorTypeId: streetFoodType.id,
            paymentMethod: [
              PaymentMethod.CASH,
              PaymentMethod.JUSPAY,
              PaymentMethod.COINS,
            ],
            shopInfo: {
              create: {
                name: 'Kovai Hot Tiffin & Chaats',
                address: '24 RS Puram DB Road',
                shopCityId: coimbatore.id,
                pincode: '641002',
                latitude: 11.0086,
                longitude: 76.9504,
                isShopOpen: true,
              },
            },
          },
        },
      },
      include: { vendor: true },
    });

    const sfVendorId = sfUser.vendor!.id;

    if (sfPlan) {
      await tx.vendorSubscription.create({
        data: {
          vendorId: sfVendorId,
          planId: sfPlan.id,
          planName: sfPlan.name,
          planFeatures: sfPlan.features as Prisma.InputJsonValue,
          planBillingPeriod: sfPlan.billingPeriod,
          planPrice: sfPlan.price,
          planDiscountPrice: sfPlan.discountPrice,
          startDate: now,
          endDate: subEndDate,
          isActive: true,
        },
      });
    }

    const sfServiceOpts = await tx.serviceOption.findMany({
      where: { vendorTypeId: streetFoodType.id, status: Status.ACTIVE },
    });
    for (const opt of sfServiceOpts) {
      await tx.vendorServiceOption.create({
        data: {
          vendorId: sfVendorId,
          serviceOptionId: opt.id,
          status: Status.ACTIVE,
        },
      });
    }

    const sfCat1 = await ensureCategoryAndSub(
      tx,
      streetFoodType.id,
      'South Indian Tiffin',
      'Dosa & Idli',
    );
    const sfCat2 = await ensureCategoryAndSub(
      tx,
      streetFoodType.id,
      'Evening Chaats',
      'Hot Snacks',
    );

    const sfItemsData = [
      { name: 'Kovai Ghee Roast', price: 90, discountPrice: 80, cat: sfCat1, status: ProductStatus.AVAILABLE },
      { name: 'Mini Podi Idli (6 pcs)', price: 60, discountPrice: 55, cat: sfCat1, status: ProductStatus.AVAILABLE },
      { name: 'Masala Dosa', price: 75, discountPrice: 65, cat: sfCat1, status: ProductStatus.AVAILABLE },
      { name: 'Onion Uttapam', price: 80, discountPrice: null, cat: sfCat1, status: ProductStatus.AVAILABLE },
      { name: 'Mushroom Kothu Parotta', price: 140, discountPrice: 120, cat: sfCat1, status: ProductStatus.AVAILABLE },
      { name: 'Egg Veechu Parotta', price: 110, discountPrice: 95, cat: sfCat1, status: ProductStatus.OUT_OF_STOCK },
      { name: 'Pani Puri (8 pcs)', price: 45, discountPrice: 40, cat: sfCat2, status: ProductStatus.AVAILABLE },
      { name: 'Bhel Puri', price: 50, discountPrice: null, cat: sfCat2, status: ProductStatus.AVAILABLE },
      { name: 'Masala Pav Bhaji', price: 95, discountPrice: 85, cat: sfCat2, status: ProductStatus.AVAILABLE },
      { name: 'Samosa Chaat', price: 60, discountPrice: 50, cat: sfCat2, status: ProductStatus.AVAILABLE },
      { name: 'Filter Coffee', price: 35, discountPrice: null, cat: sfCat2, status: ProductStatus.AVAILABLE },
      { name: 'Rose Milk Special', price: 55, discountPrice: 45, cat: sfCat2, status: ProductStatus.OUT_OF_STOCK },
    ];

    const createdSfItems: { id: string }[] = [];
    for (const item of sfItemsData) {
      const created = await tx.item.create({
        data: {
          name: item.name,
          description: `${item.name} freshly prepared at Kovai Hot Tiffin & Chaats`,
          price: item.price,
          discountPrice: item.discountPrice,
          vendorId: sfVendorId,
          categoryId: item.cat.category.id,
          subCategoryId: item.cat.subCategory.id,
          productUnitId: unit.id,
          dailyTotalQty: 50,
          remainingQty: item.status === ProductStatus.AVAILABLE ? 40 : 0,
          productstatus: item.status,
          status: Status.ACTIVE,
        },
      });
      createdSfItems.push(created);
    }

    // Street Food: 12 Banners (6 PRODUCT combos + 6 REGULAR offers) for pagination/filter testing
    const sfComboPairs = [
      { name: 'Kovai Tiffin & Coffee Combo', title: 'Ghee Roast + Filter Coffee', idxA: 0, idxB: 10, offer: 20 },
      { name: 'Idli & Chaat Morning Pack', title: 'Mini Podi Idli + Pani Puri', idxA: 1, idxB: 6, offer: 15 },
      { name: 'Masala Dosa Meal Combo', title: 'Masala Dosa + Filter Coffee', idxA: 2, idxB: 10, offer: 10 },
      { name: 'Uttapam & Bhel Duo', title: 'Onion Uttapam + Bhel Puri', idxA: 3, idxB: 7, offer: 18 },
      { name: 'Kothu Parotta Feast', title: 'Mushroom Kothu + Rose Milk', idxA: 4, idxB: 11, offer: 25 },
      { name: 'Evening Pav Bhaji Combo', title: 'Masala Pav Bhaji + Samosa Chaat', idxA: 8, idxB: 9, offer: 12 },
    ];
    for (const c of sfComboPairs) {
      const b = await tx.banner.create({
        data: {
          name: c.name,
          title: c.title,
          subHeading: `Save ${c.offer}% on Combo`,
          description: `Combo deal at Kovai Hot Tiffin & Chaats`,
          vendorId: sfVendorId,
          bannerType: BannerType.PRODUCT,
          offerType: OfferType.PERCENTAGE,
          offerValue: c.offer,
          minApplyValue: 100,
          originalPricePerUnit: 150,
          qty: 1,
          productUnitId: unit.id,
          startDateTime: now,
          endDateTime: bannerEndDate,
          bgColor: '#FFF3CD',
          textColor: '#664D03',
          status: BannerStatus.ACTIVE,
        },
      });
      await tx.bannerItem.createMany({
        data: [
          { bannerId: b.id, itemId: createdSfItems[c.idxA].id, quantity: 1 },
          { bannerId: b.id, itemId: createdSfItems[c.idxB].id, quantity: 1 },
        ],
      });
    }

    const sfRegularOffers = [
      { name: 'Coimbatore Chaat Flat ₹30 Off', offerType: OfferType.FLAT, value: 30, min: 150, status: BannerStatus.ACTIVE },
      { name: 'Kovai Breakfast 15% Off', offerType: OfferType.PERCENTAGE, value: 15, min: 120, status: BannerStatus.ACTIVE },
      { name: 'RS Puram Evening Flat ₹25 Off', offerType: OfferType.FLAT, value: 25, min: 100, status: BannerStatus.ACTIVE },
      { name: 'Weekend Tiffin 20% Off', offerType: OfferType.PERCENTAGE, value: 20, min: 200, status: BannerStatus.ACTIVE },
      { name: 'Student Special Flat ₹40 Off', offerType: OfferType.FLAT, value: 40, min: 180, status: BannerStatus.ACTIVE },
      { name: 'Late Night Snack 10% Off', offerType: OfferType.PERCENTAGE, value: 10, min: 90, status: BannerStatus.INACTIVE },
    ];
    for (const o of sfRegularOffers) {
      await tx.banner.create({
        data: {
          name: o.name,
          title: o.name,
          subHeading: `Min order ₹${o.min}`,
          vendorId: sfVendorId,
          bannerType: BannerType.REGULAR,
          offerType: o.offerType,
          offerValue: o.value,
          minApplyValue: o.min,
          startDateTime: now,
          endDateTime: bannerEndDate,
          bgColor: '#D1E7DD',
          textColor: '#0F5132',
          status: o.status,
        },
      });
    }

    // =========================================================================
    // VENDOR 2: Common Shop Vendor in SALEM (12 items + 2 banners/combos)
    // =========================================================================
    const csPlan = await tx.subscriptionPlan.findFirst({
      where: { vendorTypeId: commonShopType.id, status: Status.ACTIVE },
      orderBy: { price: 'desc' },
    });

    const csUser = await tx.user.create({
      data: {
        name: 'Salem Common Shop Vendor',
        mobile: '9000000014',
        email: 'commonshop.slm@eroways.com',
        role: Role.VENDOR,
        password: hashedPassword,
        wallet: { create: { balance: 2000 } },
        vendor: {
          create: {
            vendorTypeId: commonShopType.id,
            paymentMethod: [PaymentMethod.CASH, PaymentMethod.JUSPAY],
            shopInfo: {
              create: {
                name: 'Salem Annapoorna Supermart',
                address: '108 Five Roads Junction',
                shopCityId: salem.id,
                pincode: '636004',
                latitude: 11.674,
                longitude: 78.1342,
                isShopOpen: true,
              },
            },
          },
        },
      },
      include: { vendor: true },
    });

    const csVendorId = csUser.vendor!.id;

    if (csPlan) {
      await tx.vendorSubscription.create({
        data: {
          vendorId: csVendorId,
          planId: csPlan.id,
          planName: csPlan.name,
          planFeatures: csPlan.features as Prisma.InputJsonValue,
          planBillingPeriod: csPlan.billingPeriod,
          planPrice: csPlan.price,
          planDiscountPrice: csPlan.discountPrice,
          startDate: now,
          endDate: subEndDate,
          isActive: true,
        },
      });
    }

    const csCat1 = await ensureCategoryAndSub(
      tx,
      commonShopType.id,
      'Groceries & Staples',
      'Rice & Pulses',
    );
    const csCat2 = await ensureCategoryAndSub(
      tx,
      commonShopType.id,
      'Beverages & Dairy',
      'Milk & Juices',
    );

    const csItemsData = [
      { name: 'Ponni Boiled Rice 5kg', price: 340, discountPrice: 310, cat: csCat1, status: ProductStatus.AVAILABLE },
      { name: 'Toor Dal 1kg', price: 165, discountPrice: 150, cat: csCat1, status: ProductStatus.AVAILABLE },
      { name: 'Cold Pressed Gingelly Oil 1L', price: 380, discountPrice: 350, cat: csCat1, status: ProductStatus.AVAILABLE },
      { name: 'Organic Jaggery Powder 500g', price: 75, discountPrice: 65, cat: csCat1, status: ProductStatus.AVAILABLE },
      { name: 'Turmeric Powder 200g', price: 65, discountPrice: null, cat: csCat1, status: ProductStatus.AVAILABLE },
      { name: 'Idli Rava 1kg', price: 70, discountPrice: 60, cat: csCat1, status: ProductStatus.OUT_OF_STOCK },
      { name: 'Aavin Full Cream Milk 500ml', price: 30, discountPrice: null, cat: csCat2, status: ProductStatus.AVAILABLE },
      { name: 'Fresh Curd Cup 400g', price: 40, discountPrice: 35, cat: csCat2, status: ProductStatus.AVAILABLE },
      { name: 'Salem Mango Juice 1L', price: 110, discountPrice: 95, cat: csCat2, status: ProductStatus.AVAILABLE },
      { name: 'Green Tea Pack (25 bags)', price: 140, discountPrice: 120, cat: csCat2, status: ProductStatus.AVAILABLE },
      { name: 'Buttermilk Spiced 200ml', price: 20, discountPrice: null, cat: csCat2, status: ProductStatus.AVAILABLE },
      { name: 'Almond Milk 1L', price: 220, discountPrice: 199, cat: csCat2, status: ProductStatus.OUT_OF_STOCK },
    ];

    const createdCsItems: { id: string }[] = [];
    for (const item of csItemsData) {
      const created = await tx.item.create({
        data: {
          name: item.name,
          description: `${item.name} available at Salem Annapoorna Supermart`,
          price: item.price,
          discountPrice: item.discountPrice,
          vendorId: csVendorId,
          categoryId: item.cat.category.id,
          subCategoryId: item.cat.subCategory.id,
          productUnitId: unit.id,
          dailyTotalQty: 100,
          remainingQty: item.status === ProductStatus.AVAILABLE ? 80 : 0,
          productstatus: item.status,
          status: Status.ACTIVE,
        },
      });
      createdCsItems.push(created);
    }

    // Common Shop: 12 Banners (6 PRODUCT combos + 6 REGULAR offers)
    const csComboPairs = [
      { name: 'Salem Kitchen Essentials Combo', title: 'Ponni Rice + Toor Dal', idxA: 0, idxB: 1, offer: 50 },
      { name: 'Oil & Jaggery Health Pack', title: 'Gingelly Oil + Organic Jaggery', idxA: 2, idxB: 3, offer: 40 },
      { name: 'Morning Dairy Duo', title: 'Full Cream Milk + Fresh Curd', idxA: 6, idxB: 7, offer: 15 },
      { name: 'Spice & Rava Combo', title: 'Turmeric Powder + Idli Rava', idxA: 4, idxB: 5, offer: 20 },
      { name: 'Summer Cooler Pack', title: 'Salem Mango Juice + Buttermilk', idxA: 8, idxB: 10, offer: 25 },
      { name: 'Wellness Beverage Combo', title: 'Green Tea + Almond Milk', idxA: 9, idxB: 11, offer: 35 },
    ];
    for (const c of csComboPairs) {
      const b = await tx.banner.create({
        data: {
          name: c.name,
          title: c.title,
          subHeading: `Flat ₹${c.offer} Off on Combo`,
          vendorId: csVendorId,
          bannerType: BannerType.PRODUCT,
          offerType: OfferType.FLAT,
          offerValue: c.offer,
          minApplyValue: 100,
          originalPricePerUnit: 300,
          qty: 1,
          productUnitId: unit.id,
          startDateTime: now,
          endDateTime: bannerEndDate,
          bgColor: '#CFE2FF',
          textColor: '#084298',
          status: BannerStatus.ACTIVE,
        },
      });
      await tx.bannerItem.createMany({
        data: [
          { bannerId: b.id, itemId: createdCsItems[c.idxA].id, quantity: 1 },
          { bannerId: b.id, itemId: createdCsItems[c.idxB].id, quantity: 1 },
        ],
      });
    }

    const csRegularOffers = [
      { name: 'Salem Super Saver 15%', offerType: OfferType.PERCENTAGE, value: 15, min: 300, status: BannerStatus.ACTIVE },
      { name: 'Five Roads Grocery Flat ₹60 Off', offerType: OfferType.FLAT, value: 60, min: 500, status: BannerStatus.ACTIVE },
      { name: 'Dairy & Beverages 10% Off', offerType: OfferType.PERCENTAGE, value: 10, min: 150, status: BannerStatus.ACTIVE },
      { name: 'Monthly Ration Flat ₹100 Off', offerType: OfferType.FLAT, value: 100, min: 999, status: BannerStatus.ACTIVE },
      { name: 'Fresh Morning Milk 12% Off', offerType: OfferType.PERCENTAGE, value: 12, min: 100, status: BannerStatus.ACTIVE },
      { name: 'Clearance Staples 20% Off', offerType: OfferType.PERCENTAGE, value: 20, min: 250, status: BannerStatus.INACTIVE },
    ];
    for (const o of csRegularOffers) {
      await tx.banner.create({
        data: {
          name: o.name,
          title: o.name,
          subHeading: `Min order ₹${o.min}`,
          vendorId: csVendorId,
          bannerType: BannerType.REGULAR,
          offerType: o.offerType,
          offerValue: o.value,
          minApplyValue: o.min,
          startDateTime: now,
          endDateTime: bannerEndDate,
          bgColor: '#E2E3E5',
          textColor: '#41464B',
          status: o.status,
        },
      });
    }

    // =========================================================================
    // VENDOR 3: Puncture Service Vendor in MADURAI (3 Services + SubServices + Banner)
    // =========================================================================
    const psPlan = await tx.subscriptionPlan.findFirst({
      where: { vendorTypeId: punctureType.id, status: Status.ACTIVE },
      orderBy: { price: 'desc' },
    });

    const psUser = await tx.user.create({
      data: {
        name: 'Madurai Puncture Service Vendor',
        mobile: '9000000013',
        email: 'puncture.mdu@eroways.com',
        role: Role.VENDOR,
        password: hashedPassword,
        wallet: { create: { balance: 1000 } },
        vendor: {
          create: {
            vendorTypeId: punctureType.id,
            paymentMethod: [PaymentMethod.CASH],
            shopInfo: {
              create: {
                name: 'Madurai 24x7 Tyre & Puncture Care',
                address: '72 Mattuthavani Ring Road',
                shopCityId: madurai.id,
                pincode: '625020',
                latitude: 9.9465,
                longitude: 78.1552,
                isShopOpen: true,
              },
            },
          },
        },
      },
      include: { vendor: true },
    });

    const psVendorId = psUser.vendor!.id;

    if (psPlan) {
      await tx.vendorSubscription.create({
        data: {
          vendorId: psVendorId,
          planId: psPlan.id,
          planName: psPlan.name,
          planFeatures: psPlan.features as Prisma.InputJsonValue,
          planBillingPeriod: psPlan.billingPeriod,
          planPrice: psPlan.price,
          planDiscountPrice: psPlan.discountPrice,
          startDate: now,
          endDate: subEndDate,
          isActive: true,
        },
      });
    }

    let psServiceOption = await tx.serviceOption.findFirst({
      where: { vendorTypeId: punctureType.id, status: Status.ACTIVE },
    });
    if (!psServiceOption) {
      psServiceOption = await tx.serviceOption.create({
        data: {
          name: 'On-Spot Puncture & Tyre',
          tamilName: 'உடனடி பஞ்சர் & டயர் சேவை',
          vendorTypeId: punctureType.id,
          description: 'Doorstep & roadside puncture repair',
          status: Status.ACTIVE,
        },
      });
    }

    await tx.vendorServiceOption.create({
      data: {
        vendorId: psVendorId,
        serviceOptionId: psServiceOption.id,
        status: Status.ACTIVE,
      },
    });

    const punctureServices = [
      {
        name: 'Two Wheeler All',
        nameTamil: 'இரு சக்கர வாகனம் அனைத்தும்',
        description: 'Complete two-wheeler tube and tubeless puncture repair',
        status: Status.ACTIVE,
        subs: [
          { name: 'Tube Puncture Patch', price: 80 },
          { name: 'Tubeless Mushroom Patch', price: 150 },
          { name: 'Valve Pin Replacement', price: 60 },
        ],
      },
      {
        name: 'Scooty & Electric Two Wheeler',
        nameTamil: 'ஸ்கூட்டி & மின்சார இருசக்கர வாகனம்',
        description: 'Hub-motor safe tyre & puncture service for scooters and EVs',
        status: Status.ACTIVE,
        subs: [
          { name: 'Scooty Tubeless Repair', price: 130 },
          { name: 'EV Rear Wheel Puncture', price: 220 },
          { name: 'Nitrogen Air Top-up', price: 40 },
        ],
      },
      {
        name: 'Car & SUV Tyre Care',
        nameTamil: 'கார் டயர் சேவை',
        description: 'Four-wheeler roadside puncture & spare wheel change',
        status: Status.ACTIVE,
        subs: [
          { name: 'Car Tubeless Puncture', price: 250 },
          { name: 'Spare Wheel Change', price: 200 },
          { name: '4-Tyre Nitrogen Refill', price: 180 },
        ],
      },
      {
        name: 'Bike Tube Replacement',
        description: 'New inner tube replacement for motorcycles',
        status: Status.ACTIVE,
        subs: [
          { name: 'Front Tube Change', price: 280 },
          { name: 'Rear Tube Change', price: 320 },
        ],
      },
      {
        name: 'Tubeless Rim Seal & Leak Fix',
        description: 'Alloy rim bead cleaning and air leak sealing',
        status: Status.ACTIVE,
        subs: [
          { name: 'Bike Rim Leak Fix', price: 140 },
          { name: 'Car Rim Bead Seal', price: 300 },
        ],
      },
      {
        name: 'Emergency Highway Jumpstart',
        description: 'Battery jumpstart & tyre inflation on Madurai highways',
        status: Status.ACTIVE,
        subs: [
          { name: 'Two Wheeler Jumpstart', price: 180 },
          { name: 'Car Battery Jumpstart', price: 350 },
        ],
      },
      {
        name: 'Auto Rickshaw Tyre Service',
        description: 'Three-wheeler tube & tyre roadside repair',
        status: Status.ACTIVE,
        subs: [
          { name: 'Auto Tube Puncture', price: 120 },
          { name: 'Auto Stepney Swap', price: 150 },
        ],
      },
      {
        name: 'Heavy LCV & Van Puncture',
        description: 'Light commercial vehicle tyre repair',
        status: Status.ACTIVE,
        subs: [
          { name: 'Van Tubeless Repair', price: 350 },
          { name: 'LCV Tube Patch', price: 400 },
        ],
      },
      {
        name: 'Sidewall Mushroom Plug',
        description: 'Heavy-duty internal mushroom plug for deep cuts',
        status: Status.ACTIVE,
        subs: [
          { name: 'Bike Mushroom Plug', price: 190 },
          { name: 'Car Mushroom Plug', price: 380 },
        ],
      },
      {
        name: 'Tyre Pressure & Valve Check',
        description: 'Digital PSI calibration and brass valve replacement',
        status: Status.ACTIVE,
        subs: [
          { name: '2W Nitrogen + Valve', price: 90 },
          { name: '4W Nitrogen + Valve', price: 220 },
        ],
      },
      {
        name: 'Stepney & Lug Nut Assistance',
        description: 'Stuck lug nut removal and spare tyre mounting',
        status: Status.ACTIVE,
        subs: [
          { name: 'Standard Spare Mount', price: 200 },
          { name: 'Jammed Bolt Extraction', price: 350 },
        ],
      },
      {
        name: 'Night-Shift Breakdown Support',
        description: 'After-hours roadside tyre rescue',
        status: Status.INACTIVE,
        subs: [
          { name: 'Night 2W Rescue', price: 300 },
          { name: 'Night 4W Rescue', price: 500 },
        ],
      },
    ];

    for (const svc of punctureServices) {
      await tx.service.create({
        data: {
          name: svc.name,
          nameTamil: svc.nameTamil,
          description: svc.description,
          serviceOptionId: psServiceOption.id,
          vendorId: psVendorId,
          status: svc.status,
          vendorSubService: {
            create: svc.subs.map((s) => ({ name: s.name, price: s.price })),
          },
        },
      });
    }

    const psBanners = [
      { name: 'Madurai Roadside Rescue ₹40 Off', offerType: OfferType.FLAT, value: 40, min: 150, status: BannerStatus.ACTIVE },
      { name: 'Mattuthavani 2W Puncture 20% Off', offerType: OfferType.PERCENTAGE, value: 20, min: 100, status: BannerStatus.ACTIVE },
      { name: 'Car Tubeless Flat ₹60 Off', offerType: OfferType.FLAT, value: 60, min: 250, status: BannerStatus.ACTIVE },
      { name: 'EV Scooty Tyre Care 15% Off', offerType: OfferType.PERCENTAGE, value: 15, min: 120, status: BannerStatus.ACTIVE },
      { name: '4-Tyre Nitrogen Refill ₹30 Off', offerType: OfferType.FLAT, value: 30, min: 150, status: BannerStatus.ACTIVE },
      { name: 'Highway Jumpstart 10% Off', offerType: OfferType.PERCENTAGE, value: 10, min: 180, status: BannerStatus.ACTIVE },
      { name: 'Auto Tyre Repair Flat ₹25 Off', offerType: OfferType.FLAT, value: 25, min: 100, status: BannerStatus.ACTIVE },
      { name: 'Spare Wheel Swap ₹50 Off', offerType: OfferType.FLAT, value: 50, min: 200, status: BannerStatus.ACTIVE },
      { name: 'Alloy Rim Seal 15% Off', offerType: OfferType.PERCENTAGE, value: 15, min: 140, status: BannerStatus.ACTIVE },
      { name: 'Weekend Tyre Checkup 25% Off', offerType: OfferType.PERCENTAGE, value: 25, min: 100, status: BannerStatus.ACTIVE },
      { name: 'LCV Commercial Flat ₹80 Off', offerType: OfferType.FLAT, value: 80, min: 350, status: BannerStatus.ACTIVE },
      { name: 'Midnight Rescue Promo 10% Off', offerType: OfferType.PERCENTAGE, value: 10, min: 250, status: BannerStatus.INACTIVE },
    ];
    for (const o of psBanners) {
      await tx.banner.create({
        data: {
          name: o.name,
          title: o.name,
          subHeading: `Min service ₹${o.min}`,
          vendorId: psVendorId,
          bannerType: BannerType.REGULAR,
          offerType: o.offerType,
          offerValue: o.value,
          minApplyValue: o.min,
          startDateTime: now,
          endDateTime: bannerEndDate,
          bgColor: '#F8D7DA',
          textColor: '#842029',
          status: o.status,
        },
      });
    }
  });

  console.log('✅ Multi-city test seed completed!');
  console.log('   - Coimbatore (Street Food): 9000000012 / 12345678 (12 items, 12 banners: 6 combos + 6 offers)');
  console.log('   - Salem (Common Shop):      9000000014 / 12345678 (12 items, 12 banners: 6 combos + 6 offers)');
  console.log('   - Madurai (Puncture):       9000000013 / 12345678 (12 services, 26 sub-services, 12 banners)');
}

main()
  .catch((e) => {
    console.error('❌ Multi-city seed failed:', e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
