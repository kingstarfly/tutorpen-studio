import type { FunctionReturnType } from 'convex/server';
import type { api } from '../convex/_generated/api';

export type Notebook = NonNullable<
  FunctionReturnType<typeof api.studio.notebook>
>;
export type PageSummary = Notebook['pages'][number];
export type PageContent = NonNullable<
  FunctionReturnType<typeof api.studio.page>
>;
export type TrailEvent = PageContent['events'][number];
export type Tool = 'hand' | 'pen' | 'bar';

export const INKS = ['#2f3a36', '#2c5d8f', '#b4483a'] as const;
