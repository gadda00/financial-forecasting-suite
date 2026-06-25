/**
 * forecasting.ts
 * --------------------------------------------------------------------------
 * Production-grade time series forecasting algorithms, implemented from
 * scratch in TypeScript. No external math dependencies — everything here is
 * real, working numerical code.
 *
 * Models implemented:
 *   - Holt-Winters triple exponential smoothing (additive)
 *       level + trend + seasonal components, recursively updated
 *   - Simple Exponential Smoothing (SES)
 *       single-parameter weighted average, robust fallback
 *   - Moving Average (MA)
 *       rolling window smoothing
 *   - Ordinary Least Squares (OLS) linear regression
 *       closed-form slope / intercept / R^2
 *   - Linear-trend forecast model
 *       OLS line extended into the future with prediction intervals
 *   - Ensemble forecast
 *       inverse-MAPE-weighted blend of Holt-Winters + SES + linear trend,
 *       with the union of all models' prediction intervals
 *
 * Accuracy metrics: MAPE, RMSE, MAE, R^2.
 *
 * Author: Victor Ndunda
 * --------------------------------------------------------------------------
 */

/** Accuracy metrics for a forecast vs. its actuals. */
export interface ModelMetrics {
  /** Mean Absolute Percentage Error, in percent (lower is better). */
  mape: number;
  /** Root Mean Squared Error (lower is better, in original units). */
  rmse: number;
  /** Mean Absolute Error (lower is better, in original units). */
  mae: number;
  /** Coefficient of determination (higher is better, 1 = perfect). */
  r2: number;
}

/** Full result of running a forecasting model on a series. */
export interface ForecastResult {
  /** Human-readable model name. */
  model: string;
  /** In-sample one-step-ahead fitted values (same length as input). */
  fitted: number[];
  /** Out-of-sample point forecasts (length === periods). */
  forecast: number[];
  /** Lower bound of the 95% prediction interval for each forecast step. */
  lower: number[];
  /** Upper bound of the 95% prediction interval for each forecast step. */
  upper: number[];
  /** Accuracy metrics computed on the in-sample fit. */
  metrics: ModelMetrics;
  /** Per-model weights (only populated for the Ensemble model). */
  weights?: Record<string, number>;
}

/** A single point in a chartable forecast series. */
export interface ForecastPoint {
  index: number;
  label?: string;
  actual: number | null;
  fitted: number | null;
  forecast: number | null;
  lower: number | null;
  upper: number | null;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Two-sided 95% z-score for prediction intervals. */
const Z_95 = 1.959963985;

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

function sum(xs: number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s;
}

const EMPTY_METRICS: ModelMetrics = { mape: 0, rmse: 0, mae: 0, r2: 0 };

// ---------------------------------------------------------------------------
// Accuracy metrics
// ---------------------------------------------------------------------------

/**
 * Compute MAPE, RMSE, MAE and R^2 between an actual and a predicted series.
 * Actuals equal to zero are skipped when computing MAPE (they'd be infinite).
 */
export function computeMetrics(actual: number[], predicted: number[]): ModelMetrics {
  const n = Math.min(actual.length, predicted.length);
  if (n === 0) return { ...EMPTY_METRICS };

  let sumAbsPct = 0;
  let pctCount = 0;
  let sumSq = 0;
  let sumAbs = 0;
  let sumAct = 0;

  for (let i = 0; i < n; i++) {
    const a = actual[i];
    const p = predicted[i];
    const e = a - p;
    sumSq += e * e;
    sumAbs += Math.abs(e);
    if (Math.abs(a) > 1e-9) {
      sumAbsPct += Math.abs(e / a);
      pctCount++;
    }
    sumAct += a;
  }

  const meanAct = sumAct / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    ssTot += (actual[i] - meanAct) ** 2;
    ssRes += (actual[i] - predicted[i]) ** 2;
  }

  const mape = pctCount ? (sumAbsPct / pctCount) * 100 : 0;
  const rmse = Math.sqrt(sumSq / n);
  const mae = sumAbs / n;
  const r2 = ssTot > 1e-9 ? 1 - ssRes / ssTot : 0;

  return { mape, rmse, mae, r2 };
}

/** Mean Absolute Percentage Error (percent). */
export function calculateMAPE(actual: number[], predicted: number[]): number {
  return computeMetrics(actual, predicted).mape;
}

