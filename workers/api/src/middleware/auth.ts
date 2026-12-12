// Auth middleware: replaces the original platform's `createClientFromRequest(req).auth.me()`.
//
// The SPA signs in through the self-hosted routes in routes/auth.ts, which set an
// opaque session token in an httpOnly cookie (lib/session.ts). Every ported
// function then receives `ctx.user` already populated, so the old
//     const user = await the hosted auth SDK; if (!user) return 401
// prologue is deleted from all ~274 handlers.

import { unauthorized } from '../lib/http';
import { currentUser } from '../lib/session';
import type { Env, User } from '../types';

export async function authenticate(req: Request, env: Env): Promise<User> {
  const session = await currentUser(env, req);
  if (!session) throw unauthorized('Not signed in');
  return { id: session.id, email: session.email, name: session.name };
}
