'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  BarChart3,
  Calendar,
  GitBranch,
  Github,
  Layers,
  Linkedin,
  type LucideIcon,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  forecastLabels,
  generateSampleData,
  getLabels,
  getSeries,
  METRIC_LABELS,
  type MetricKey,
} from '@/lib/sample-data';
import {
  runAllModels,
  type ForecastResult,
} from '@/lib/forecasting';

type ModelName = 'Holt-Winters' | 'SES' | 'Ensemble';

const HORIZON = 12;

const MODEL_OPTIONS: { id: ModelName; label: string; description: string }[] = [
  { id: 'Holt-Winters', label: 'Holt-Winters', description: 'Triple exp. smoothing' },
  { id: 'SES', label: 'SES', description: 'Simple exp. smoothing' },
  { id: 'Ensemble', label: 'Ensemble', description: 'Inverse-error blend' },
];

const METRIC_OPTIONS: { id: MetricKey; label: string }[] = (
  Object.keys(METRIC_LABELS) as MetricKey[]
).map((id) => ({ id, label: METRIC_LABELS[id] }));

const MODEL_ROWS: ModelName[] = ['Holt-Winters', 'SES', 'Ensemble'];

interface ChartRow {
  label: string;
  actual: number | null;
  fitted: number | null;
  forecast: number | null;
  lower: number | null;
  band: number | null;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function formatCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
}