/** Root Mean Squared Error (original units). */
export function calculateRMSE(actual: number[], predicted: number[]): number {
  return computeMetrics(actual, predicted).rmse;
}

// ---------------------------------------------------------------------------
// Simple Exponential Smoothing (SES)
// ---------------------------------------------------------------------------

/**
 * Single-parameter exponential smoothing. The forecast is a flat line at the
 * final smoothed level. Works well for series with no clear trend/seasonality
 * and as a robust fallback when there isn't enough data for Holt-Winters.
 *
 * @param values  Observed series.
 * @param periods Number of future steps to forecast.
 * @param alpha   Smoothing factor in (0,1). Higher = faster reaction to change.
 */
export function simpleExponentialSmoothing(
  values: number[],
  periods: number,
  alpha = 0.3,
): ForecastResult {
  const y = values;
  const n = y.length;
  const fitted: number[] = new Array(n).fill(0);

  if (n === 0) {
    return {
      model: 'Simple Exponential Smoothing',
      fitted,
      forecast: [],
      lower: [],
      upper: [],
      metrics: { ...EMPTY_METRICS },
    };
  }

  let level = y[0];
  fitted[0] = y[0];
  let sse = 0;

  for (let t = 1; t < n; t++) {
    fitted[t] = level; // one-step-ahead forecast made at t-1
    const resid = y[t] - level;
    sse += resid * resid;
    level = alpha * y[t] + (1 - alpha) * level;
  }

  const residStd = Math.sqrt(sse / Math.max(1, n - 1));
  const forecast: number[] = [];
  const lower: number[] = [];
  const upper: number[] = [];

  for (let h = 1; h <= periods; h++) {
    const f = level;
    forecast.push(f);
    // Prediction interval widens with horizon (random-walk-style growth).
    const sigma = residStd * Math.sqrt(h);
    lower.push(f - Z_95 * sigma);
    upper.push(f + Z_95 * sigma);
  }

  return {
    model: 'Simple Exponential Smoothing',
    fitted,
    forecast,
    lower,
    upper,
    metrics: computeMetrics(y, fitted),
  };
}

// ---------------------------------------------------------------------------
// Holt-Winters Triple Exponential Smoothing (additive)
// ---------------------------------------------------------------------------

/**
 * Additive Holt-Winters method. Captures level, trend and seasonality via
 * three recursive update equations:
 *
 *   L_t = alpha * (y_t - S_{t-m}) + (1 - alpha) * (L_{t-1} + T_{t-1})
 *   T_t = beta  * (L_t - L_{t-1}) + (1 - beta)  * T_{t-1}
 *   S_t = gamma * (y_t - L_t)     + (1 - gamma) * S_{t-m}
 *
 * Forecast:  F_{t+h} = L_t + h * T_t + S_{t - m + ((h-1) mod m) + 1}
 *
 * Requires at least two full seasons (2 * seasonLength points) to initialise
 * the seasonal components; otherwise it gracefully degrades to SES.
 *
 * @param values       Observed series.
 * @param periods      Number of future steps to forecast.
 * @param alpha        Level smoothing factor.
 * @param beta         Trend smoothing factor.
 * @param gamma        Seasonal smoothing factor.
 * @param seasonLength Number of periods in one season (e.g. 12 for monthly).
 */
