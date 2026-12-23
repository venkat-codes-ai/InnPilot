// Bookings, room assignment and checkout.
import { localDate, localTime } from './dates.js';
import { OPEN, HOUR, need, random, sha, text, whole, one, all, settings, timeNow, note } from './util.js';

export async function sweep(env) {
  // end finished stays, then fill waiting guests
  const t = await timeNow(env);
  const done = await all(env, `SELECT id, name, room FROM bookings WHERE st IN ${OPEN} AND ends <= ?`, t);
  for (const b of done)
    await finish(
      env,
      b,
      t,
      'System',
      b.room
        ? `${b.name} reached checkout. Room ${b.room} code stopped working.`
        : `${b.name}'s booking ended without check-in.`,
    );
  const waiting = await all(
    env,
    "SELECT id, name FROM bookings WHERE st = 'wait' AND starts <= ? ORDER BY starts, id",
    t + 12 * HOUR,
  );
  for (const b of waiting) {
    const r = await one(
      env,
      `UPDATE bookings SET st = 'key', room = (SELECT n FROM rooms r WHERE r.type = bookings.type AND r.clean = 1 AND NOT EXISTS (SELECT 1 FROM bookings x WHERE x.room = r.n AND x.st = 'key') ORDER BY n LIMIT 1)
      WHERE id = ? AND st = 'wait' AND EXISTS (SELECT 1 FROM rooms r WHERE r.type = bookings.type AND r.clean = 1 AND NOT EXISTS (SELECT 1 FROM bookings x WHERE x.room = r.n AND x.st = 'key')) RETURNING room`,
      b.id,
    );
    if (r) await note(env, t, 'System', `Room ${r.room} assigned to ${b.name}.`);
  }
  return t;
}
export async function finish(env, b, t, who, message) {
  // stop the code and mark the room dirty together
  const res = await env.DB.batch([
    env.DB.prepare(
      "UPDATE rooms SET clean = 0, tries = 0 WHERE n = (SELECT room FROM bookings WHERE id = ? AND st = 'key')",
    ).bind(b.id),
    env.DB.prepare(`UPDATE bookings SET st = 'out', over = 0 WHERE id = ? AND st IN ${OPEN}`).bind(b.id),
  ]);
  if (res[1].meta.changes) await note(env, t, who, message);
}
export async function addBooking(env, d, src, who) {
  const s = await settings(env),
    t = await timeNow(env),
    tz = env.TIMEZONE;
  const name = text(d.name, 60),
    email = text(d.email, 120);
  need(name.length >= 2, 400, 'Enter the guest name.');
  need(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, 'Check the email address.');
  need(
    /^\d{4}-\d\d-\d\d$/.test(d.date) && new Date(d.date + 'T00:00:00Z').toJSON()?.slice(0, 10) === d.date,
    400,
    'Choose a check-in date.',
  );
  need(
    d.date >= localDate(t, tz) && d.date <= localDate(t + 365 * 24 * HOUR, tz),
    400,
    'Choose a date from today to one year ahead.',
  );
  const nights = whole(d.nights, 1, 14, 'Nights'),
    adults = whole(d.adults, 1, s.adults, 'Adults'),
    kids = whole(d.kids, 0, s.kids, 'Kids');
  const type = await one(env, 'SELECT name, price FROM types WHERE name = ?', text(d.type, 60));
  need(type, 400, 'Choose a room type.');
  const starts = localTime(d.date, 0, 15, tz),
    ends = localTime(d.date, nights, 11, tz),
    link = random();
  // One statement checks for space and saves, so two guests can't take the last room.
  const r = await one(
    env,
    `INSERT INTO bookings (link, name, email, src, type, date, nights, adults, kids, price, starts, ends, created)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13
    WHERE (SELECT COUNT(*) FROM bookings WHERE type = ?5 AND st IN ${OPEN} AND starts < ?12 AND ends > ?11) < (SELECT COUNT(*) FROM rooms WHERE type = ?5) RETURNING id`,
    await sha(link),
    name,
    email || null,
    src,
    type.name,
    d.date,
    nights,
    adults,
    kids,
    type.price * nights,
    starts,
    ends,
    t,
  );
  need(r, 409, 'That room type is full for those dates.');
  await note(
    env,
    t,
    who,
    `${name} booked ${type.name} for ${d.date}, ${nights} night${nights > 1 ? 's' : ''}.`,
  );
  return { link };
}