function formatCurrency(v: number): string {
  return `KSh ${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function formatPct(v: number, digits = 2): string {
  return `${v.toFixed(digits)}%`;
}

// ---------------------------------------------------------------------------
// Small presentational components
// ---------------------------------------------------------------------------

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-colors hover:border-slate-700">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className="mt-3 text-2xl font-bold tnum text-white">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

interface TooltipPayloadEntry {
  dataKey: string;
  value: number | null;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const get = (key: string) => payload.find((p) => p.dataKey === key)?.value ?? null;
  const actual = get('actual');
  const fitted = get('fitted');
  const forecast = get('forecast');
  const lower = get('lower');
  const band = get('band');
  const upper = band != null && lower != null ? lower + band : null;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 font-semibold text-slate-200">{label}</div>
      <div className="space-y-0.5 tnum">
        {actual != null && (
          <div className="text-slate-300">
            Actual: <span className="font-semibold text-white">{formatCurrency(actual)}</span>
          </div>
        )}
        {fitted != null && (
          <div className="text-sky-300/90">
            Model fit: <span className="font-semibold">{formatCurrency(fitted)}</span>
          </div>
        )}
        {forecast != null && (
          <div className="text-emerald-300">
            Forecast: <span className="font-semibold">{formatCurrency(forecast)}</span>
          </div>
        )}
        {upper != null && lower != null && (
          <div className="text-slate-400">
            95% PI:{' '}
            <span className="font-semibold text-slate-300">
              {formatCurrency(lower)} – {formatCurrency(upper)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export default function Dashboard() {
  const data = useMemo(() => generateSampleData(), []);
  const [metric, setMetric] = useState<MetricKey>('revenue');
  const [modelName, setModelName] = useState<ModelName>('Ensemble');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const series = useMemo(() => getSeries(data, metric), [data, metric]);
  const histLabels = useMemo(() => getLabels(data), [data]);
  const futLabels = useMemo(() => forecastLabels(data, HORIZON), [data]);
  const allLabels = useMemo(
    () => [...histLabels, ...futLabels],
    [histLabels, futLabels],
  );

  const models = useMemo<Record<ModelName, ForecastResult>>(
    () => runAllModels(series, HORIZON) as Record<ModelName, ForecastResult>,
    [series],
  );
  const active = models[modelName];

  const chartData = useMemo<ChartRow[]>(() => {
    const rows: ChartRow[] = [];
    const n = series.length;
    for (let i = 0; i < n; i++) {
      const isLast = i === n - 1;
      rows.push({
        label: allLabels[i],
        actual: series[i],
        fitted: active.fitted[i],
        // Bridge the forecast line and band back to the last actual point so
        // the chart reads as one continuous line.
        forecast: isLast ? series[i] : null,
        lower: isLast ? series[i] : null,
        band: isLast ? 0 : null,
      });
    }
    for (let h = 0; h < active.forecast.length; h++) {
      rows.push({
        label: allLabels[n + h],
        actual: null,
        fitted: null,
        forecast: active.forecast[h],
        lower: active.lower[h],
        band: active.upper[h] - active.lower[h],
      });
    }
    return rows;
  }, [series, active, allLabels]);

  const accuracy = Math.max(0, 100 - active.metrics.mape);
  const lastActual = series[series.length - 1];
  const finalForecast = active.forecast[active.forecast.length - 1];
  const projectedGrowth = ((finalForecast - lastActual) / lastActual) * 100;

  const forecastTable = active.forecast.map((f, i) => {
    const prev = i === 0 ? lastActual : active.forecast[i - 1];
    return {
      label: futLabels[i],
      forecast: f,
      lower: active.lower[i],
      upper: active.upper[i],
      change: ((f - prev) / prev) * 100,
    };
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 ring-1 ring-emerald-500/30">
              <TrendingUp className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight sm:text-lg">
                Financial Forecasting Suite
              </h1>
              <p className="text-xs text-slate-400">
                Time series forecasting · Holt-Winters · SES · Ensemble
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <a
              href="https://github.com/gadda00"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
            >
              <Github className="h-3.5 w-3.5" /> @gadda00
            </a>
            <a
              href="https://www.linkedin.com/in/victor-ndunda"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
            >
              <Linkedin className="h-3.5 w-3.5" /> Victor Ndunda
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero */}
        <section className="mb-6">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" /> Production forecasting toolkit
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Forecast financial metrics with{' '}
            <span className="text-emerald-400">multiple algorithms</span>
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Real implementations of triple exponential smoothing, simple exponential
            smoothing and an inverse-error-weighted ensemble — with 95% prediction
            intervals and benchmarked accuracy across 36 months of synthetic
            retirement-benefits data.
          </p>
        </section>

        {/* Controls */}
        <section className="mb-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              <BarChart3 className="h-3.5 w-3.5" /> Metric
            </div>
            <div className="flex flex-wrap gap-2">
              {METRIC_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetric(m.id)}
                  aria-pressed={metric === m.id}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    metric === m.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              <GitBranch className="h-3.5 w-3.5" /> Forecasting model
            </div>
            <div className="flex flex-wrap gap-2">
              {MODEL_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModelName(m.id)}
                  aria-pressed={modelName === m.id}
                  className={`flex flex-col items-start rounded-lg px-3 py-1.5 text-left transition-colors ${
                    modelName === m.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  <span className="text-xs font-semibold">{m.label}</span>
                  <span
                    className={`text-[10px] ${
                      modelName === m.id ? 'text-slate-900/70' : 'text-slate-500'
                    }`}
                  >
                    {m.description}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Stat cards */}
        <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            icon={Target}
            label="Accuracy (1-MAPE)"
            value={formatPct(accuracy)}
            sub={`${active.model} on ${METRIC_LABELS[metric]}`}
            accent="text-emerald-400"
          />
          <StatCard
            icon={Activity}
            label="MAPE"
            value={formatPct(active.metrics.mape)}
            sub="Mean abs. % error"
            accent="text-amber-400"
          />
          <StatCard
            icon={TrendingUp}
            label="RMSE"
            value={formatCompact(active.metrics.rmse)}
            sub="Root mean sq. error"
            accent="text-rose-400"
          />
          <StatCard
            icon={Trophy}
            label="R²"
            value={active.metrics.r2.toFixed(3)}
            sub="Goodness of fit"
            accent="text-sky-400"
          />
        </section>

        {/* Main chart */}
        <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-white">
                {METRIC_LABELS[metric]} — forecast
              </h3>
              <p className="text-xs text-slate-400">
                {active.model} · {HORIZON}-month horizon · 95% prediction interval
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-slate-200" /> Actual
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Model fit
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Forecast
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-sm bg-emerald-400/30 ring-1 ring-emerald-400/40" />{' '}
                95% PI
              </div>
            </div>
          </div>
          <div className="h-[360px] w-full sm:h-[440px]">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 12, bottom: 0, left: 8 }}>
                  <defs>
                    <linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#475569"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#1e293b' }}
                    interval="preserveStartEnd"
                    minTickGap={24}
                  />
                  <YAxis
                    stroke="#475569"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompact}
                    width={64}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <ReferenceLine
                    x={histLabels[histLabels.length - 1]}
                    stroke="#334155"
                    strokeDasharray="4 4"
                  />
                  {/* Stacked area trick: an invisible "lower" area positions the
                      visible "band" area (height = upper - lower) correctly. */}
                  <Area
                    type="monotone"
                    dataKey="lower"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="band"
                    stackId="band"
                    stroke="none"
                    fill="url(#bandGrad)"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="fitted"
                    name="Model fit"
                    stroke="#38bdf8"
                    strokeWidth={1.5}
                    dot={false}
                    strokeDasharray="2 4"
                    isAnimationActive={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual"
                    stroke="#e2e8f0"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Forecast"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-600">
                Loading chart…
              </div>
            )}
          </div>
        </section>

        {/* Comparison + forecast table */}
        <section className="mb-6 grid gap-4 lg:grid-cols-5">
          {/* Model comparison */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-6 lg:col-span-2">
            <div className="mb-4 flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-400" />
              <h3 className="text-base font-semibold text-white">Model comparison</h3>
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-800">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-900/80 text-xs uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-2 text-left font-medium">Model</th>
                    <th className="px-3 py-2 text-right font-medium">MAPE</th>
                    <th className="px-3 py-2 text-right font-medium">RMSE</th>
                    <th className="px-3 py-2 text-right font-medium">Acc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {MODEL_ROWS.map((m) => {
                    const r = models[m];
                    const isActive = m === modelName;
                    return (
                      <tr
                        key={m}
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-emerald-500/5' : 'hover:bg-slate-800/40'
                        }`}
                        onClick={() => setModelName(m)}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            {isActive && (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            )}
                            <span
                              className={`font-medium ${
                                isActive ? 'text-emerald-300' : 'text-slate-200'
                              }`}
                            >
                              {r.model}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tnum text-slate-300">
                          {formatPct(r.metrics.mape)}
                        </td>
                        <td className="px-3 py-2.5 text-right tnum text-slate-300">
                          {formatCompact(r.metrics.rmse)}
                        </td>
                        <td className="px-3 py-2.5 text-right tnum font-semibold text-emerald-300">
                          {formatPct(Math.max(0, 100 - r.metrics.mape), 1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {active.weights && (
              <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  Ensemble weights (inverse-MAPE)
                </div>
                <div className="space-y-2">
                  {Object.entries(active.weights).map(([k, v]) => (
                    <div key={k}>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{k}</span>
                        <span className="tnum text-slate-400">{(v * 100).toFixed(1)}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${v * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Forecast table */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-6 lg:col-span-3">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">
                  {HORIZON}-month forecast
                </h3>
              </div>
              <div className="text-xs text-slate-400">
                Projected {projectedGrowth >= 0 ? 'growth' : 'decline'}:{' '}
                <span
                  className={
                    projectedGrowth >= 0
                      ? 'font-semibold text-emerald-300'
                      : 'font-semibold text-rose-300'
                  }
                >
                  {projectedGrowth >= 0 ? '+' : ''}
                  {projectedGrowth.toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur">
                  <tr className="text-xs uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-2 text-left font-medium">Period</th>
                    <th className="px-3 py-2 text-right font-medium">Forecast</th>
                    <th className="px-3 py-2 text-right font-medium">95% Lower</th>
                    <th className="px-3 py-2 text-right font-medium">95% Upper</th>
                    <th className="px-3 py-2 text-right font-medium">Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {forecastTable.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-slate-300">{row.label}</td>
                      <td className="px-3 py-2 text-right tnum font-semibold text-emerald-300">
                        {formatCurrency(row.forecast)}
                      </td>
                      <td className="px-3 py-2 text-right tnum text-slate-500">
                        {formatCompact(row.lower)}
                      </td>
                      <td className="px-3 py-2 text-right tnum text-slate-500">
                        {formatCompact(row.upper)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right tnum ${
                          row.change >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'
                        }`}
                      >
                        {row.change >= 0 ? '+' : ''}
                        {row.change.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Algorithm notes */}
        <section className="grid gap-4 sm:grid-cols-3">
          {(
            [
              {
                icon: Sparkles,
                title: 'Holt-Winters',
                body: 'Additive triple exponential smoothing — recursively updates level, trend and seasonal components to capture all three patterns at once.',
              },
              {
                icon: Activity,
                title: 'Simple Exp. Smoothing',
                body: 'A single smoothing constant α weights recent observations more heavily. A robust fallback for short or non-seasonal series.',
              },
              {
                icon: Layers,
                title: 'Ensemble',
                body: 'Blends Holt-Winters, SES and a linear-trend model using inverse-MAPE weights, then takes the union of all prediction intervals.',
              },
            ] as { icon: LucideIcon; title: string; body: string }[]
          ).map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.title}
                className="rounded-xl border border-slate-800 bg-slate-900/40 p-4"
              >
                <Icon className="h-5 w-5 text-emerald-400" />
                <h4 className="mt-2 text-sm font-semibold text-white">{c.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{c.body}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="mt-auto border-t border-slate-800 bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div>Built with Next.js · TypeScript · Recharts · Tailwind CSS</div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/gadda00"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 hover:text-slate-300"
            >
              <Github className="h-3.5 w-3.5" /> github.com/gadda00
            </a>
            <a
              href="https://www.linkedin.com/in/victor-ndunda"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 hover:text-slate-300"
            >
              <Linkedin className="h-3.5 w-3.5" /> Victor Ndunda
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
