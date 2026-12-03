import { KeyWordType, PrismaClient, Status } from '@prisma/client';

const prisma = new PrismaClient();

const COMMON_SHOP_KEYWORDS = [
  { name: 'Supermarket', tamilName: 'சூப்பர்மார்க்கெட்' },
  { name: 'Grocery Store', tamilName: 'மளிகை கடை' },
  { name: 'Daily Essentials', tamilName: 'அன்றாட தேவைகள்' },
  { name: 'Provisions & Staples', tamilName: 'மளிகை பொருட்கள்' },
  { name: 'Dairy & Beverages', tamilName: 'பால் & குளிர்பானங்கள்' },
  { name: 'Snacks & Bakery', tamilName: 'தின்பண்டங்கள்' },
];

const COMMON_SHOP_BANNER_KEYWORDS = [
  { name: 'Special Offer', tamilName: 'சிறப்பு சலுகை' },
  { name: "Today's Offer", tamilName: 'இன்றைய சலுகை' },
  { name: 'Mega Offer', tamilName: 'மெகா சலுகை' },
  { name: 'Festival Offer', tamilName: 'திருவிழா சலுகை' },
  { name: 'Flat Discount', tamilName: 'நேரடி தள்ளுபடி' },
  { name: 'Limited Time', tamilName: 'குறுகிய நேரம்' },
  { name: 'Value Deal', tamilName: 'மதிப்புள்ள சலுகை' },
  { name: 'Super Saver', tamilName: 'சூப்பர் சேவர்' },
];

async function main() {
  console.log('🌱 Seeding Common Shop Vendor Keywords (9000000004 & 9000000014)...');

  const commonShopType =
    (await prisma.vendorType.findUnique({
      where: { id: '000de1ae-5d4d-48e7-9a5e-fcd6a794b879' },
    })) ??
    (await prisma.vendorType.findFirst({
      where: {
        name: { contains: 'Common Shop', mode: 'insensitive' },
      },
    }));

  if (!commonShopType) {
    throw new Error('Common Shop VendorType not found.');
  }

  const keywordIds: string[] = [];
  for (const kw of COMMON_SHOP_KEYWORDS) {
    const record = await prisma.keyWord.upsert({
      where: {
        vendorTypeId_name: {
          vendorTypeId: commonShopType.id,
          name: kw.name,
        },
      },
      update: {
        tamilName: kw.tamilName,
        keyWordType: KeyWordType.VENDOR_TYPE,
        status: Status.ACTIVE,
      },
      create: {
        name: kw.name,
        tamilName: kw.tamilName,
        vendorTypeId: commonShopType.id,
        keyWordType: KeyWordType.VENDOR_TYPE,
        status: Status.ACTIVE,
      },
    });
    keywordIds.push(record.id);
  }

  for (const kw of COMMON_SHOP_BANNER_KEYWORDS) {
    await prisma.keyWord.upsert({
      where: {
        vendorTypeId_name: {
          vendorTypeId: commonShopType.id,
          name: kw.name,
        },
      },
      update: {
        tamilName: kw.tamilName,
        keyWordType: KeyWordType.BANNER,
        status: Status.ACTIVE,
      },
      create: {
        name: kw.name,
        tamilName: kw.tamilName,
        vendorTypeId: commonShopType.id,
        keyWordType: KeyWordType.BANNER,
        status: Status.ACTIVE,
      },
    });
  }

  const commonShopVendors = await prisma.vendor.findMany({
    where: {
      OR: [
        { id: '152fcde6-1e84-4c15-9ba3-957e3912ac5f' }, // 9000000004 Common Shop Banner Vendor
        { id: 'cd6c4c90-b9d9-458e-a576-fcf243923694' }, // 9000000014 Salem Common Shop Vendor
        { vendorTypeId: commonShopType.id },
      ],
    },
    select: {
      id: true,
      shopInfo: { select: { name: true } },
    },
  });

  if (commonShopVendors.length === 0) {
    console.warn('⚠️ No Common Shop vendors found.');
    return;
  }

  const links = commonShopVendors.flatMap((vendor) =>
    keywordIds.map((keywordId) => ({
      vendorId: vendor.id,
      keywordId,
    })),
  );

  await prisma.serviceVendorKeyword.createMany({
    data: links,
    skipDuplicates: true,
  });

  console.log(
    `✅ Linked ${keywordIds.length} keywords to ${commonShopVendors.length} Common Shop vendor(s):`,
  );
  for (const v of commonShopVendors) {
    console.log(`   - ${v.shopInfo?.name ?? v.id} (${v.id})`);
  }
}

main()
  .catch((e) => {
    console.error('❌ Common Shop keyword seed failed:', e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
