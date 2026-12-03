import { KeyWordType, PrismaClient, Status, VendorCategoryType } from '@prisma/client';

const prisma = new PrismaClient();

const SERVICE_KEYWORDS = [
  { name: 'Puncture Shop', tamilName: 'பஞ்சர் கடை' },
  { name: 'Mobile Puncture', tamilName: 'மொபைல் பஞ்சர்' },
  { name: 'General Service', tamilName: 'பொது சேவை' },
  { name: 'Tubeless Tyre Repair', tamilName: 'டியூப்லெஸ் டயர் பழுது' },
  { name: '24x7 Roadside Assistance', tamilName: '24 மணி நேர சாலை உதவி' },
  { name: 'Two Wheeler Puncture', tamilName: 'இரு சக்கர வாகன பஞ்சர்' },
  { name: 'Car Tyre Puncture', tamilName: 'கார் டயர் பஞ்சர்' },
  { name: 'Nitrogen Air Fill', tamilName: 'நைட்ரஜன் காற்று' },
];

async function main() {
  console.log('🌱 Seeding Service Vendor Keywords...');

  const punctureType =
    (await prisma.vendorType.findUnique({
      where: { id: 'eedcf593-6037-4a58-aa5a-64a296bcebed' },
    })) ??
    (await prisma.vendorType.findFirst({
      where: {
        OR: [
          { name: { contains: 'Puncture', mode: 'insensitive' } },
          { type: VendorCategoryType.SERVICE },
        ],
      },
    }));

  if (!punctureType) {
    throw new Error('Puncture / SERVICE VendorType not found.');
  }

  const keywordIds: string[] = [];
  for (const kw of SERVICE_KEYWORDS) {
    const record = await prisma.keyWord.upsert({
      where: {
        vendorTypeId_name: {
          vendorTypeId: punctureType.id,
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
        vendorTypeId: punctureType.id,
        keyWordType: KeyWordType.VENDOR_TYPE,
        status: Status.ACTIVE,
      },
    });
    keywordIds.push(record.id);
  }

  const serviceVendors = await prisma.vendor.findMany({
    where: {
      OR: [
        { id: '20406083-bbb1-4207-ac89-4b7d6802bf76' }, // Quick Puncture & Tyre Repair
        { id: '68c43182-ad83-45b4-9120-d59d50afca15' }, // Madurai 24x7 Tyre & Puncture Care
        { vendorTypeId: punctureType.id },
      ],
    },
    select: {
      id: true,
      shopInfo: { select: { name: true } },
    },
  });

  if (serviceVendors.length === 0) {
    console.warn('⚠️ No Puncture / Service vendors found.');
    return;
  }

  const links = serviceVendors.flatMap((vendor) =>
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
    `✅ Linked ${keywordIds.length} keywords to ${serviceVendors.length} service vendor(s):`,
  );
  for (const v of serviceVendors) {
    console.log(`   - ${v.shopInfo?.name ?? v.id} (${v.id})`);
  }
}

main()
  .catch((e) => {
    console.error('❌ Service keyword seed failed:', e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
