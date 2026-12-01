/**
 * Calculates a Bayesian weighted score for ranking items or vendors.
 *
 * Formula:
 *   Score = (v / (v + minConfidence)) * avgRating + (minConfidence / (v + minConfidence)) * priorMean
 *
 * This ensures that entities with many positive reviews (e.g., 1000 ratings at 4.3 stars)
 * rank higher than entities with very few reviews (e.g., 1 rating at 5.0 stars),
 * while entities with 0 ratings receive a score of 0.
 */
export function calculateBayesianScore(
  avgRating: number | null | undefined,
  totalRatings: number | null | undefined,
  minConfidence: number = 5,
  priorMean: number = 3.0,
): number {
  const v = totalRatings ?? 0;
  const r = avgRating ?? 0;

  if (v <= 0 || r <= 0) {
    return 0;
  }

  const score =
    (v / (v + minConfidence)) * r +
    (minConfidence / (v + minConfidence)) * priorMean;

  return score;
}
