import { calculateBayesianScore } from './rating.utils';

describe('calculateBayesianScore', () => {
  it('should return 0 when totalRatings is 0 or null', () => {
    expect(calculateBayesianScore(5.0, 0)).toBe(0);
    expect(calculateBayesianScore(null, 0)).toBe(0);
    expect(calculateBayesianScore(4.5, null)).toBe(0);
    expect(calculateBayesianScore(undefined, undefined)).toBe(0);
  });

  it('should return 0 when avgRating is 0 or null', () => {
    expect(calculateBayesianScore(0, 100)).toBe(0);
    expect(calculateBayesianScore(null, 100)).toBe(0);
  });

  it('should rank a vendor with 1000 reviews at 4.3 stars higher than 1 review at 5.0 stars', () => {
    const score1000At4_3 = calculateBayesianScore(4.3, 1000);
    const score1At5_0 = calculateBayesianScore(5.0, 1);

    // Score for 1000 @ 4.3: (1000/1005)*4.3 + (5/1005)*3.0 ~= 4.2935
    // Score for 1 @ 5.0:    (1/6)*5.0 + (5/6)*3.0 ~= 3.3333
    expect(score1000At4_3).toBeGreaterThan(score1At5_0);
    expect(score1000At4_3).toBeCloseTo(4.29, 1);
    expect(score1At5_0).toBeCloseTo(3.33, 1);
  });

  it('should approach the observed average rating as review count grows large', () => {
    const score10000 = calculateBayesianScore(4.8, 10000);
    expect(score10000).toBeCloseTo(4.8, 1);
  });

  it('should pull sparse reviews toward the prior mean', () => {
    const sparseHigh = calculateBayesianScore(5.0, 2);
    // Prior mean is 3.0, confidence is 5: (2/7)*5 + (5/7)*3 = (10+15)/7 = 25/7 ~= 3.57
    expect(sparseHigh).toBeLessThan(5.0);
    expect(sparseHigh).toBeGreaterThan(3.0);
  });
});
