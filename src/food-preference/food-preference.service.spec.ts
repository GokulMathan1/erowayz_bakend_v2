import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { validateFoodPreferenceCreation } from './utils/create-food-preference.utils';
import { validateFoodPreferenceUpdate } from './utils/update-food-preference.utils';
import {
  buildAdminFoodPreferenceWhereFilter,
  buildVendorFoodPreferenceWhereFilter,
  fetchPaginatedFoodPreferencesForSubCategories,
} from './utils/get-food-preference.utils';
import { FoodPreferenceService } from './food-preference.service';
import { validateOrderFoodPreferences } from 'src/order/utils/order.utils';

describe('FoodPreference Many-to-Many Implementation', () => {
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      subCategory: {
        findMany: jest.fn(),
      },
      foodPreference: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
  });

  describe('validateFoodPreferenceCreation', () => {
    it('successfully validates creation with multiple unique subcategories', async () => {
      mockPrisma.subCategory.findMany.mockResolvedValue([
        { id: 'sub-1' },
        { id: 'sub-2' },
      ]);
      mockPrisma.foodPreference.findFirst.mockResolvedValue(null);

      const result = await validateFoodPreferenceCreation({
        prisma: mockPrisma as unknown as PrismaService,
        body: {
          name: '  Less Spicy  ',
          nameTamil: '  காரம் குறைவாக  ',
          subCategoryIds: ['sub-1', 'sub-2', 'sub-1'], // Duplicate sub-1 should deduplicate
        },
      });

      expect(result.trimmedName).toBe('Less Spicy');
      expect(result.trimmedNameTamil).toBe('காரம் குறைவாக');
      expect(result.uniqueSubCategoryIds).toEqual(['sub-1', 'sub-2']);
    });

    it('throws NotFoundException if any subCategory does not exist', async () => {
      mockPrisma.subCategory.findMany.mockResolvedValue([{ id: 'sub-1' }]);

      await expect(
        validateFoodPreferenceCreation({
          prisma: mockPrisma as unknown as PrismaService,
          body: {
            name: 'Less Spicy',
            nameTamil: 'காரம் குறைவாக',
            subCategoryIds: ['sub-1', 'sub-missing'],
          },
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException if a food preference with the same name already exists', async () => {
      mockPrisma.subCategory.findMany.mockResolvedValue([{ id: 'sub-1' }]);
      mockPrisma.foodPreference.findFirst.mockResolvedValue({
        id: 'existing-id',
      });

      await expect(
        validateFoodPreferenceCreation({
          prisma: mockPrisma as unknown as PrismaService,
          body: {
            name: 'Less Spicy',
            nameTamil: 'காரம் குறைவாக',
            subCategoryIds: ['sub-1'],
          },
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('validateFoodPreferenceUpdate', () => {
    it('properly prepares M:N subcategory update structure', async () => {
      mockPrisma.foodPreference.findUnique.mockResolvedValue({
        id: 'pref-1',
        name: 'Less Spicy',
      });
      mockPrisma.foodPreference.findFirst.mockResolvedValue(null);
      mockPrisma.subCategory.findMany.mockResolvedValue([
        { id: 'sub-1' },
        { id: 'sub-3' },
      ]);

      const updateInput = await validateFoodPreferenceUpdate({
        prisma: mockPrisma as unknown as PrismaService,
        id: 'pref-1',
        body: {
          name: 'Extra Spicy',
          subCategoryIds: ['sub-1', 'sub-3'],
        },
      });

      expect(updateInput.name).toBe('Extra Spicy');
      expect(updateInput.subCategories).toEqual({
        deleteMany: {},
        create: [{ subCategoryId: 'sub-1' }, { subCategoryId: 'sub-3' }],
      });
    });
  });

  describe('buildAdminFoodPreferenceWhereFilter', () => {
    it('filters by subCategoryId using relation some filter', () => {
      const where = buildAdminFoodPreferenceWhereFilter({
        query: { subCategoryId: 'sub-1' },
      });

      expect(where.subCategories).toEqual({
        some: { subCategoryId: 'sub-1' },
      });
    });
  });

  describe('validateOrderFoodPreferences', () => {
    it('validates order food preferences against cart items through relation', async () => {
      mockPrisma.foodPreference.findMany.mockResolvedValue([{ id: 'pref-1' }]);

      const validIds = await validateOrderFoodPreferences({
        prisma: mockPrisma as unknown as PrismaService,
        foodPreferenceIds: ['pref-1'],
        cartItems: [
          {
            id: 'cart-item-1',
            subCategoryId: 'sub-biryani',
          } as any,
        ],
      });

      expect(validIds).toEqual(['pref-1']);
      expect(mockPrisma.foodPreference.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ['pref-1'] },
          isActive: true,
          subCategories: {
            some: {
              subCategoryId: { in: ['sub-biryani'] },
            },
          },
        },
        select: { id: true },
      });
    });

    it('throws BadRequestException when selected food preferences exceed the maximum limit', async () => {
      await expect(
        validateOrderFoodPreferences({
          prisma: mockPrisma as unknown as PrismaService,
          foodPreferenceIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
          cartItems: [
            { id: 'cart-item-1', subCategoryId: 'sub-biryani' } as any,
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('filters by vendor-enabled preferences when vendorId is provided', async () => {
      mockPrisma.foodPreference.findMany.mockResolvedValue([{ id: 'pref-1' }]);

      await validateOrderFoodPreferences({
        prisma: mockPrisma as unknown as PrismaService,
        vendorId: 'ven-1',
        foodPreferenceIds: ['pref-1'],
        cartItems: [{ subCategoryId: 'sub-1' }],
      });

      expect(mockPrisma.foodPreference.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ['pref-1'] },
          isActive: true,
          vendorPreferences: {
            some: {
              vendorId: 'ven-1',
            },
          },
          subCategories: {
            some: {
              subCategoryId: { in: ['sub-1'] },
            },
          },
        },
        select: { id: true },
      });
    });
  });

  describe('Vendor Food Preference Toggle & Cart Filtering', () => {
    it('buildVendorFoodPreferenceWhereFilter filters active preferences with search and isEnabled', () => {
      const whereEnabled = buildVendorFoodPreferenceWhereFilter({
        vendorId: 'ven-1',
        query: { search: 'Spicy', isEnabled: 'true', subCategoryId: 'sub-1' },
      });
      expect(whereEnabled).toEqual({
        isActive: true,
        subCategories: { some: { subCategoryId: 'sub-1' } },
        vendorPreferences: { some: { vendorId: 'ven-1' } },
        OR: [
          { name: { contains: 'Spicy', mode: 'insensitive' } },
          { nameTamil: { contains: 'Spicy', mode: 'insensitive' } },
        ],
      });

      const whereDisabled = buildVendorFoodPreferenceWhereFilter({
        vendorId: 'ven-1',
        query: { isEnabled: 'false' },
      });
      expect(whereDisabled.vendorPreferences).toEqual({
        none: { vendorId: 'ven-1' },
      });
    });

    it('fetchPaginatedFoodPreferencesForSubCategories only returns preferences enabled by the vendor', async () => {
      mockPrisma.foodPreference.count.mockResolvedValue(1);
      mockPrisma.foodPreference.findMany.mockResolvedValue([
        { id: 'pref-1', name: 'Less Spicy' },
      ]);

      const result = await fetchPaginatedFoodPreferencesForSubCategories({
        prisma: mockPrisma as unknown as PrismaService,
        vendorId: 'ven-1',
        uniqueSubCategoryIds: ['sub-1'],
        offset: 0,
        limit: 10,
      });

      expect(result.totalCount).toBe(1);
      expect(mockPrisma.foodPreference.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: true,
            vendorPreferences: {
              some: {
                vendorId: 'ven-1',
              },
            },
            subCategories: {
              some: {
                subCategoryId: { in: ['sub-1'] },
              },
            },
          },
        }),
      );
    });

    it('getVendorFoodPreferences defaults isEnabled to false when no VendorFoodPreference row exists', async () => {
      const responseMock = { successResponse: jest.fn((args) => args) } as any;
      const metaMock = { createMetaData: jest.fn().mockReturnValue({}) } as any;
      const service = new FoodPreferenceService(
        mockPrisma as unknown as PrismaService,
        responseMock,
        metaMock,
      );

      mockPrisma.foodPreference.count.mockResolvedValue(2);
      mockPrisma.foodPreference.findMany.mockResolvedValue([
        {
          id: 'pref-1',
          name: 'Less Spicy',
          nameTamil: 'காரம் குறைவாக',
          subCategories: [],
          vendorPreferences: [], // No record -> default disabled
        },
        {
          id: 'pref-2',
          name: 'No Onion',
          nameTamil: 'வெங்காயம் இல்லை',
          subCategories: [],
          vendorPreferences: [{ id: 'vfp-2' }],
        },
      ]);

      await service.getVendorFoodPreferences({
        vendorId: 'ven-1',
        query: { offset: '0', limit: '10' },
        res: {} as any,
      });

      expect(responseMock.successResponse).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            expect.objectContaining({ id: 'pref-1', isEnabled: false }),
            expect.objectContaining({ id: 'pref-2', isEnabled: true }),
          ],
        }),
      );
    });

    it('toggleVendorFoodPreference upserts on enable, deletes on disable, and throws NotFoundException if missing/inactive', async () => {
      const responseMock = { successResponse: jest.fn((args) => args) } as any;
      const metaMock = { createMetaData: jest.fn().mockReturnValue({}) } as any;
      mockPrisma.vendorFoodPreference = {
        upsert: jest.fn().mockResolvedValue({
          id: 'vfp-1',
          vendorId: 'ven-1',
          foodPreferenceId: 'pref-1',
        }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      };

      const service = new FoodPreferenceService(
        mockPrisma as unknown as PrismaService,
        responseMock,
        metaMock,
      );

      mockPrisma.foodPreference.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.toggleVendorFoodPreference({
          vendorId: 'ven-1',
          foodPreferenceId: 'pref-missing',
          isEnabled: true,
          res: {} as any,
        }),
      ).rejects.toThrow(NotFoundException);

      mockPrisma.foodPreference.findFirst.mockResolvedValue({
        id: 'pref-1',
        name: 'Less Spicy',
        nameTamil: 'காரம் குறைவாக',
      });

      await service.toggleVendorFoodPreference({
        vendorId: 'ven-1',
        foodPreferenceId: 'pref-1',
        isEnabled: true,
        res: {} as any,
      });

      expect(mockPrisma.vendorFoodPreference.upsert).toHaveBeenCalledWith({
        where: {
          vendorId_foodPreferenceId: {
            vendorId: 'ven-1',
            foodPreferenceId: 'pref-1',
          },
        },
        update: {},
        create: {
          vendorId: 'ven-1',
          foodPreferenceId: 'pref-1',
        },
      });

      await service.toggleVendorFoodPreference({
        vendorId: 'ven-1',
        foodPreferenceId: 'pref-1',
        isEnabled: false,
        res: {} as any,
      });

      expect(mockPrisma.vendorFoodPreference.deleteMany).toHaveBeenCalledWith({
        where: {
          vendorId: 'ven-1',
          foodPreferenceId: 'pref-1',
        },
      });
    });
  });
});
