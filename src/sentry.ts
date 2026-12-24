import * as Sentry from '@sentry/react';

// Sentry error and trace monitoring. The DSN is public by design; without one
// (local dev, tests) the SDK stays off and these helpers are no-ops.
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

export function startSentry(): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_RELEASE as string | undefined,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.2,
    // No session replay and no default PII: pupil ink and answers stay out of Sentry.
  });
}

export function setStudioContext(mode: 'demo' | 'account' | 'parent'): void {
  if (dsn) Sentry.setTag('studio.mode', mode);
}

export function report(error: unknown, where: string): void {
  if (dsn) Sentry.captureException(error, { tags: { where } });
  else console.error(where, error);
}

// Wraps a Convex call in a Sentry span so slow syncs show up in traces.
export function traced<T>(name: string, run: () => Promise<T>): Promise<T> {
  if (!dsn) return run();
  return Sentry.startSpan({ name, op: 'convex' }, run);
}

export const ErrorBoundary = Sentry.ErrorBoundary;
