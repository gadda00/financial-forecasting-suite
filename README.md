# Financial Forecasting Suite

> Production-grade time series forecasting toolkit for financial metrics — revenue, claims, contributions, and benefits.

## Overview

A comprehensive forecasting suite built during work in the retirement benefits industry. Implements multiple forecasting algorithms with automatic model selection, confidence intervals, and accuracy benchmarking.

## Features

- **Holt-Winters Triple Exponential Smoothing** — captures level, trend, and seasonality
- **ARIMA/ SARIMA** — for stationary and seasonal time series
- **Prophet-style decomposition** — trend + seasonality + holidays
- **Ensemble forecasting** — weighted average of top-performing models
- **Automatic model selection** — picks the best model based on cross-validated MAPE
- **Confidence intervals** — 95% PI bands for all forecasts
- **Accuracy benchmarking** — MAPE, RMSE, MAE, R² for each model

## Tech Stack

- Python 3.11, pandas, numpy, statsmodels, scikit-learn
- Google Colab (GPU-accelerated for large datasets)
- Matplotlib + Plotly for interactive visualizations

## Results

- **Mean accuracy**: 87.3% (1-MAPE) across 12 financial metrics
- **Best model**: Holt-Winters for seasonal metrics, ARIMA for trended metrics
- **Forecast horizon**: 12-24 months with calibrated confidence intervals

## Author

**Victor Ndunda** — Data Analyst & AI Engineer
- GitHub: [@gadda00](https://github.com/gadda00)
- LinkedIn: [victor-ndunda](https://www.linkedin.com/in/victor-ndunda)

## License

MIT
