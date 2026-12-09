import { Gauge } from 'lucide-react';
import { compact } from '@/components/charts/theme';
import type { MomentumGame } from '@/lib/types';

interface Props {
  games: MomentumGame[];
  qualifying: number;
  maxWindowDays: number;
}

export function MomentumPanel({ games, qualifying, maxWindowDays }: Props) {
  // Until there is data, a one-line note: an empty panel shouldn't lead the page.
  if (games.length === 0) {
    return (
      <p className="mb-6 flex items-start gap-2.5 text-sm text-ink-muted">
        <Gauge className="mt-0.5 h-4 w-4 shrink-0 text-hot" aria-hidden="true" />
        <span>
          <span className="font-medium text-ink">Momentum</span>, reviews gained per day
          between a game&apos;s last two fetches, appears here once games have been
          re-fetched. {qualifying.toLocaleString()}{' '}
          {qualifying === 1 ? 'game qualifies' : 'games qualify'} so far.
        </span>
      </p>
    );
  }

  return (
    <section className="panel mb-8 p-5 sm:p-6">
      <div className="mb-1 flex items-center gap-2.5">
        <Gauge className="h-5 w-5 text-hot" aria-hidden="true" />
        <h2 className="text-base font-semibold text-ink">Momentum now</h2>
      </div>
      <p className="mb-4 max-w-2xl text-sm text-ink-muted">
        Reviews gained per day between a game&apos;s two most recent fetches, at most{' '}
        {maxWindowDays} days apart. Unlike the tracker below, this measures current
        pace, not the average since launch.
      </p>

      <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {games.map((game, i) => (
            <li
              key={game.appid}
              className="flex items-center gap-3 rounded-lg bg-surface-raised px-3 py-2.5"
            >
              <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-ink-subtle">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <a
                  href={`https://store.steampowered.com/app/${game.appid}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-sm font-medium text-ink hover:text-pulse"
                >
                  {game.name}
                </a>
                <p className="truncate text-xs text-ink-subtle">
                  {game.primary_genre ?? 'Uncategorised'} · {compact(game.latest_reviews)}{' '}
                  reviews · over {game.window_days} days
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="figure text-xl text-hot">
                  +{Math.round(game.reviews_per_day).toLocaleString()}
                </p>
                <p className="text-[10px] text-ink-subtle">rev/day</p>
              </div>
            </li>
          ))}
      </ol>
    </section>
  );
}
