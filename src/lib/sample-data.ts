/**
 * sample-data.ts
 * --------------------------------------------------------------------------
 * Deterministic, realistic synthetic financial time series for demoing the
 * forecasting suite. 36 months of monthly data with a clear upward trend,
 * annual seasonality (December bonus peaks etc.) and reproducible noise.
 *
 * A seeded PRNG (mulberry32) guarantees the dashboard renders identical
 * numbers on every load and on the server during SSR.
 *
 * Author: Victor Ndunda
 * --------------------------------------------------------------------------
 */

/** Keys for the four financial series we generate. */
export type MetricKey = 'revenue' | 'claims' | 'contributions' | 'benefits';

/** One row of the sample dataset. */
export interface SampleDataPoint {
  /** Zero-based month index (0 = Jan 2022). */
  index: number;
  /** ISO month, e.g. "2022-01". */
  month: string;
  /** Short display label, e.g. "Jan '22". */
  label: string;
  /** Total revenue (KES). */
  revenue: number;
  /** Insurance claims paid (KES). */
  claims: number;
  /** Member contributions received (KES). */
  contributions: number;
  /** Benefits paid out (KES). */
  benefits: number;
}

/** Human-readable labels for each metric. */
export const METRIC_LABELS: Record<MetricKey, string> = {
  revenue: 'Total Revenue',
  claims: 'Insurance Claims',
  contributions: 'Member Contributions',
  benefits: 'Benefits Paid',
};

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * mulberry32 — a tiny, fast, deterministic PRNG. Seeded so the generated
 * data is stable across server/client renders and machine restarts.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Number of months of history in the sample dataset. */
export const SAMPLE_MONTHS = 36;
const START_YEAR = 2022;

/**
 * Generate 36 months (Jan 2022 – Dec 2024) of synthetic financial data.
 * Each series has its own trend, seasonal pattern and noise profile so the
 * forecasting models have something interesting to chew on.
 */
export function generateSampleData(): SampleDataPoint[] {
  const rng = mulberry32(20240115);
  const data: SampleDataPoint[] = [];

  for (let i = 0; i < SAMPLE_MONTHS; i++) {
    const year = START_YEAR + Math.floor(i / 12);
    const m = i % 12;
    const monthIso = `${year}-${String(m + 1).padStart(2, '0')}`;
    const label = `${MONTH_ABBR[m]} '${String(year).slice(2)}`;

    // ---- Total Revenue -----------------------------------------------------
    // Upward trend, sinusoidal seasonality peaking mid-year, plus a Dec spike.
    const revTrend = 12_000_000 + i * 180_000;
    const revSeasonal =
      1_400_000 * Math.sin((i / 12) * 2 * Math.PI - Math.PI / 2) +
      (m === 11 ? 950_000 : 0);
    const revNoise = (rng() - 0.5) * 1_200_000;
    const revenue = Math.max(0, Math.round(revTrend + revSeasonal + revNoise));

    // ---- Member Contributions ---------------------------------------------
    // Trend + Dec bonus peak + smaller June peak.
    const conTrend = 8_000_000 + i * 120_000;
    const conSeasonal = 900_000 * Math.sin((i / 12) * 2 * Math.PI - Math.PI / 2);
    const conBonus = m === 11 ? 1_250_000 : m === 5 ? 420_000 : 0;
    const conNoise = (rng() - 0.5) * 700_000;
    const contributions = Math.max(0, Math.round(conTrend + conSeasonal + conBonus + conNoise));

    // ---- Benefits Paid -----------------------------------------------------
    // Steadier trend, Q1 payout bump (retirements cluster in Jan/Feb).
    const benTrend = 5_500_000 + i * 95_000;
    const benSeasonal = 500_000 * Math.sin((i / 12) * 2 * Math.PI);
    const benQ1 = m <= 1 ? 650_000 : 0;
    const benNoise = (rng() - 0.5) * 500_000;
    const benefits = Math.max(0, Math.round(benTrend + benSeasonal + benQ1 + benNoise));

    // ---- Insurance Claims --------------------------------------------------
    // More volatile, weaker trend, phase-shifted seasonality.
    const claimTrend = 2_000_000 + i * 40_000;
    const claimSeasonal = 360_000 * Math.sin((i / 12) * 2 * Math.PI + 0.6);
    const claimNoise = (rng() - 0.5) * 600_000;
    const claims = Math.max(0, Math.round(claimTrend + claimSeasonal + claimNoise));

    data.push({ index: i, month: monthIso, label, revenue, claims, contributions, benefits });
  }

  return data;
}

/** Extract a single metric as a plain number array. */
export function getSeries(data: SampleDataPoint[], key: MetricKey): number[] {
  return data.map((d) => d[key]);
}

/** Historical short labels, one per data point. */
export function getLabels(data: SampleDataPoint[]): string[] {
  return data.map((d) => d.label);
}

/**
 * Short labels for the `periods` months immediately following the dataset.
 * Used to label the forecast portion of the chart.
 */
export function forecastLabels(data: SampleDataPoint[], periods: number): string[] {
  if (data.length === 0) return [];
  const last = data[data.length - 1];
  // last.label looks like "Dec '24"
  const match = last.label.match(/^(\w{3}) '(\d{2})$/);
  let lastIdx = 11;
  let lastYearShort = 24;
  if (match) {
    lastIdx = MONTH_ABBR.indexOf(match[1]);
    lastYearShort = parseInt(match[2], 10);
  }
  const lastYear = 2000 + lastYearShort;

  const labels: string[] = [];
  for (let h = 1; h <= periods; h++) {
    const idx = (lastIdx + h) % 12;
    const yr = lastYear + Math.floor((lastIdx + h) / 12);
    labels.push(`${MONTH_ABBR[idx]} '${String(yr).slice(2)}`);
  }
  return labels;
}
