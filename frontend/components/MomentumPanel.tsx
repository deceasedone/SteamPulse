import { Gauge } from 'lucide-react';
import { compact } from '@/components/charts/theme';
import { RankedRow } from '@/components/RankedArtList';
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
        <h2 className="font-display text-2xl leading-none font-bold text-ink">Momentum now</h2>
      </div>
      <p className="mb-4 max-w-2xl text-sm text-ink-muted">
        Reviews gained per day between a game&apos;s two most recent fetches, at most{' '}
        {maxWindowDays} days apart. Unlike the tracker below, this measures current
        pace, not the average since launch.
      </p>

      <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {games.map((game, i) => (
          <li key={game.appid}>
            <RankedRow
              rank={i + 1}
              accent="text-hot"
              item={{
                key: game.appid,
                href: `https://store.steampowered.com/app/${game.appid}`,
                title: game.name,
                detail: `${game.primary_genre ?? 'Uncategorised'}, ${compact(game.latest_reviews)} reviews`,
                score: game.metacritic,
                images: game.header_image ? [game.header_image] : [],
                figure: `+${Math.round(game.reviews_per_day).toLocaleString()}`,
                figureLabel: `a day over ${Math.round(game.window_days)} days`,
              }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
