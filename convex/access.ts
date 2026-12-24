import { ConvexError } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';

const DEMO_KEY = /^[A-Za-z0-9_-]{24,64}$/;

export type Owner = { key: string; mode: 'demo' | 'account'; name: string };

// The signed-in WorkOS identity wins. Otherwise a Judge Demo browser key, which
// is an unguessable secret that never leaves that browser or the share link.
export async function ownerOf(
  ctx: QueryCtx | MutationCtx,
  demoKey: string | undefined,
): Promise<Owner | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity) {
    return {
      key: `workos:${identity.subject}`,
      mode: 'account',
      name: identity.givenName ?? identity.name ?? 'My',
    };
  }
  if (demoKey && DEMO_KEY.test(demoKey)) {
    return { key: `demo:${demoKey}`, mode: 'demo', name: 'Judge' };
  }
  return null;
}

export async function requireOwner(
  ctx: QueryCtx | MutationCtx,
  demoKey: string | undefined,
): Promise<Owner> {
  const owner = await ownerOf(ctx, demoKey);
  if (!owner) throw new ConvexError('Sign in or start the Judge Demo first.');
  return owner;
}

export async function ownedPage(
  ctx: QueryCtx | MutationCtx,
  demoKey: string | undefined,
  pageId: Id<'pages'>,
): Promise<{ page: Doc<'pages'>; notebook: Doc<'notebooks'> }> {
  const owner = await requireOwner(ctx, demoKey);
  const page = await ctx.db.get('pages', pageId);
  const notebook = page && (await ctx.db.get('notebooks', page.notebookId));
  if (!page || !notebook || notebook.ownerKey !== owner.key) {
    throw new ConvexError('That page is not in your notebook.');
  }
  return { page, notebook };
}

export function shareCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
