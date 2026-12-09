'use client';

import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Sparkles, TrendingUp } from 'lucide-react';
import { ChartContainer } from '@/components/ChartContainer';
import { RankedArtList } from '@/components/RankedArtList';
import type { HypeScore } from '@/lib/types';
import {
  CHART,
  axisTick,
  compact,
  cursorFill,
  tooltipItemStyle,
  tooltipLabelStyle,
  tooltipStyle,
  truncate,
} from '@/components/charts/theme';

const WINDOWS = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 1095, label: '3 years' },
] as const;

interface Props {
  initialGames: HypeScore[];
  initialWindow: number;
}

type WindowResult = { days: number; games: HypeScore[]; error?: string };

export function HypeExplorer({ initialGames, initialWindow }: Props) {
  const [days, setDays] = useState(initialWindow);
  // Results for windows other than the server-rendered one, keyed by window so
  // a stale response can never be shown under the wrong button.
  const [result, setResult] = useState<WindowResult | null>(null);

  useEffect(() => {
    if (days === initialWindow) return;

    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/hype?days=${days}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(
            res.status === 429
              ? 'Too many requests — give it a moment.'
              : `Request failed (${res.status})`,
          );
        }
        const json = await res.json();
        setResult({ days, games: json.all ?? [] });
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setResult({ days, games: [], error: (err as Error).message });
      }
    })();

    return () => controller.abort();
  }, [days, initialWindow]);

  const current: WindowResult | null =
    days === initialWindow
      ? { days, games: initialGames }
      : result?.days === days
        ? result
        : null;
  const games = current?.games ?? [];
  const error = current?.error;
  const isLoading = current === null;

  // Bucket by actual age so a game cannot appear in two columns.
  const fresh = games.filter((g) => g.days_since_release <= 30);
  const recent = games.filter(
    (g) => g.days_since_release > 30 && g.days_since_release <= 180,
  );
  const established = games.filter((g) => g.days_since_release > 180);

  // `minAge` is the youngest a game can be and still land in this cohort. A
  // cohort whose floor is outside the selected window can never hold anything,
  // so it is dropped rather than rendered permanently empty.
  const columns = [
    {
      key: 'fresh',
      title: 'New releases',
      blurb: 'Launched in the last 30 days',
      Icon: Sparkles,
      accent: 'text-lime',
      rows: fresh,
      minAge: 0,
    },
    {
      key: 'recent',
      title: 'Recent hits',
      blurb: '1–6 months since launch',
      Icon: TrendingUp,
      accent: 'text-pulse',
      rows: recent,
      minAge: 30,
    },
    {
      key: 'established',
      title: 'Long-term success',
      blurb: 'Older than 6 months, still earning reviews',
      Icon: Flame,
      accent: 'text-warn',
      rows: established,
      minAge: 180,
    },
  ].filter((c) => days > c.minAge);

  const chartData = games.slice(0, 12);

  return (
    <>
      <div
        className="mb-6 flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Release window"
      >
        <span className="mr-1 text-sm text-ink-muted">Released within:</span>
        {WINDOWS.map((w) => (
          <button
            key={w.days}
            type="button"
            onClick={() => setDays(w.days)}
            aria-pressed={days === w.days}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              days === w.days
                ? 'border-pulse/50 bg-pulse/12 text-pulse'
                : 'border-edge bg-surface text-ink-muted hover:border-edge-strong hover:text-ink'
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>

      <div className="mb-8">
        <ChartContainer
          title="Fastest-growing titles"
          subtitle="Reviews per day since launch"
          height="h-[500px]"
          isLoading={isLoading}
          error={error}
          isEmpty={chartData.length === 0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ left: 8, right: 32 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={CHART.grid}
                horizontal={false}
              />
              <XAxis
                type="number"
                tick={axisTick}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                dataKey="name"
                type="category"
                tick={axisTick}
                axisLine={false}
                tickLine={false}
                width={176}
                tickFormatter={(v: string) => truncate(v, 24)}
              />
              <Tooltip
                cursor={cursorFill}
                contentStyle={tooltipStyle}
                labelStyle={tooltipLabelStyle}
                itemStyle={tooltipItemStyle}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as HypeScore;
                  return (
                    <div style={tooltipStyle}>
                      <p style={tooltipLabelStyle}>{d.name}</p>
                      <p style={tooltipItemStyle}>
                        {d.hype_score.toLocaleString()} reviews/day
                      </p>
                      <p style={tooltipItemStyle}>
                        {compact(d.total_reviews)} reviews ·{' '}
                        {d.days_since_release.toLocaleString()} days old
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="hype_score" radius={[0, 6, 6, 0]} maxBarSize={22}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.appid}
                    fill={
                      entry.days_since_release <= 30
                        ? CHART.lime
                        : entry.days_since_release <= 180
                          ? CHART.pulse
                          : CHART.warn
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      <div
        className={`grid grid-cols-1 gap-6 ${
          columns.length === 3
            ? 'lg:grid-cols-3'
            : columns.length === 2
              ? 'lg:grid-cols-2'
              : ''
        }`}
      >
        {columns.map(({ key, title, blurb, Icon, accent, rows }) => (
          <section key={key} className="panel p-5">
            <div className="mb-1 flex items-center gap-2.5">
              <Icon className={`h-5 w-5 ${accent}`} aria-hidden="true" />
              <h2 className="font-display text-2xl leading-none font-bold text-ink">{title}</h2>
            </div>
            <p className="mb-4 text-sm text-ink-muted">{blurb}</p>

            <RankedArtList
              accent="text-hot"
              emptyText="Nothing in this bracket for the selected window"
              items={rows.slice(0, 5).map((game) => ({
                key: game.appid,
                href: `https://store.steampowered.com/app/${game.appid}`,
                title: game.name,
                detail: game.primary_genre ?? 'Uncategorised',
                score: game.metacritic,
                images: game.header_image ? [game.header_image] : [],
                figure: `+${Math.round(game.hype_score).toLocaleString()}`,
                figureLabel: 'reviews a day',
              }))}
            />
          </section>
        ))}
      </div>
    </>
  );
}