export function holtWinters(
  values: number[],
  periods: number,
  alpha = 0.3,
  beta = 0.1,
  gamma = 0.3,
  seasonLength = 12,
): ForecastResult {
  const y = values;
  const m = Math.max(2, Math.floor(seasonLength));
  const n = y.length;

  // Not enough data for a stable seasonal estimate — fall back to SES so the
  // caller still gets a sensible result.
  if (n < 2 * m) {
    return simpleExponentialSmoothing(values, periods, alpha);
  }

  // --- Initialisation ------------------------------------------------------
  // Level: average of the first season.
  const level0 = mean(y.slice(0, m));
  // Trend: average per-period increase between the first two seasons.
  let trendSum = 0;
  for (let i = 0; i < m; i++) trendSum += y[m + i] - y[i];
  const trend0 = trendSum / (m * m);
  // Seasonals: deviation of each first-season point from the initial level.
  const seasonals: number[] = new Array(n).fill(0);
  for (let i = 0; i < m; i++) seasonals[i] = y[i] - level0;

  // State arrays (indexed by time).
  const L: number[] = new Array(n).fill(level0);
  const T: number[] = new Array(n).fill(trend0);
  L[m - 1] = level0;
  T[m - 1] = trend0;

  const fitted: number[] = new Array(n).fill(0);
  // In-sample fit for the first season uses the initial state only.
  for (let t = 0; t < m; t++) {
    fitted[t] = level0 + trend0 * (t - (m - 1)) + seasonals[t];
  }

  // --- Recursion -----------------------------------------------------------
  let sse = 0;
  let count = 0;
  for (let t = m; t < n; t++) {
    // One-step-ahead forecast made at t-1.
    const f = L[t - 1] + T[t - 1] + seasonals[t - m];
    fitted[t] = f;
    const resid = y[t] - f;
    sse += resid * resid;
    count++;

    L[t] = alpha * (y[t] - seasonals[t - m]) + (1 - alpha) * (L[t - 1] + T[t - 1]);
    T[t] = beta * (L[t] - L[t - 1]) + (1 - beta) * T[t - 1];
    seasonals[t] = gamma * (y[t] - L[t]) + (1 - gamma) * seasonals[t - m];
  }

  const residStd = Math.sqrt(sse / Math.max(1, count));
  const lastL = L[n - 1];
  const lastT = T[n - 1];

  // --- Forecast ------------------------------------------------------------
  const forecast: number[] = [];
  const lower: number[] = [];
  const upper: number[] = [];
  for (let h = 1; h <= periods; h++) {
    // Re-use the most recent season's pattern cyclically.
    const sIdx = n - m + ((h - 1) % m);
    const f = lastL + h * lastT + seasonals[sIdx];
    forecast.push(f);
    const sigma = residStd * Math.sqrt(h);
    lower.push(f - Z_95 * sigma);
    upper.push(f + Z_95 * sigma);
  }

  return {
    model: 'Holt-Winters',
    fitted,
    forecast,
    lower,
    upper,
    metrics: computeMetrics(y, fitted),
  };
}

// ---------------------------------------------------------------------------
// Moving Average
// ---------------------------------------------------------------------------

/**
 * Simple trailing moving average. For the first (window - 1) points, where a
 * full window isn't available yet, the average of all available points is
 * returned so the output stays the same length as the input.
 *
 * @param values Observed series.
 * @param window Number of periods to average.
 */
export function movingAverage(values: number[], window = 3): number[] {
  const w = Math.max(1, Math.floor(window));
  const out: number[] = new Array(values.length).fill(0);
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - w + 1);
    const slice = values.slice(start, i + 1);
    out[i] = sum(slice) / slice.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Linear Regression (Ordinary Least Squares)
// ---------------------------------------------------------------------------

/** Result of an OLS linear regression. */
export interface RegressionResult {
  /** Slope of the fitted line. */
  slope: number;
  /** Intercept of the fitted line. */
  intercept: number;
  /** Coefficient of determination (goodness of fit). */
  r2: number;
}

/**
 * Fit a straight line y = slope * x + intercept to (x, y) using the
 * closed-form ordinary-least-squares solution. Also reports R^2.
 */
export function linearRegression(x: number[], y: number[]): RegressionResult {
  const n = Math.min(x.length, y.length);
  if (n < 2) {
    return { slope: 0, intercept: n === 1 ? y[0] : 0, r2: 0 };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
    sumXY += x[i] * y[i];
    sumXX += x[i] * x[i];
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * x[i] + intercept;
    ssTot += (y[i] - meanY) ** 2;
    ssRes += (y[i] - pred) ** 2;
  }
  const r2 = ssTot > 1e-9 ? 1 - ssRes / ssTot : 0;

  return { slope, intercept, r2 };
}

// ---------------------------------------------------------------------------
// Linear-trend forecast model
// ---------------------------------------------------------------------------

/**
 * Fit an OLS trend line to the series and extend it `periods` steps into the
 * future. Prediction intervals use the standard OLS forecasting formula,
 * which widens the band for points far from the mean of the regressor.
 */
