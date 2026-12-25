// Actions on the staff dashboard.
import { answerQuestion, saveFact, deleteFact } from './assistant.js';
import { sweep, finish } from './rooms.js';
import { OPEN, HOUR, Stop, need, random, sha, text, whole, one, run, demo, timeNow, note } from './util.js';

const MAX_CLOCK = 30 * 24 * HOUR;

export async function staffAction(env, me, d) {
  const t = await timeNow(env),
    b = Number.isInteger(d.id) ? await one(env, 'SELECT * FROM bookings WHERE id = ?', d.id) : null;
  const say = (m) => note(env, t, me.user, m),
    must = (...st) => need(b && st.includes(b.st), 409, 'This booking has changed. Refresh and try again.');
  switch (d.do) {
    case 'clean':
      need(
        await run(env, 'UPDATE rooms SET clean = 1 WHERE n = ? AND clean = 0', text(d.room, 10)),
        409,
        'That room is already clean.',
      );
      await say(`Marked room ${text(d.room, 10)} clean.`);
      break;
    case 'unlock':
      need(await run(env, 'UPDATE rooms SET tries = 0 WHERE n = ?', text(d.room, 10)), 404, 'Unknown room.');
      await say(`Reset the keypad at room ${text(d.room, 10)}.`);
      break;
    case 'approve':
      must('help');
      need(!b.young, 403, 'Guests under the minimum age cannot be approved.');
      await run(env, "UPDATE bookings SET st = 'sign', why = NULL WHERE id = ? AND st = 'help'", b.id);
      await say(`Approved ${b.name}'s ID after a check.`);
      break;
    case 'cancel':
      must('id', 'help', 'sign', 'wait');
      await run(
        env,
        "UPDATE bookings SET st = 'no' WHERE id = ? AND st IN ('id','help','sign','wait')",
        b.id,
      );
      await say(`Cancelled ${b.name}'s booking.`);
      break;
    case 'newkey':
      must('key');
      await run(env, 'UPDATE bookings SET keyv = keyv + 1 WHERE id = ?', b.id);
      await say(`Made a new code for ${b.name}, room ${b.room}.`);
      break;
    case 'checkout':
      must('key');
      await finish(env, b, t, me.user, `Checked ${b.name} out of room ${b.room}.`);
      break;
    case 'seen':
      must('key');
      await run(env, 'UPDATE bookings SET over = 0 WHERE id = ?', b.id);
      await say(`Checked the guest count in room ${b.room}.`);
      break;
    case 'link': {
      need(b && OPEN.includes(`'${b.st}'`), 409, 'This booking has ended.');
      const link = random();
      await run(env, 'UPDATE bookings SET link = ? WHERE id = ?', await sha(link), b.id);
      await say(`Made a new guest link for ${b.name}.`);
      return { link };
    }
    case 'rules': {
      need(me.role === 'owner', 403, 'Only the owner can change rules.');
      const r = {
        age: whole(d.age, 18, 25, 'Minimum age'),
        adults: whole(d.adults, 1, 6, 'Adults'),
        kids: whole(d.kids, 0, 6, 'Kids'),
        keep: whole(d.keep, 1, 730, 'Days to keep guest details'),
      };
      await env.DB.batch(
        Object.entries(r).map(([k, v]) => env.DB.prepare('UPDATE settings SET v = ? WHERE k = ?').bind(v, k)),
      );
      await say(
        `Changed rules: age ${r.age}, adults ${r.adults}, kids ${r.kids}, keep guest details ${r.keep} days.`,
      );
      break;
    }
    case 'answer':
      await answerQuestion(env, me, d, say);
      break;
    case 'fact':
      await saveFact(env, me, d, say);
      break;
    case 'nofact':
      await deleteFact(env, me, d, say);
      break;
    case 'nostaff': {
      need(me.role === 'owner', 403, 'Only the owner can remove staff.');
      const s = Number.isInteger(d.staff)
        ? await one(env, "SELECT id, user FROM staff WHERE id = ? AND role <> 'owner'", d.staff)
        : null;
      need(s, 404, 'That staff account was not found.');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE staff_id = ?').bind(s.id),
        env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(s.id),
      ]);
      await say(`Removed staff account ${s.user}.`);
      break;
    }
    case 'clock':
      need(demo(env), 403, 'The test clock is only for demo mode.');
      if (d.hours === 0) await run(env, "UPDATE settings SET v = 0 WHERE k = 'clock'");
      else {
        const more = whole(d.hours, 1, 24, 'Hours') * HOUR;
        need(
          await run(
            env,
            "UPDATE settings SET v = v + ?1 WHERE k = 'clock' AND v + ?1 <= ?2",
            more,
            MAX_CLOCK,
          ),
          409,
          'The test clock is 30 days ahead. Reset it first.',
        );
      }
      break;
    default:
      throw new Stop(400, 'Unknown action.');
  }
  await sweep(env);
  return { ok: true };
}
