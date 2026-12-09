// Shared Recharts styling so every chart matches.
export const CHART = {
  pulse: '#7ab8ff',
  lime: '#6fdba0',
  hot: '#ff8a5b',
  warn: '#f2c14e',
  danger: '#f07a7a',
  violet: '#b49cff',
  grid: '#2e3358',
  axis: '#a6abcf',
  ink: '#eef0fa',
} as const;

/** Categorical sequence for multi-series charts, distinct on the indigo ground. */
export const SERIES = [
  CHART.pulse,
  CHART.lime,
  CHART.hot,
  CHART.violet,
  CHART.warn,
  '#5fd4d0',
  '#f28ab8',
  '#a3b8ff',
] as const;

export const tooltipStyle = {
  backgroundColor: '#1c1f38',
  border: '1px solid #3d4370',
  borderRadius: '10px',
  padding: '10px 12px',
  boxShadow: '0 10px 28px rgb(8 9 20 / 0.55)',
} as const;

export const tooltipLabelStyle = {
  color: '#eef0fa',
  fontWeight: 600,
  marginBottom: 4,
} as const;

export const tooltipItemStyle = { color: '#a6abcf' } as const;

export const axisTick = { fill: CHART.axis, fontSize: 12 } as const;

export const cursorFill = { fill: '#ffffff', opacity: 0.04 } as const;

/** Truncate long category labels so vertical bar charts stay readable. */
export const truncate = (value: string, max = 22) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

export const inr = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `₹${value.toLocaleString()}`;

export const compact = (value: number | null | undefined) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString();
};