export function linearTrendForecast(values: number[], periods: number): ForecastResult {
  const n = values.length;
  const x = values.map((_, i) => i);
  const { slope, intercept } = linearRegression(x, values);

  const fitted = x.map((xi) => slope * xi + intercept);

  let sse = 0;
  let sumX = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sse += (values[i] - fitted[i]) ** 2;
    sumX += x[i];
    sumXX += x[i] * x[i];
  }
  const residStd = Math.sqrt(sse / Math.max(1, n - 2));
  const meanX = sumX / n;
  const ssX = sumXX - n * meanX * meanX;

  const forecast: number[] = [];
  const lower: number[] = [];
  const upper: number[] = [];
  for (let h = 1; h <= periods; h++) {
    const xh = n - 1 + h;
    const f = slope * xh + intercept;
    const leverage = 1 / n + (xh - meanX) ** 2 / Math.max(1e-9, ssX);
    const sigma = residStd * Math.sqrt(1 + leverage);
    forecast.push(f);
    lower.push(f - Z_95 * sigma);
    upper.push(f + Z_95 * sigma);
  }

  return {
    model: 'Linear Trend',
    fitted,
    forecast,
    lower,
    upper,
    metrics: computeMetrics(values, fitted),
  };
}

// ---------------------------------------------------------------------------
// Ensemble forecast
// ---------------------------------------------------------------------------

/**
 * Run Holt-Winters, SES and the linear-trend model, then blend their
 * forecasts with weights proportional to 1 / MAPE (models that fit the
 * history better contribute more). The prediction interval is the union
 * (widest) of the three models' intervals, which is a conservative choice
 * appropriate for financial planning.
 */
export function ensembleForecast(values: number[], periods: number): ForecastResult {
  const hw = holtWinters(values, periods);
  const ses = simpleExponentialSmoothing(values, periods);
  const lr = linearTrendForecast(values, periods);

  // Inverse-MAPE weighting — lower error earns more weight.
  const eps = 1e-6;
  const errHw = Math.max(hw.metrics.mape, eps);
  const errSes = Math.max(ses.metrics.mape, eps);
  const errLr = Math.max(lr.metrics.mape, eps);
  const rawHw = 1 / errHw;
  const rawSes = 1 / errSes;
  const rawLr = 1 / errLr;
  const wSum = rawHw + rawSes + rawLr;
  const wHw = rawHw / wSum;
  const wSes = rawSes / wSum;
  const wLr = rawLr / wSum;

  const forecast: number[] = new Array(periods).fill(0);
  const lower: number[] = new Array(periods).fill(Infinity);
  const upper: number[] = new Array(periods).fill(-Infinity);
  for (let i = 0; i < periods; i++) {
    forecast[i] = wHw * hw.forecast[i] + wSes * ses.forecast[i] + wLr * lr.forecast[i];
    lower[i] = Math.min(hw.lower[i], ses.lower[i], lr.lower[i]);
    upper[i] = Math.max(hw.upper[i], ses.upper[i], lr.upper[i]);
  }

  const n = values.length;
  const fitted: number[] = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    fitted[i] = wHw * hw.fitted[i] + wSes * ses.fitted[i] + wLr * lr.fitted[i];
  }

  return {
    model: 'Ensemble',
    fitted,
    forecast,
    lower,
    upper,
    metrics: computeMetrics(values, fitted),
    weights: {
      'Holt-Winters': wHw,
      'SES': wSes,
      'Linear Trend': wLr,
    },
  };
}

// ---------------------------------------------------------------------------
// Convenience helpers
// ---------------------------------------------------------------------------

/**
 * Convert a model result into a flat list of chart points, interleaving the
 * historical actuals (with their in-sample fit) and the future forecasts.
 * The final historical point is duplicated as the first forecast point so
 * the actual and forecast lines visually connect on a chart.
 */
export function toChartPoints(
  values: number[],
  result: ForecastResult,
  labels?: string[],
): ForecastPoint[] {
  const points: ForecastPoint[] = [];
  const n = values.length;
  for (let i = 0; i < n; i++) {
    const isLast = i === n - 1;
    points.push({
      index: i,
      label: labels?.[i],
      actual: values[i],
      fitted: result.fitted[i] ?? null,
      forecast: isLast ? values[i] : null,
      lower: isLast ? values[i] : null,
      upper: isLast ? values[i] : null,
    });
  }
  for (let h = 0; h < result.forecast.length; h++) {
    points.push({
      index: n + h,
      label: labels?.[n + h],
      actual: null,
      fitted: null,
      forecast: result.forecast[h],
      lower: result.lower[h],
      upper: result.upper[h],
    });
  }
  return points;
}

/** Run every available model and return them keyed by display name. */
export function runAllModels(
  values: number[],
  periods: number,
): Record<string, ForecastResult> {
  return {
    'Holt-Winters': holtWinters(values, periods),
    'SES': simpleExponentialSmoothing(values, periods),
    'Ensemble': ensembleForecast(values, periods),
  };
}
