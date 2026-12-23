// Staff passwords and login sessions.
import { SESSION, enc, need, hex, random, sha, same, text, one, run, demo } from './util.js';

export async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 },
      key,
      256,
    ),
  );
}
export async function newStaff(d) {
  const user = text(d.user, 40).toLowerCase(),
    password = typeof d.password === 'string' ? d.password : '';
  need(/^[a-z0-9._-]{3,40}$/.test(user), 400, 'Username needs 3 or more letters or numbers, without spaces.');
  need(password.length >= 12 && password.length <= 200, 400, 'Password needs at least 12 characters.');
  const salt = random();
  return [user, salt, await hashPassword(password, salt)];
}
export async function changePassword(env, me, d) {
  const s = await one(env, 'SELECT salt, hash FROM staff WHERE id = ?', me.id),
    old = typeof d.old === 'string' ? d.old.slice(0, 200) : '';
  need(await same(await hashPassword(old, s.salt), s.hash), 403, 'Your current password is wrong.');
  const [, salt, hash] = await newStaff({ user: me.user, password: d.password });
  // signs out every other device that used the old password
  await env.DB.batch([
    env.DB.prepare('UPDATE staff SET salt = ?, hash = ? WHERE id = ?').bind(salt, hash, me.id),
    env.DB.prepare('DELETE FROM sessions WHERE staff_id = ?').bind(me.id),
  ]);
}
export async function startSession(env, id, secure) {
  const token = random();
  await run(env, 'DELETE FROM sessions WHERE ends <= ?', Date.now());
  await run(env, 'INSERT INTO sessions VALUES (?, ?, ?)', await sha(token), id, Date.now() + SESSION);
  return {
    'Set-Cookie': `staff=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION / 1000}${secure ? '; Secure' : ''}`,
  };
}
export const cookie = (req) => /(?:^|;\s*)staff=([0-9a-f]{64})/.exec(req.headers.get('Cookie') || '')?.[1];
export async function whoIs(env, req) {
  const c = cookie(req);
  const me = c
    ? await one(
        env,
        'SELECT s.id, s.user, s.role FROM sessions x JOIN staff s ON s.id = x.staff_id WHERE x.hash = ? AND x.ends > ?',
        await sha(c),
        Date.now(),
      )
    : null;
  // demo sessions stop working as soon as demo mode is turned off
  return me?.role === 'demo' && !demo(env) ? null : me;
}
