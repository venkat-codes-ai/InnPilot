// Runs the real server code against a temporary local database. Nothing goes online.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import app from '../src/index.js';
import { localTime } from '../src/dates.js';

let proxy,
  env,
  staff = '',
  ip = 0;
before(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = {
    DB: proxy.env.DB,
    TIMEZONE: 'America/New_York',
    DEMO_MODE: 'on',
    APP_KEY: 'a'.repeat(40),
    SETUP_KEY: 'setup-key-for-tests',
    DOOR_KEY: 'd'.repeat(40),
  };
  const sql = readFileSync(new URL('../migrations/0001_start.sql', import.meta.url), 'utf8').replace(
    /--.*$/gm,
    '',
  );
  for (const s of sql.split(';')) if (s.trim()) await env.DB.prepare(s).run();
  await env.DB.prepare('UPDATE rooms SET clean = 1').run();
});
after(() => proxy.dispose());

async function call(method, path, body, headers = {}, e = env) {
  const res = await app.fetch(
    new Request('http://motel.test/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'ip' + ip, ...headers },
      body: body && JSON.stringify(body),
    }),
    e,
  );
  return { code: res.status, cookie: res.headers.get('Set-Cookie'), ...(await res.json()) };
}
const asStaff = (method, path, body) => call(method, path, body, { Cookie: staff });
const act = (b) => asStaff('POST', 'staff/action', b);
const door = (b) => call('POST', 'door/open', b, { Authorization: 'Bearer ' + env.DOOR_KEY });
const today = async () => (await call('GET', 'info')).today;
const guest = (link) => ({ Authorization: 'Bearer ' + link });
async function book(over = {}) {
  ip++;
  return call('POST', 'bookings', {
    name: 'Alex Carter',
    type: '1 bed',
    date: await today(),
    nights: 1,
    adults: 2,
    kids: 0,
    ...over,
  });
}
async function checkIn(over) {
  const { link } = await book(over);
  await call('POST', 'guest/id', { sample: 'ok' }, guest(link));
  return { link, ...(await call('POST', 'guest/sign', { name: 'alex carter' }, guest(link))) };
}
// Move the test clock to a local hour today or tomorrow
async function goTo(hour) {
  for (let i = 0; i < 25; i++) {
    const { now } = await asStaff('GET', 'staff/state');
    if (
      +new Intl.DateTimeFormat('en-US', { timeZone: env.TIMEZONE, hour: 'numeric', hourCycle: 'h23' }).format(
        now,
      ) === hour
    )
      return;
    await act({ do: 'clock', hours: 1 });
  }
  assert.fail('clock did not reach the hour');
}

