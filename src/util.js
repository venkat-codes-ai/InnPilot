// Shared helpers: errors, JSON replies, hashing, input checks, database shortcuts and rate limits.

export const OPEN = "('id','help','sign','wait','key')"; // bookings that still hold a room
export const HOUR = 3600e3;
export const SESSION = 12 * HOUR;
export const MAX_TRIES = 5;
export const enc = new TextEncoder();

export class Stop extends Error {
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}
export const need = (ok, code, msg) => {
  if (!ok) throw new Stop(code, msg);
};
export const json = (data, code = 200, headers = {}) =>
  Response.json(data, { status: code, headers: { 'Cache-Control': 'no-store', ...headers } });
export const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
export const same = async (a, b) => {
  const x = await sha(String(a)),
    y = await sha(String(b));
  let d = 0;
  for (let i = 0; i < 64; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
};
export const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const whole = (v, min, max, name) => {
  need(Number.isInteger(v) && v >= min && v <= max, 400, `${name} must be from ${min} to ${max}.`);
  return v;
};
export const one = (env, sql, ...v) =>
  env.DB.prepare(sql)
    .bind(...v)
    .first();
export const all = async (env, sql, ...v) =>
  (
    await env.DB.prepare(sql)
      .bind(...v)
      .all()
  ).results;
export const run = async (env, sql, ...v) =>
  (
    await env.DB.prepare(sql)
      .bind(...v)
      .run()
  ).meta.changes;
export const demo = (env) => env.DEMO_MODE === 'on';
export const settings = async (env) =>
  Object.fromEntries((await all(env, 'SELECT k, v FROM settings')).map((r) => [r.k, r.v]));
export const timeNow = async (env) =>
  Date.now() + (demo(env) ? (await one(env, "SELECT v FROM settings WHERE k = 'clock'")).v : 0);
export const note = (env, at, who, t) =>
  run(env, 'INSERT INTO log (at, who, text) VALUES (?, ?, ?)', at, who, t);

// Count tries for a key inside a time window. Used against password and link guessing.
export async function limit(env, key, max, ms) {
  const t = Date.now();
  const r = await one(
    env,
    `INSERT INTO limits (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET
    n = CASE WHEN until <= ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until <= ?3 THEN ?2 ELSE until END RETURNING n`,
    key,
    t + ms,
    t,
  );
  need(r.n <= max, 429, 'Too many tries. Please wait and try again.');
}
