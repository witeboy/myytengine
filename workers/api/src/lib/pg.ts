// Postgres access for the auth tables (Railway Postgres, reached through the
// HYPERDRIVE binding in production).
//
// The rest of the app lives in D1; Postgres holds identity only, the same split
// every other rcinc.app app uses.

import { createClient, type Sql } from './pgcompat';
import type { Env } from '../types';

export type { Sql };

/**
 * Accepts the forms a connection string actually arrives in.
 *
 * A value copied as a ready-to-run `psql '…'` command, or pasted into a terminal
 * prompt, often keeps its quotes or a trailing newline. Normalise here rather
 * than making setup a guessing game.
 */
export function normalizeConnectionString(raw: string): string {
  let value = String(raw).trim();
  value = value.replace(/^psql\s+/i, '').trim();
  value = value.replace(/^(['"])([\s\S]*)\1$/, '$2').trim();
  // postgres:// and postgresql:// are the same scheme; the driver only takes the latter.
  if (value.startsWith('postgres://')) {
    value = `postgresql://${value.slice('postgres://'.length)}`;
  }
  return value;
}

/** Describes a malformed value without echoing the credential itself. */
function shapeOf(value: string): string {
  const scheme = value.split('://')[0] || '(none)';
  let host = '(unparseable)';
  try {
    host = new URL(value).host || '(empty)';
  } catch {
    /* leave as unparseable */
  }
  return `scheme "${scheme}", host "${host}", length ${value.length}`;
}

/**
 * Tagged-template query function bound to this deployment's auth database.
 * Values interpolated into the template are sent as bind parameters, never
 * concatenated into the statement.
 */
export function db(env: Env): Sql {
  if (env.HYPERDRIVE) {
    const pooled = env.HYPERDRIVE.connectionString;
    return createClient(() => pooled);
  }
  if (!env.AUTH_DATABASE_URL) {
    throw new Error('AUTH_DATABASE_URL is not configured — bind HYPERDRIVE or set it with `wrangler secret put`.');
  }
  const url = normalizeConnectionString(env.AUTH_DATABASE_URL);

  if (!/^postgresql:\/\/[^:@/]+:[^@]*@[^/]+\/.+/.test(url)) {
    throw new Error(
      'AUTH_DATABASE_URL is not a Postgres connection string. Expected ' +
        'postgresql://user:password@host/dbname — got ' +
        shapeOf(url) +
        '.',
    );
  }
  return createClient(() => url);
}

/** First row of a result set, or null. Mirrors `one()` in the other apps. */
export function one<T = Record<string, any>>(rows: unknown): T | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return rows[0] as T;
}
