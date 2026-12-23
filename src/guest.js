// The guest's private booking page.
import { chat } from './assistant.js';
import { codes } from './codes.js';
import { HOUR, Stop, sha, one, demo, limit } from './util.js';

export async function guestBooking(env, req, ip) {
  const link = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '')?.[1];
  const b = link && (await one(env, 'SELECT * FROM bookings WHERE link = ?', await sha(link)));
  if (!b) {
    await limit(env, 'link:' + ip, 30, HOUR);
    throw new Stop(404, 'This booking link is not valid.');
  }
  return b;
}
export async function guestView(env, id) {
  const b = await one(env, 'SELECT * FROM bookings WHERE id = ?', id);
  const v = {
    name: b.name,
    type: b.type,
    adults: b.adults,
    kids: b.kids,
    starts: b.starts,
    ends: b.ends,
    st: b.st,
    why: b.why,
    tz: env.TIMEZONE,
    demo: demo(env),
    chat: await chat(env, id),
  };
  return b.st === 'key' ? { ...v, room: b.room, ...(await codes(env, b)) } : v;
}
