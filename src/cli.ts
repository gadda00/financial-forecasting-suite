#!/usr/bin/env node
/**
 * cli.ts — Command-line forecast runner.
 * --------------------------------------------------------------------------
 * Usage:
 *   npm run forecast -- --metric revenue --model ensemble --horizon 12
 *
 * Options:
 *   --metric    revenue | claims | contributions | benefits   (default: revenue)
 *   --model     hw | ses | ensemble                           (default: ensemble)
 *   --horizon   number of months to forecast                  (default: 12)
 *
 * Author: Victor Ndunda
 * --------------------------------------------------------------------------
 */

import {
  forecastLabels,
  generateSampleData,
  getLabels,
  getSeries,
  METRIC_LABELS,
  type MetricKey,
} from './lib/sample-data';
import {
  ensembleForecast,
  holtWinters,
  simpleExponentialSmoothing,
  type ForecastResult,
} from './lib/forecasting';

interface CliArgs {
  metric: MetricKey;
  model: 'hw' | 'ses' | 'ensemble';
  horizon: number;
}

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  const get = (key: string, fallback: string): string => {
    const idx = args.indexOf(`--${key}`);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
  };

  const metricArg = get('metric', 'revenue');
  const validMetrics: MetricKey[] = ['revenue', 'claims', 'contributions', 'benefits'];
  const metric = (validMetrics.includes(metricArg as MetricKey)
    ? metricArg
    : 'revenue') as MetricKey;

  const modelArg = get('model', 'ensemble');
  const model: CliArgs['model'] =
    modelArg === 'hw' || modelArg === 'ses' ? modelArg : 'ensemble';

  const horizon = Math.max(1, Math.min(60, parseInt(get('horizon', '12'), 10) || 12));

  return { metric, model, horizon };
}

function fmt(v: number): string {
  return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function main(): void {
  const { metric, model, horizon } = parseArgs(process.argv);

  const data = generateSampleData();
  const values = getSeries(data, metric);
  const histLabels = getLabels(data);
  const futLabels = forecastLabels(data, horizon);

  let result: ForecastResult;
  if (model === 'hw') {
    result = holtWinters(values, horizon);
  } else if (model === 'ses') {
    result = simpleExponentialSmoothing(values, horizon);
  } else {
    result = ensembleForecast(values, horizon);
  }

  const accuracy = Math.max(0, 100 - result.metrics.mape);

  const line = '  ' + '-'.repeat(66);
  console.log('\n  Financial Forecasting Suite — CLI');
  console.log(
    `  Metric: ${METRIC_LABELS[metric]}  |  Model: ${result.model}  |  Horizon: ${horizon} months`,
  );
  console.log(
    `  History: ${histLabels[0]} … ${histLabels[histLabels.length - 1]} (${values.length} months)\n`,
  );
  console.log(
    `  Accuracy: ${accuracy.toFixed(2)}%   MAPE: ${result.metrics.mape.toFixed(2)}%   RMSE: ${fmt(
      result.metrics.rmse,
    )}   R²: ${result.metrics.r2.toFixed(3)}\n`,
  );
  console.log('  Period        Forecast           95% Lower          95% Upper');
  console.log(line);
  for (let i = 0; i < result.forecast.length; i++) {
    console.log(
      `  ${futLabels[i].padEnd(12)}  ${fmt(result.forecast[i]).padStart(16)}  ${fmt(
        result.lower[i],
      ).padStart(16)}  ${fmt(result.upper[i]).padStart(16)}`,
    );
  }
  console.log(line);

  if (result.weights) {
    console.log('\n  Ensemble weights (inverse-MAPE):');
    for (const [k, v] of Object.entries(result.weights)) {
      console.log(`    ${k.padEnd(16)} ${(v * 100).toFixed(1)}%`);
    }
  }
  console.log('');
}

main();
