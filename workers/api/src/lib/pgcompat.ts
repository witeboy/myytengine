// A Neon-shaped query client on the `postgres` driver, for Railway Postgres behind
// Cloudflare Hyperdrive. Tagged templates send interpolated values as bind
// parameters. A Worker cannot share a socket between requests, so each query
// opens one short-lived connection; Hyperdrive keeps the real pool warm.

import postgres from 'postgres';

const OPTIONS = { max: 1, prepare: false, fetch_types: false, idle_timeout: 5 } as const;

type Query = { strings?: TemplateStringsArray; values: unknown[]; text?: string };

async function withClient<T>(url: string, fn: (c: postgres.Sql) => Promise<T>): Promise<T> {
  const client = postgres(url, OPTIONS);
  try {
    return await fn(client);
  } finally {
    client.end({ timeout: 5 }).catch(() => {});
  }
}

function exec(client: postgres.Sql, q: Query): Promise<any[]> {
  const pending = q.strings
    ? client(q.strings, ...(q.values as any[]))
    : client.unsafe(q.text as string, q.values as any[]);
  return Promise.resolve(pending).then((rows) => [...rows]);
}

export type Sql = ((strings: TemplateStringsArray, ...values: unknown[]) => Promise<any[]>) & {
  query: (text: string, values?: unknown[]) => Promise<any[]>;
};

export function createClient(getUrl: () => string): Sql {
  const run = (q: Query) => withClient(getUrl(), (c) => exec(c, q));
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => run({ strings, values })) as Sql;
  sql.query = (text, values = []) => run({ text, values });
  return sql;
}