test('owner setup works once and needs the setup key', async () => {
  const d = { user: 'owner', password: 'long enough password' };
  assert.equal((await call('POST', 'staff/setup', { ...d, key: 'wrong' })).code, 403);
  assert.equal(
    (await call('POST', 'staff/setup', { ...d, password: 'short', key: env.SETUP_KEY })).code,
    400,
  );
  const r = await call('POST', 'staff/setup', { ...d, key: env.SETUP_KEY });
  assert.equal(r.code, 201);
  assert.match(r.cookie, /HttpOnly; SameSite=Strict/);
  staff = r.cookie.split(';')[0];
  assert.equal((await call('POST', 'staff/setup', { ...d, user: 'second', key: env.SETUP_KEY })).code, 409);
});
test('staff pages and doors refuse strangers', async () => {
  assert.equal((await call('GET', 'staff/state')).code, 401);
  assert.equal((await call('POST', 'staff/action', { do: 'clean', room: '101' })).code, 401);
  assert.equal((await call('POST', 'door/open', { room: '101', pin: '000000' })).code, 401);
  assert.equal((await call('GET', 'guest', null, guest('0'.repeat(64)))).code, 404);
  assert.equal(
    (await call('POST', 'staff/action', { do: 'clean' }, { Cookie: staff, Origin: 'https://evil.test' }))
      .code,
    403,
  );
});
test('login works and blocks password guessing', async () => {
  ip = 'login';
  assert.equal(
    (await call('POST', 'staff/login', { user: 'owner', password: 'long enough password' })).code,
    200,
  );
  for (let i = 0; i < 5; i++)
    assert.equal((await call('POST', 'staff/login', { user: 'owner', password: 'wrong' })).code, 401);
  assert.equal(
    (await call('POST', 'staff/login', { user: 'owner', password: 'long enough password' })).code,
    429,
  );
  ip = 0;
});
test('passwords, links, PINs and QR codes are not stored', async () => {
  await goTo(9);
  const g = await checkIn();
  assert.equal(g.st, 'key');
  assert.match(g.pin, /^\d{6}$/);
  const dump = JSON.stringify([
    await env.DB.prepare('SELECT * FROM bookings').all(),
    await env.DB.prepare('SELECT * FROM staff').all(),
    await env.DB.prepare('SELECT * FROM log').all(),
  ]);
  for (const secret of [g.link, g.qr, 'long enough password']) assert.ok(!dump.includes(secret));
  assert.ok(!JSON.stringify(await asStaff('GET', 'staff/state')).includes(g.qr));
  assert.ok(!JSON.stringify((await asStaff('GET', 'staff/state')).bookings).includes('"pin"'));
  await act({
    do: 'checkout',
    id: (await asStaff('GET', 'staff/state')).bookings.find((b) => b.room === g.room && b.st === 'key').id,
  });
  await act({ do: 'clean', room: g.room });
});
test('a code opens only its room, only during the stay', async () => {
  await goTo(10);
  const g = await checkIn();
  assert.match((await door({ room: g.room, pin: g.pin })).message, /early/);
  await goTo(15);
  assert.equal((await door({ room: g.room, pin: g.pin })).open, true);
  assert.equal((await door({ room: g.room, qr: g.qr })).open, true);
  assert.equal((await door({ room: '106', pin: g.pin })).open, false);
  await goTo(11);
  assert.equal((await door({ room: g.room, pin: g.pin })).open, false);
  assert.equal((await asStaff('GET', 'staff/state')).rooms.find((r) => r.n === g.room).clean, 0);
  assert.equal((await call('GET', 'guest', null, guest(g.link))).pin, undefined);
  await act({ do: 'clean', room: g.room });
  await act({ do: 'unlock', room: g.room });
  await act({ do: 'unlock', room: '106' });
});
test('a new code stops the old one', async () => {
  const g = await checkIn();
  await goTo(15);
  const id = (await asStaff('GET', 'staff/state')).bookings.find(
    (b) => b.room === g.room && b.st === 'key',
  ).id;
  await act({ do: 'newkey', id });
  assert.equal((await door({ room: g.room, qr: g.qr })).open, false);
  assert.equal(
    (await door({ room: g.room, qr: (await call('GET', 'guest', null, guest(g.link))).qr })).open,
    true,
  );
  await act({ do: 'checkout', id });
  await act({ do: 'clean', room: g.room });
});
test('keypad locks after 5 wrong tries, even when sent together', async () => {
  const g = await checkIn();
  await goTo(15);
  await Promise.all(Array.from({ length: 12 }, () => door({ room: g.room, pin: 'x' })));
  assert.match((await door({ room: g.room, pin: g.pin })).message, /locked/);
  await act({ do: 'unlock', room: g.room });
  assert.equal((await door({ room: g.room, pin: g.pin })).open, true);
  await door({ room: g.room, pin: g.pin, people: 4 });
  assert.equal(
    (await asStaff('GET', 'staff/state')).bookings.find((b) => b.room === g.room && b.st === 'key').over,
    4,
  );
  await call('POST', 'guest/checkout', {}, guest(g.link));
  await act({ do: 'clean', room: g.room });
});
test('age and ID problems stop check-in', async () => {
  const a = await book();
  let r = await call('POST', 'guest/id', { sample: 'young' }, guest(a.link));
  assert.equal(r.st, 'help');
  assert.match(r.why, /Minimum age is 21/);
  assert.equal((await call('POST', 'guest/sign', { name: 'Alex Carter' }, guest(a.link))).code, 409);
  const young = (await asStaff('GET', 'staff/state')).bookings.find((b) => b.young);
  assert.equal((await act({ do: 'approve', id: young.id })).code, 403);
  await act({ do: 'cancel', id: young.id });
  const b = await book();
  await call('POST', 'guest/id', { sample: 'face' }, guest(b.link));
  const h = (await asStaff('GET', 'staff/state')).bookings.find((x) => x.st === 'help');
  await act({ do: 'approve', id: h.id });
  assert.equal((await call('GET', 'guest', null, guest(b.link))).st, 'sign');
  await act({ do: 'cancel', id: h.id });
});
test('two guests cannot take the last room', async () => {
  const r = await Promise.all([1, 2, 3, 4, 5].map(() => book({ type: 'Suite with lounge' })));
  assert.equal(r.filter((x) => x.code === 201).length, 2);
  assert.equal(r.filter((x) => x.code === 409).length, 3);
});
test('a guest waits for a clean room', async () => {
  await env.DB.prepare("UPDATE rooms SET clean = 0 WHERE type = '2 beds'").run();
  const g = await checkIn({ type: '2 beds' });
  assert.equal(g.st, 'wait');
  assert.equal(g.pin, undefined);
  await act({ do: 'clean', room: '105' });
  assert.equal((await call('GET', 'guest', null, guest(g.link))).room, '105');
});
test('bad bookings are refused', async () => {
  for (const x of [
    { adults: 3 },
    { kids: 3 },
    { nights: 0 },
    { nights: 1.5 },
    { date: '2020-01-01' },
    { date: '2027-02-31' },
    { type: 'Castle' },
    { name: '' },
    { email: 'nope' },
  ])
    assert.equal((await book(x)).code, 400, JSON.stringify(x));
});
test('only the owner changes rules and adds staff', async () => {
  assert.equal(
    (await asStaff('POST', 'staff/users', { user: 'desk', password: 'another long password' })).code,
    201,
  );
  ip = 'desk';
  const c = (
    await call('POST', 'staff/login', { user: 'desk', password: 'another long password' })
  ).cookie.split(';')[0];
  ip = 0;
  assert.equal(
    (await call('POST', 'staff/action', { do: 'rules', age: 18, adults: 2, kids: 2 }, { Cookie: c })).code,
    403,
  );
  assert.equal(
    (await call('POST', 'staff/users', { user: 'pal', password: 'another long password' }, { Cookie: c }))
      .code,
    403,
  );
  assert.equal((await act({ do: 'rules', age: 18, adults: 2, kids: 2 })).code, 200);
  await call('POST', 'staff/logout', {}, { Cookie: c });
  assert.equal((await call('GET', 'staff/state', null, { Cookie: c })).code, 401);
});
test('sample tools are off outside demo mode', async () => {
  const live = { ...env, DEMO_MODE: 'off' };
  assert.equal((await call('POST', 'bookings', {}, {}, live)).code, 503);
  assert.equal(
    (await call('POST', 'staff/action', { do: 'clock', hours: 1 }, { Cookie: staff }, live)).code,
    403,
  );
});
test('check-in time follows daylight saving time', () => {
  assert.equal(
    new Date(localTime('2026-07-01', 0, 15, 'America/New_York')).toISOString(),
    '2026-07-01T19:00:00.000Z',
  );
  assert.equal(
    new Date(localTime('2026-12-23', 0, 15, 'America/New_York')).toISOString(),
    '2026-12-23T20:00:00.000Z',
  );
  assert.equal(
    new Date(localTime('2027-03-13', 1, 11, 'America/New_York')).toISOString(),
    '2027-03-14T15:00:00.000Z',
  );
});
