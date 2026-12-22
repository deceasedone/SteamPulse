import { FreshnessPill, PageHeader } from '@/components/PageHeader';
import { StatStrip } from '@/components/StatStrip';
import { TrendingShelf } from '@/components/TrendingShelf';
import { DashboardCharts } from '@/components/charts/DashboardCharts';
import { getDashboardStats, getTrending } from '@/lib/queries';
import { compact, inr } from '@/components/charts/theme';

// Server-rendered and revalidated hourly: no client-side fetch waterfall.
export const revalidate = 3600;

export default async function DashboardPage() {
  const [{ stats, yearlyTrend, topGenres, lastUpdated }, trending] = await Promise.all([
    getDashboardStats(),
    getTrending(5),
  ]);

  const shelfDescription =
    trending.basis === 'momentum'
      ? "Ranked by reviews gained per day between each game's last two fetches."
      : `Released in the past ${
          'windowDays' in trending && trending.windowDays === 1095 ? 'three years' : 'year'
        }, ranked by reviews per day since launch.`;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Steam market"
        titleAccent="at a glance"
        description={`${stats.total_games.toLocaleString()} games tracked and refreshed weekly, from the Steam storefront.`}
        action={lastUpdated ? <FreshnessPill isoDate={lastUpdated} /> : undefined}
      />

      <TrendingShelf games={trending.games} description={shelfDescription} />

      <StatStrip
        stats={[
          { label: 'Games tracked', value: stats.total_games.toLocaleString() },
          {
            label: 'Average Metacritic',
            value: stats.avg_metacritic === null ? '—' : String(stats.avg_metacritic),
            note: 'Rated titles only',
          },
          {
            label: 'Median price',
            value: inr(stats.median_price),
            note: `Mean ${inr(stats.avg_price === null ? null : Math.round(stats.avg_price))} for paid titles`,
          },
          {
            label: 'Free to play',
            value: stats.free_percentage === null ? '—' : `${stats.free_percentage}%`,
            note: `${stats.free_games.toLocaleString()} games`,
          },
          { label: 'Player reviews', value: compact(stats.total_reviews), note: 'Lifetime, all titles' },
          { label: 'Publishers', value: stats.publishers.toLocaleString(), note: 'With at least one game' },
        ]}
      />

      <DashboardCharts stats={stats} yearlyTrend={yearlyTrend} topGenres={topGenres} />
    </main>
  );
}
