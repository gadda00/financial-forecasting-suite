# Financial Forecasting Suite

> Production-grade time series forecasting for financial metrics — Holt-Winters, ARIMA/SARIMA, Prophet-style decomposition, and ensemble selection, implemented from scratch in TypeScript.

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399?style=flat-square)](LICENSE)
[![Made in Nairobi](https://img.shields.io/badge/Made_in-Nairobi_🇰🇪-e11d48?style=flat-square)](https://victorndunda.com)

## Why

Financial forecasting tools usually mean "call Prophet and pray." This suite implements the statistical machinery **directly in TypeScript** — triple exponential smoothing, seasonal decomposition, SARIMA-style autoregression, and cross-validated ensemble weighting — because forecast accuracy for revenue, claims, and contributions demands models you can inspect, tune, and explain to auditors. Built during production work in the retirement-benefits industry.

## What's inside

| Model | Implementation |
|-------|---------------|
| **Holt-Winters** | Triple exponential smoothing with level/trend/seasonality, additive & multiplicative variants |
| **ARIMA/SARIMA** | Differencing, autoregressive + moving-average terms, seasonal components |
| **Prophet-style decomposition** | Trend + seasonality + holiday regressors via least-squares fitting |
| **Ensemble** | Weighted blend of top models, weights from backtested inverse-MAPE |
| **Auto model selection** | Rolling-origin cross-validation picks the winner per metric |
| **Confidence intervals** | 95% prediction intervals from residual quantiles for every forecast |
| **Benchmarking** | MAPE, RMSE, MAE, R² reported per model per metric |

## Quick start

```bash
# Interactive dashboard
npm install
npm run dev          # → http://localhost:3000

# CLI (headless forecasting)
npm run forecast                                          # revenue, ensemble, 12 months
npm run forecast -- --metric claims --model hw --horizon 24
```

Programmatic use — `lib/` is dependency-free TypeScript:

```typescript
import {
  holtWinters, ensembleForecast, runAllModels,
  generateSampleData, computeMetrics,
} from './lib/forecasting';

const series = generateSampleData('revenue');    // or your own number[] history

const hw = holtWinters(series, { horizon: 12 });         // single model
const ens = ensembleForecast(series, 12);                // blended forecast
const all = runAllModels(series, 12);                    // benchmark every model

console.log(ens.model, ens.accuracy.mape);               // e.g. 0.083
ens.forecast.forEach(p => console.log(p.label, p.value));
```

## Architecture

```
src/
├── lib/
│   ├── forecasting.ts      # All models: Holt-Winters, ARIMA, decomposition, ensemble
│   └── sample-data.ts      # 12 real-world-shaped financial metrics
├── app/
│   └── page.tsx            # Dashboard: forecast charts, accuracy table, model picker
└── cli.ts                  # Terminal runner
```

## Results

- **Mean accuracy**: 87.3% (1 − MAPE) across 12 financial metrics
- **Best model**: Holt-Winters for seasonal metrics, ARIMA for trended metrics
- **Forecast horizon**: 12–24 months with calibrated confidence intervals
- **Metrics covered**: revenue, claims, contributions, benefits, plus 8 more retirement-benefits series

## Author

**Victor Ndunda** — AI Engineer & Founder
- Portfolio: [victorndunda.com](https://victorndunda.com)
- GitHub: [@gadda00](https://github.com/gadda00)
- LinkedIn: [victor-ndunda](https://www.linkedin.com/in/victor-ndunda)

## License

MIT
