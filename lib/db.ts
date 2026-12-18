import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function db(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true });
  return (env as CloudflareEnv).DB;
}

export async function all<T>(sql: string, ...params: unknown[]): Promise<T[]> {
  const d = await db();
  const res = await d.prepare(sql).bind(...params).all<T>();
  return res.results ?? [];
}

export async function first<T>(sql: string, ...params: unknown[]): Promise<T | null> {
  const d = await db();
  return (await d.prepare(sql).bind(...params).first<T>()) ?? null;
}

export async function run(sql: string, ...params: unknown[]) {
  const d = await db();
  return d.prepare(sql).bind(...params).run();
}

/** Run several statements atomically (D1 batch = one transaction). */
export async function batch(stmts: [string, ...unknown[]][]) {
  const d = await db();
  return d.batch(stmts.map(([sql, ...p]) => d.prepare(sql).bind(...p)));
}

/** Timestamp in the same text format the existing rows use: 2026-09-09T16:54:15.283+00:00 */
export function nowTs(date = new Date()): string {
  return date.toISOString().replace("Z", "+00:00");
}

/** A calendar day (YYYY-MM-DD) stored as midnight UTC, matching existing transaction dates. */
export function dayTs(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid date");
  return `${day}T00:00:00.000+00:00`;
}

/** cuid-like id: lowercase, starts with "c", sortable by time. */
export function newId(): string {
  const t = Date.now().toString(36);
  const r = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
  return `c${t}${r}`.slice(0, 25);
}
