import { Clock } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { HypeExplorer } from '@/components/HypeExplorer';
import { MomentumPanel } from '@/components/MomentumPanel';
import {
  MOMENTUM_MAX_WINDOW_DAYS,
  getCatalogueFreshness,
  getHype,
  getMomentum,
} from '@/lib/queries';

export const revalidate = 3600;

const WINDOW_OPTIONS = [30, 90, 180, 365, 1095];

// A year shows all three age cohorts. Widen further only if the lake is stale
// enough that a year would come back empty.
const PREFERRED_WINDOW = 365;

function defaultWindow(stalenessDays: number | null): number {
  if (stalenessDays === null) return PREFERRED_WINDOW;
  return (
    WINDOW_OPTIONS.find((w) => w >= PREFERRED_WINDOW && w > stalenessDays) ?? 1095
  );
}

export const metadata = {
  title: 'Hype tracker',
  description:
    'Steam games ranked by current review momentum and by reviews per day since launch.',
};

export default async function HypePage() {
  const { newestRelease, stalenessDays } = await getCatalogueFreshness();
  const initialWindow = defaultWindow(stalenessDays);
  const [initialGames, momentum] = await Promise.all([
    getHype(initialWindow),
    getMomentum(10),
  ]);

  const isStale = stalenessDays !== null && stalenessDays > 60;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Review velocity"
        titleAccent="tracker"
        description="Momentum is each game's current pace between its last two fetches. The tracker below ranks recent releases by reviews per day since launch."
      />

      {isStale && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/8 px-4 py-3"
        >
          <Clock
            className="mt-0.5 h-4 w-4 shrink-0 text-warn"
            aria-hidden="true"
          />
          <p className="text-sm text-ink-muted">
            <span className="font-medium text-ink">Catalogue is stale.</span> The
            newest tracked release is{' '}
            <time dateTime={newestRelease ?? undefined}>{newestRelease}</time> —{' '}
            {stalenessDays} days ago. Velocity is measured against today, so short
            windows will be empty until the ingestion pipeline runs again.
          </p>
        </div>
      )}

      <MomentumPanel
        games={momentum.games}
        qualifying={momentum.qualifying}
        maxWindowDays={MOMENTUM_MAX_WINDOW_DAYS}
      />

      <HypeExplorer initialGames={initialGames} initialWindow={initialWindow} />
    </main>
  );
}
