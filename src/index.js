// InnPilot server: receives every request and sends it to the right part.
import { ask, openQuestions } from './assistant.js';
import { hashPassword, newStaff, changePassword, startSession, cookie, whoIs } from './auth.js';
import { cleanup } from './cleanup.js';
import { localDate } from './dates.js';
import { demoStaff, resetDemo } from './demo.js';
import { openDoor } from './door.js';
import { guestBooking, guestView } from './guest.js';
import { report } from './report.js';
import { sweep, finish, addBooking } from './rooms.js';
import { staffAction } from './staff.js';
import {
  OPEN,
  HOUR,
  Stop,
  need,
  json,
  sha,
  same,
  text,
  one,
  all,
  run,
  demo,
  settings,
  timeNow,
  note,
  limit,
} from './util.js';

async function api(req, env) {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    post = req.method === 'POST',
    at = `${req.method} ${path}`;
  need(
    (env.APP_KEY || '').length >= 32,
    500,
    'Setup problem: APP_KEY is missing or shorter than 32 characters.',
  );
  let d = {};
  if (post) {
    // block requests sent from other websites
    const origin = req.headers.get('Origin');
    need(!origin || origin === url.origin, 403, 'Request blocked.');
    need((req.headers.get('Content-Type') || '').startsWith('application/json'), 415, 'Send JSON.');
    const raw = await req.text();
    need(raw.length < 5000, 413, 'Request too large.');
    try {
      d = JSON.parse(raw || '{}');
    } catch {
      throw new Stop(400, 'Bad JSON.');
    }
    need(d && typeof d === 'object' && !Array.isArray(d), 400, 'Bad request.');
  }
  const ip = req.headers.get('CF-Connecting-IP') || 'local',
    secure = url.protocol === 'https:';

  if (at === 'GET info') {
    const { clock, keep, reset, ...rules } = await settings(env);
    return json({
      rules,
      types: await all(env, 'SELECT name, price FROM types ORDER BY price'),
      today: localDate(await timeNow(env), env.TIMEZONE),
      demo: demo(env),
    });
  }
  if (at === 'POST bookings') {
    need(demo(env), 503, 'Online payment is not connected yet.');
    await limit(env, 'book:' + ip, 20, HOUR);
    return json(await addBooking(env, d, 'Website', 'Guest'), 201);
  }
  if (path === 'guest' || path.startsWith('guest/')) {
    let b = await guestBooking(env, req, ip);
    const t = await sweep(env);
    b = await one(env, 'SELECT * FROM bookings WHERE id = ?', b.id);
    if (at === 'POST guest/id') {
      need(b.st === 'id', 409, 'The ID step is already done.');
      need(demo(env), 503, 'ID checking is not connected yet.');
      const s = await settings(env),
        age = d.sample === 'young' ? 19 : 34;
      let why = null,
        young = 0;
      if (age < s.age) {
        young = 1;
        why = `Guest is ${age}. Minimum age is ${s.age}.`;
      } else if (d.sample !== 'ok') why = "Selfie doesn't match the ID.";
      await run(
        env,
        "UPDATE bookings SET st = ?, why = ?, young = ? WHERE id = ? AND st = 'id'",
        why ? 'help' : 'sign',
        why,
        young,
        b.id,
      );
      await note(env, t, 'Guest', `${b.name}: ID check ${why ? 'stopped. ' + why : 'passed.'}`);
    } else if (at === 'POST guest/sign') {
      need(b.st === 'sign', 409, 'This booking is not ready to sign.');
      need(
        text(d.name, 60).toLowerCase() === b.name.toLowerCase(),
        400,
        `Type the name as booked: ${b.name}`,
      );
      await run(env, "UPDATE bookings SET st = 'wait' WHERE id = ? AND st = 'sign'", b.id);
      await note(env, t, 'Guest', `${b.name} signed the guest card.`);
      await sweep(env);
    } else if (at === 'POST guest/checkout') {
      need(b.st === 'key', 409, 'There is no active stay.');
      await finish(env, b, t, 'Guest', `${b.name} checked out of room ${b.room}.`);
    } else if (at === 'POST guest/ask') await ask(env, b, d, t);
    else need(at === 'GET guest', 404, 'Not found.');
    return json(await guestView(env, b.id));
  }
  if (at === 'POST staff/setup') {
    // works once, for the first owner account
    await limit(env, 'setup:' + ip, 5, HOUR / 4);
    need(
      (env.SETUP_KEY || '').length >= 12 && (await same(d.key, env.SETUP_KEY)),
      403,
      'The setup key is wrong.',
    );
    const r = await one(
      env,
      "INSERT INTO staff (user, salt, hash, role) SELECT ?, ?, ?, 'owner' WHERE NOT EXISTS (SELECT 1 FROM staff WHERE role = 'owner') RETURNING id",
      ...(await newStaff(d)),
    );
    need(r, 409, 'The owner account already exists. Please sign in.');
    return json({ ok: true }, 201, await startSession(env, r.id, secure));
  }
  if (at === 'POST staff/demo') {
    await limit(env, 'demo:' + ip, 20, HOUR);
    return json({ ok: true }, 200, await startSession(env, await demoStaff(env), secure));
  }
  if (at === 'POST staff/login') {
    const user = text(d.user, 40).toLowerCase(),
      password = typeof d.password === 'string' ? d.password.slice(0, 200) : '';
    await limit(env, `login:${ip}`, 20, HOUR / 4);
    await limit(env, `login:${ip}:${user}`, 5, HOUR / 4);
    const s = await one(env, 'SELECT * FROM staff WHERE user = ?', user),
      h = await hashPassword(password, s?.salt || 'nobody');
    need(s && (await same(h, s.hash)), 401, 'Wrong username or password.');
    await run(env, 'DELETE FROM limits WHERE k = ?', `login:${ip}:${user}`);
    return json({ ok: true }, 200, await startSession(env, s.id, secure));
  }
  if (at === 'POST door/open') {
    // a real lock uses DOOR_KEY, the simulator uses a staff login
    const key = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || '')?.[1];
    need(
      (await whoIs(env, req)) ||
        (key && (env.DOOR_KEY || '').length >= 32 && (await same(key, env.DOOR_KEY))),
      401,
      'Please sign in as staff first.',
    );
    return json(await openDoor(env, d));
  }
  if (at === 'GET staff/ready')
    return json({ setup: !(await one(env, "SELECT 1 FROM staff WHERE role = 'owner'")), demo: demo(env) });
  if (path.startsWith('staff/')) {
    const me = await whoIs(env, req);
    need(me, 401, 'Please sign in.');
    if (at === 'POST staff/logout') {
      await run(env, 'DELETE FROM sessions WHERE hash = ?', await sha(cookie(req)));
      return json({ ok: true }, 200, {
        'Set-Cookie': 'staff=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0',
      });
    }
    if (at === 'GET staff/report') return json(await report(env));
    if (at === 'POST staff/password') {
      need(me.role !== 'demo', 403, 'The demo account has no password.');
      await limit(env, 'password:' + me.id, 5, HOUR / 4);
      await changePassword(env, me, d);
      await note(env, await timeNow(env), me.user, 'Changed their password.');
      return json({ ok: true }, 200, await startSession(env, me.id, secure));
    }
    if (at === 'POST staff/action') return json(await staffAction(env, me, d));
    if (at === 'POST staff/bookings')
      return json(await addBooking(env, d, text(d.src, 40) || 'Staff', me.user), 201);
    if (at === 'POST staff/users') {
      need(me.role === 'owner', 403, 'Only the owner can add staff.');
      const s = await newStaff(d);
      need(
        await run(
          env,
          "INSERT INTO staff (user, salt, hash, role) VALUES (?, ?, ?, 'staff') ON CONFLICT DO NOTHING",
          ...s,
        ),
        409,
        'That username is taken.',
      );
      await note(env, await timeNow(env), me.user, `Added staff account ${s[0]}.`);
      return json({ ok: true }, 201);
    }
    if (at === 'GET staff/state') {
      const now = await sweep(env),
        { clock, reset, ...rules } = await settings(env);
      return json({
        me,
        now,
        clock,
        rules,
        tz: env.TIMEZONE,
        demo: demo(env),
        rooms: await all(env, 'SELECT * FROM rooms ORDER BY n'),
        bookings: await all(
          env,
          `SELECT id, name, src, type, adults, kids, starts, ends, st, why, young, room, over FROM bookings WHERE st IN ${OPEN} OR ends > ? ORDER BY starts, id LIMIT 200`,
          now - 48 * HOUR,
        ),
        questions: await openQuestions(env),
        ai: Boolean(env.AI),
        ...(me.role === 'owner' && {
          facts: await all(env, 'SELECT * FROM facts ORDER BY topic'),
          team: await all(env, 'SELECT id, user, role FROM staff ORDER BY user'),
        }),
        log: await all(env, 'SELECT at, who, text FROM log ORDER BY id DESC LIMIT 60'),
      });
    }
  }
  throw new Stop(404, 'Not found.');
}

export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/'))
      return new Response('Page not found', { status: 404 });
    try {
      return await api(req, env);
    } catch (e) {
      if (e instanceof Stop) return json({ error: e.message }, e.code);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
  async scheduled(event, env) {
    await sweep(env);
    await cleanup(env);
    await resetDemo(env);
  },
};
