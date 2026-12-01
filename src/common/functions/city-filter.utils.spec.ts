import {
  isUuid,
  buildShopCityWhereFilter,
  buildShopInfoCityFilter,
} from './city-filter.utils';

describe('city-filter.utils', () => {
  describe('isUuid', () => {
    it('should correctly identify valid UUIDs', () => {
      expect(isUuid('78c52a5e-42ca-486e-b2ae-e520fe47adf9')).toBe(true);
      expect(isUuid('1BBA6D8C-7045-482D-B35E-44A1992BCE39')).toBe(true);
    });

    it('should correctly reject non-UUID strings', () => {
      expect(isUuid('Chennai')).toBe(false);
      expect(isUuid('Erode')).toBe(false);
      expect(isUuid('12345')).toBe(false);
      expect(isUuid('')).toBe(false);
    });
  });

  describe('buildShopCityWhereFilter', () => {
    it('should return undefined when no city or shopCityId is passed', () => {
      expect(buildShopCityWhereFilter()).toBeUndefined();
      expect(buildShopCityWhereFilter(undefined, undefined)).toBeUndefined();
    });

    it('should return id filter when a valid UUID is provided', () => {
      const uuid = '78c52a5e-42ca-486e-b2ae-e520fe47adf9';
      expect(buildShopCityWhereFilter(uuid)).toEqual({ id: uuid });
      expect(buildShopCityWhereFilter(undefined, uuid)).toEqual({ id: uuid });
    });

    it('should return case-insensitive name filter when a city name is provided', () => {
      const result = buildShopCityWhereFilter('Chennai');
      expect(result).toEqual({
        OR: [
          { id: 'Chennai' },
          { name: { contains: 'Chennai', mode: 'insensitive' } },
          { tamilName: { contains: 'Chennai', mode: 'insensitive' } },
        ],
      });
    });
  });

  describe('buildShopInfoCityFilter', () => {
    it('should return undefined when no city or shopCityId is passed', () => {
      expect(buildShopInfoCityFilter()).toBeUndefined();
    });

    it('should return shopCityId filter when a valid UUID is provided', () => {
      const uuid = '78c52a5e-42ca-486e-b2ae-e520fe47adf9';
      expect(buildShopInfoCityFilter(uuid)).toEqual({ shopCityId: uuid });
      expect(buildShopInfoCityFilter(undefined, uuid)).toEqual({ shopCityId: uuid });
    });

    it('should return nested shopCity filter when a city name is provided', () => {
      const result = buildShopInfoCityFilter('Erode');
      expect(result).toEqual({
        shopCity: {
          OR: [
            { id: 'Erode' },
            { name: { contains: 'Erode', mode: 'insensitive' } },
            { tamilName: { contains: 'Erode', mode: 'insensitive' } },
          ],
        },
      });
    });
  });
});
