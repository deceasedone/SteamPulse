import type { ReactNode } from 'react';

interface PageHeaderProps {
  /** First half of the heading, rendered in blue. */
  title: string;
  /** Second half, rendered in green. Omit for a single-colour heading. */
  titleAccent?: string;
  description?: string;
  action?: ReactNode;
}

export function PageHeader({ title, titleAccent, description, action }: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl leading-none font-bold tracking-tight text-balance sm:text-5xl">
          <span className="text-pulse">{title}</span>
          {titleAccent && <span className="text-lime"> {titleAccent}</span>}
        </h1>
        {description && (
          <p className="mt-3 max-w-2xl text-base text-ink-muted">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** "Data as of …" pill shown in page headers. */
export function FreshnessPill({ isoDate }: { isoDate: string }) {
  return (
    <span className="flex w-fit items-center gap-2 rounded-full border border-edge bg-surface px-3 py-1.5 text-xs text-ink-subtle">
      <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden="true" />
      Data fetched{' '}
      <time dateTime={isoDate}>
        {new Date(isoDate).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}
      </time>
    </span>
  );
}
