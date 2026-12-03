import { PrismaClient, Status } from '@prisma/client';

const prisma = new PrismaClient();

const FOOD_PREFERENCES = [
  { name: 'Less Spicy', nameTamil: 'குறைந்த காரம்' },
  { name: 'Extra Spicy', nameTamil: 'அதிக காரம்' },
  { name: 'Less Salt', nameTamil: 'குறைந்த உப்பு' },
  { name: 'Less Oil', nameTamil: 'குறைந்த எண்ணெய்' },
  { name: 'No Onion', nameTamil: 'வெங்காயம் வேண்டாம்' },
  { name: 'No Garlic', nameTamil: 'பூண்டு வேண்டாம்' },
  { name: 'For Kids (Mild)', nameTamil: 'குழந்தைகளுக்கு (மென்மையானது)' },
  { name: 'Extra Crispy', nameTamil: 'அதிக மொறுமொறுப்பு' },
  { name: 'Less Sugar', nameTamil: 'குறைந்த சர்க்கரை' },
  { name: 'No Ice', nameTamil: 'ஐஸ் வேண்டாம்' },
  { name: 'Serve Hot', nameTamil: 'சூடாக பரிமாறவும்' },
  { name: 'Separate Packaging', nameTamil: 'தனித்தனி பேக்கிங்' },
];

async function main() {
  console.log('🌱 Seeding bilingual Food Preferences for all active subcategories...');

  const subCategories = await prisma.subCategory.findMany({
    where: { status: Status.ACTIVE },
    select: { id: true, name: true },
  });

  if (subCategories.length === 0) {
    console.warn('⚠️ No ACTIVE subcategories found.');
    return;
  }

  console.log(`Found ${subCategories.length} active subcategories.`);

  const createdPrefIds: string[] = [];

  for (const pref of FOOD_PREFERENCES) {
    const record = await prisma.foodPreference.upsert({
      where: { name: pref.name },
      update: {
        nameTamil: pref.nameTamil,
        isActive: true,
      },
      create: {
        name: pref.name,
        nameTamil: pref.nameTamil,
        isActive: true,
      },
    });
    createdPrefIds.push(record.id);
  }

  // Link every food preference to every active subcategory (idempotent)
  const subCatLinks = createdPrefIds.flatMap((foodPreferenceId) =>
    subCategories.map((sc) => ({
      foodPreferenceId,
      subCategoryId: sc.id,
    })),
  );

  await prisma.foodPreferenceSubCategory.createMany({
    data: subCatLinks,
    skipDuplicates: true,
  });

  // Also enable the first 4 preferences on all existing active items so Customer & Combo UI can test immediately
  const items = await prisma.item.findMany({
    where: { status: Status.ACTIVE },
    select: { id: true },
  });

  if (items.length > 0) {
    const defaultItemPrefIds = createdPrefIds.slice(0, 4);
    const itemLinks = items.flatMap((item) =>
      defaultItemPrefIds.map((foodPreferenceId) => ({
        itemId: item.id,
        foodPreferenceId,
      })),
    );

    await prisma.itemFoodPreference.createMany({
      data: itemLinks,
      skipDuplicates: true,
    });
    console.log(
      `✅ Enabled ${defaultItemPrefIds.length} default preferences on ${items.length} active items.`,
    );
  }

  console.log(
    `✅ Seeded ${createdPrefIds.length} food preferences across ${subCategories.length} subcategories!`,
  );
}

main()
  .catch((e) => {
    console.error('❌ Food preference seed failed:', e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
