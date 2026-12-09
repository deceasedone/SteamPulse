interface Stat {
  label: string;
  value: string;
  note?: string;
}

/** One band of figures with hairline dividers, rather than a grid of cards. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <section
      aria-label="Catalogue figures"
      className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-edge bg-edge sm:grid-cols-3 lg:grid-cols-6"
    >
      {stats.map((s) => (
        <div key={s.label} className="bg-surface px-5 py-4">
          <p className="text-sm text-ink-muted">{s.label}</p>
          <p className="figure mt-2 text-4xl text-ink">{s.value}</p>
          {s.note && <p className="mt-2 text-xs text-ink-subtle">{s.note}</p>}
        </div>
      ))}
    </section>
  );
}
