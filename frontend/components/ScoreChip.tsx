/** Metacritic score tinted by the site's own convention: 75+ good, 50+ mixed. */
export function ScoreChip({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) return null;
  const tone =
    score >= 75
      ? 'bg-lime/15 text-lime'
      : score >= 50
        ? 'bg-warn/15 text-warn'
        : 'bg-danger/15 text-danger';
  return (
    <span
      className={`figure inline-flex h-6 min-w-8 items-center justify-center rounded px-1.5 text-base ${tone}`}
      aria-label={`Metacritic score ${score}`}
      title={`Metacritic ${score}`}
    >
      {score}
    </span>
  );
}
