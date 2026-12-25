// Rooms booked and booking income for each night, from 7 nights ago to 6 nights ahead.
import { localDate } from './dates.js';
import { all, one, timeNow } from './util.js';

const move = (date, days) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export async function report(env) {
  const today = localDate(await timeNow(env), env.TIMEZONE);
  const nights = Array.from({ length: 14 }, (_, i) => ({ date: move(today, i - 7), rooms: 0, income: 0 }));
  const { n: total } = await one(env, 'SELECT COUNT(*) n FROM rooms');
  // Stays last at most 14 nights, so older bookings can't reach this range.
  const bookings = await all(
    env,
    "SELECT date, nights, price FROM bookings WHERE st <> 'no' AND date > ? AND date <= ?",
    move(today, -21),
    move(today, 6),
  );
  for (const b of bookings) {
    const end = move(b.date, b.nights);
    for (const night of nights)
      if (night.date >= b.date && night.date < end) {
        night.rooms++;
        night.income += b.price / b.nights;
      }
  }
  return { today, total, nights };
}
