export interface ProfitCalculationInput {
  quantityKg: number;
  productionCost: number;
  transportCost: number;
  packagingCost: number;
  forecastPrice: number | null;
  currentPrice: number | null;
}

export interface ProfitCalculationResult {
  validQuantity: boolean;
  safeQuantity: number;
  totalInvestment: number;
  currentMarketValue: number | null;
  expectedRevenue: number | null;
  estimatedProfit: number | null;
  profitMarginPct: number | null;
  breakEvenPrice: number | null;
}

function cleanNonNegative(val: number): number {
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function calculateProfitMetrics(input: ProfitCalculationInput): ProfitCalculationResult {
  const production = cleanNonNegative(input.productionCost);
  const transport = cleanNonNegative(input.transportCost);
  const packaging = cleanNonNegative(input.packagingCost);
  const totalInvestment = Number((production + transport + packaging).toFixed(2));

  const validQuantity = Number.isFinite(input.quantityKg) && input.quantityKg > 0;
  const safeQuantity = validQuantity ? input.quantityKg : 0;
  const breakEvenPrice = validQuantity ? Number((totalInvestment / safeQuantity).toFixed(2)) : null;

  const hasCurrent =
    validQuantity &&
    input.currentPrice !== null &&
    Number.isFinite(input.currentPrice) &&
    input.currentPrice >= 0;
  const currentMarketValue = hasCurrent
    ? Number((safeQuantity * (input.currentPrice as number)).toFixed(2))
    : null;

  const hasForecast =
    validQuantity &&
    input.forecastPrice !== null &&
    Number.isFinite(input.forecastPrice) &&
    input.forecastPrice > 0;

  if (!hasForecast) {
    return {
      validQuantity,
      safeQuantity,
      totalInvestment,
      currentMarketValue,
      expectedRevenue: null,
      estimatedProfit: null,
      profitMarginPct: null,
      breakEvenPrice,
    };
  }

  const expectedRevenue = Number((safeQuantity * (input.forecastPrice as number)).toFixed(2));
  const estimatedProfit = Number((expectedRevenue - totalInvestment).toFixed(2));
  const profitMarginPct =
    expectedRevenue > 0 ? Number(((estimatedProfit / expectedRevenue) * 100).toFixed(2)) : null;

  return {
    validQuantity,
    safeQuantity,
    totalInvestment,
    currentMarketValue,
    expectedRevenue,
    estimatedProfit,
    profitMarginPct,
    breakEvenPrice,
  };
}
