// Public demo: a shared practice account and sample guests that are replaced every day.
import { localDate, localTime } from './dates.js';
import { addBooking, sweep } from './rooms.js';
import { HOUR, need, random, one, run, demo, note, timeNow } from './util.js';

const DAY = 24 * HOUR;
// Real accounts are lowercase without spaces, so nobody can register or sign in with this name.
const DEMO_USER = 'Demo visitor';

export async function demoStaff(env) {
  need(demo(env), 403, 'The demo is off.');
  if (!(await one(env, 'SELECT 1 FROM bookings'))) await addSamples(env);
  // The salt and hash are random text, so no password can match them.
  await run(
    env,
    "INSERT INTO staff (user, salt, hash, role) VALUES (?, ?, ?, 'demo') ON CONFLICT DO NOTHING",
    DEMO_USER,
    random(),
    random(),
  );
  return (await one(env, 'SELECT id FROM staff WHERE user = ?', DEMO_USER)).id;
}

export async function resetDemo(env) {
  if (!demo(env)) return false;
  const now = Date.now();
  // Only one run can claim the reset each day.
  if (!(await run(env, "UPDATE settings SET v = ? WHERE k = 'reset' AND v <= ?", now, now - DAY)))
    return false;
  await env.DB.batch(
    [
      'DELETE FROM questions',
      'DELETE FROM bookings',
      'DELETE FROM log',
      "UPDATE rooms SET tries = 0, clean = CASE WHEN n IN ('103','105','201') THEN 0 ELSE 1 END",
      "UPDATE settings SET v = 0 WHERE k = 'clock'",
    ].map((sql) => env.DB.prepare(sql)),
  );
  await addSamples(env);
  return true;
}

// Made-up guests, one for each situation staff can meet.
async function addSamples(env) {
  const t = await timeNow(env);
  const samples = [
    ['Maria Lopez', '1 bed', 0, 2, 2, 0, 'wait'],
    ['James Miller', '2 beds', 0, 1, 2, 2, 'wait'],
    ['Chris Taylor', '1 bed', 0, 1, 1, 0, 'help'],
    ['Priya Shah', 'Suite with lounge', 1, 3, 2, 1, 'id'],
    ['Emily Brown', '2 beds', 2, 2, 2, 0, 'id'],
    ['David Kim', '1 bed', 3, 2, 1, 0, 'id'],
  ];
  // finished stays, so the report has a past week to show
  const past = [
    ['1 bed', 7, 2],
    ['2 beds', 7, 3],
    ['Suite with lounge', 6, 2],
    ['1 bed', 5, 4],
    ['1 bed', 4, 1],
    ['2 beds', 4, 3],
    ['2 beds', 3, 2],
    ['Suite with lounge', 3, 2],
    ['1 bed', 3, 1],
    ['2 beds', 2, 2],
    ['1 bed', 1, 1],
    ['1 bed', 1, 1],
  ];
  await env.DB.batch(
    past.map(([type, daysAgo, nights]) => {
      const date = localDate(t - daysAgo * DAY, env.TIMEZONE);
      return env.DB.prepare(
        `INSERT INTO bookings (link, name, src, type, date, nights, adults, kids, price, starts, ends, st, created)
        SELECT ?1, 'Past guest', 'Sample', name, ?3, ?4, 2, 0, price * ?4, ?5, ?6, 'out', ?5 FROM types WHERE name = ?2`,
      ).bind(
        random(),
        type,
        date,
        nights,
        localTime(date, 0, 15, env.TIMEZONE),
        localTime(date, nights, 11, env.TIMEZONE),
      );
    }),
  );
  for (const [name, type, inDays, nights, adults, kids, st] of samples) {
    const date = localDate(t + inDays * DAY, env.TIMEZONE);
    try {
      await addBooking(env, { name, type, date, nights, adults, kids }, 'Sample', 'Demo');
    } catch (e) {
      // for example, the owner lowered the guest limit
      console.error('Sample booking skipped', e.message);
      continue;
    }
    await run(
      env,
      'UPDATE bookings SET st = ?, why = ? WHERE id = (SELECT MAX(id) FROM bookings WHERE name = ?)',
      st,
      st === 'help' ? "Selfie doesn't match the ID." : null,
      name,
    );
  }
  await run(
    env,
    "INSERT INTO questions (booking_id, at, q, a, who, open) SELECT id, ?, 'Can we get two extra towels?', 'I''ve asked the staff.', 'Assistant', 1 FROM bookings WHERE name = 'James Miller' LIMIT 1",
    t,
  );
  await note(env, t, 'Demo', 'Sample guests added.');
  await sweep(env);
}
