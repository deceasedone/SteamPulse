import Image from 'next/image';
import type { ReactNode } from 'react';
import { ScoreChip } from '@/components/ScoreChip';

export interface RankedItem {
  key: string | number;
  href?: string;
  title: string;
  detail?: string;
  score?: number | null;
  /** Game header art. Three or more on the lead item render as a mosaic. */
  images: string[];
  figure: string;
  figureLabel: string;
}

interface Props {
  items: RankedItem[];
  /** Text colour class for the figures. */
  accent: string;
  emptyText: string;
}

function Wrap({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
}

function Cover({ images }: { images: string[] }) {
  if (images.length >= 3) {
    return (
      <div className="grid aspect-[460/215] grid-cols-3 grid-rows-2 gap-px bg-edge">
        {images.slice(0, 3).map((src, i) => (
          <div key={src} className={`relative ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
            <Image src={src} alt="" fill sizes="(min-width: 1024px) 22vw, 60vw" className="object-cover" unoptimized />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="relative aspect-[460/215] bg-surface-hover">
      {images[0] && (
        <Image src={images[0]} alt="" fill sizes="(min-width: 1024px) 30vw, 100vw" className="object-cover" unoptimized />
      )}
    </div>
  );
}

function Meta({ detail, score }: { detail?: string; score?: number | null }) {
  return (
    <div className="mt-1 flex min-w-0 items-center gap-2 text-sm text-ink-muted">
      {detail && <span className="truncate">{detail}</span>}
      <ScoreChip score={score} />
    </div>
  );
}

/** One ranked entry with a thumbnail. Also used on its own, e.g. the Momentum panel. */
export function RankedRow({ item, rank, accent }: { item: RankedItem; rank: number; accent: string }) {
  return (
    <Wrap
      href={item.href}
      className="group flex items-center gap-3 rounded-lg bg-surface-raised p-2 pr-3 transition-colors hover:bg-surface-hover"
    >
      <div className="relative h-12 w-[6.4rem] shrink-0 overflow-hidden rounded bg-surface-hover">
        {item.images[0] && (
          <Image src={item.images[0]} alt="" fill sizes="104px" className="object-cover" unoptimized />
        )}
        <span className="figure absolute top-1 left-1 rounded bg-ground/85 px-1.5 py-0.5 text-sm text-ink">
          {rank}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink group-hover:text-pulse">{item.title}</p>
        <Meta detail={item.detail} score={item.score} />
      </div>
      <div className="shrink-0 text-right">
        <p className={`figure text-xl ${accent}`}>{item.figure}</p>
        <p className="text-[11px] text-ink-subtle">{item.figureLabel}</p>
      </div>
    </Wrap>
  );
}

/** A ranking where the leader shows its art and the rest carry a thumbnail. */
export function RankedArtList({ items, accent, emptyText }: Props) {
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-ink-subtle">{emptyText}</p>;
  }
  const [lead, ...rest] = items;

  return (
    <ol className="space-y-2">
      <li>
        <Wrap
          href={lead.href}
          className="group block overflow-hidden rounded-lg border border-edge bg-surface-raised transition-colors hover:border-edge-strong"
        >
          <div className="relative">
            <Cover images={lead.images} />
            <span className="figure absolute top-2 left-2 rounded bg-ground/85 px-2 py-0.5 text-lg text-ink backdrop-blur">
              1
            </span>
          </div>
          <div className="flex items-end justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-display line-clamp-2 text-xl leading-tight font-bold text-ink group-hover:text-pulse">
                {lead.title}
              </p>
              <Meta detail={lead.detail} score={lead.score} />
            </div>
            <div className="shrink-0 text-right">
              <p className={`figure text-3xl ${accent}`}>{lead.figure}</p>
              <p className="mt-0.5 text-xs text-ink-subtle">{lead.figureLabel}</p>
            </div>
          </div>
        </Wrap>
      </li>

      {rest.map((item, i) => (
        <li key={item.key}>
          <RankedRow item={item} rank={i + 2} accent={accent} />
        </li>
      ))}
    </ol>
  );
}
