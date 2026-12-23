// Deletes guest details after the number of days the owner chose.
import { HOUR, settings, timeNow } from './util.js';

export async function cleanup(env) {
  const before = (await timeNow(env)) - (await settings(env)).keep * 24 * HOUR;
  const old =
    "st IN ('out','no') AND name <> 'Deleted guest' AND (ends <= ?1 OR (st = 'no' AND created <= ?1))";
  // The booking row stays for reports, but nothing in it points to a person.
  const res = await env.DB.batch([
    env.DB.prepare(`DELETE FROM questions WHERE booking_id IN (SELECT id FROM bookings WHERE ${old})`).bind(
      before,
    ),
    env.DB.prepare(
      `UPDATE bookings SET name = 'Deleted guest', email = NULL, why = NULL, young = 0, link = 'deleted-' || id WHERE ${old}`,
    ).bind(before),
    env.DB.prepare('DELETE FROM log WHERE at <= ?').bind(before),
    env.DB.prepare('DELETE FROM limits WHERE until <= ?').bind(Date.now()),
    env.DB.prepare('DELETE FROM sessions WHERE ends <= ?').bind(Date.now()),
  ]);
  return res[1].meta.changes;
}
