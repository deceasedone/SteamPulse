import Image from 'next/image';
import { ScoreChip } from '@/components/ScoreChip';
import type { TrendingGame } from '@/lib/types';

interface Props {
  games: TrendingGame[];
  description: string;
}

function rate(value: number) {
  return `+${Math.round(value).toLocaleString()}`;
}

/** The Overview's lead: real game art, ranked, the leader given the most room. */
export function TrendingShelf({ games, description }: Props) {
  if (games.length === 0) return null;
  const [lead, ...rest] = games;

  return (
    <section aria-labelledby="trending-heading" className="mb-10">
      <div className="mb-4">
        <h2 id="trending-heading" className="font-display text-3xl leading-none font-bold">
          Trending now
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">{description}</p>
      </div>

      <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <li className="md:col-span-2 lg:row-span-2">
          <a
            href={`https://store.steampowered.com/app/${lead.appid}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex h-full flex-col overflow-hidden rounded-xl border border-edge bg-surface transition-colors hover:border-edge-strong"
          >
            <div className="relative aspect-[460/215] w-full lg:aspect-auto lg:min-h-0 lg:flex-1">
              {lead.header_image && (
                <Image
                  src={lead.header_image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className="object-cover"
                  unoptimized
                  priority
                />
              )}
              <span className="figure absolute top-3 left-3 rounded-md bg-ground/85 px-2.5 py-1 text-2xl text-ink backdrop-blur">
                1
              </span>
            </div>
            <div className="flex items-end justify-between gap-4 p-5">
              <div className="min-w-0">
                <p className="font-display line-clamp-2 text-3xl leading-tight font-bold text-balance text-ink group-hover:text-pulse">
                  {lead.name}
                </p>
                <div className="mt-2 flex items-center gap-2 text-sm text-ink-muted">
                  <span className="truncate">{lead.primary_genre ?? 'Uncategorised'}</span>
                  <ScoreChip score={lead.metacritic} />
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="figure text-5xl text-hot">{rate(lead.rate)}</p>
                <p className="mt-1 text-xs text-ink-subtle">reviews a day</p>
              </div>
            </div>
          </a>
        </li>

        {rest.map((game, i) => (
          <li key={game.appid}>
            <a
              href={`https://store.steampowered.com/app/${game.appid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex h-full flex-col overflow-hidden rounded-xl border border-edge bg-surface transition-colors hover:border-edge-strong"
            >
              <div className="relative aspect-[460/215] w-full">
                {game.header_image && (
                  <Image
                    src={game.header_image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 768px) 50vw, 100vw"
                    className="object-cover"
                    unoptimized
                  />
                )}
                <span className="figure absolute top-2 left-2 rounded bg-ground/85 px-2 py-0.5 text-lg text-ink backdrop-blur">
                  {i + 2}
                </span>
              </div>
              <div className="flex flex-1 items-end justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink group-hover:text-pulse">
                    {game.name}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
                    <span className="truncate">{game.primary_genre ?? 'Uncategorised'}</span>
                    <ScoreChip score={game.metacritic} />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="figure text-2xl text-hot">{rate(game.rate)}</p>
                  <p className="text-[11px] text-ink-subtle">a day</p>
                </div>
              </div>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
