import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Financial Forecasting Suite — Victor Ndunda',
  description:
    'Production-grade time series forecasting toolkit: Holt-Winters triple exponential smoothing, simple exponential smoothing and an inverse-error-weighted ensemble, with 95% prediction intervals and benchmarked accuracy.',
  authors: [{ name: 'Victor Ndunda' }],
  keywords: [
    'forecasting',
    'time series',
    'Holt-Winters',
    'ARIMA',
    'exponential smoothing',
    'ensemble',
    'finance',
    'TypeScript',
    'Next.js',
  ],
  openGraph: {
    title: 'Financial Forecasting Suite — Victor Ndunda',
    description:
      'Multiple forecasting algorithms with confidence intervals and accuracy benchmarking, built in TypeScript.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
