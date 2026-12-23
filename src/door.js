// Decides whether a door may open.
import { codes } from './codes.js';
import { sweep } from './rooms.js';
import { MAX_TRIES, need, note, one, run, same, text } from './util.js';

const LOCKED = 'Keypad locked after 5 wrong tries. Ask staff for help.';

export async function openDoor(env, request) {
  const now = await sweep(env);
  const roomNumber = text(request.room, 10);
  const method = request.qr ? 'QR code' : 'PIN';
  need(await one(env, 'SELECT n FROM rooms WHERE n = ?', roomNumber), 404, 'Unknown room.');

  // Count the try before checking the code. Many guesses sent at the same moment
  // then share one counter, so they can't slip past the limit.
  const counted = await one(
    env,
    'UPDATE rooms SET tries = tries + 1 WHERE n = ? AND tries < ? RETURNING tries',
    roomNumber,
    MAX_TRIES,
  );
  if (!counted) return { open: false, message: LOCKED };

  const booking = await one(env, "SELECT * FROM bookings WHERE room = ? AND st = 'key'", roomNumber);
  if (!booking || !(await codeMatches(env, booking, request))) {
    await note(
      env,
      now,
      'Door',
      `Wrong ${method} at room ${roomNumber}, try ${counted.tries} of ${MAX_TRIES}.`,
    );
    const message = `That ${method} doesn't open room ${roomNumber}.`;
    return { open: false, message: counted.tries >= MAX_TRIES ? LOCKED : message };
  }
  await run(env, 'UPDATE rooms SET tries = 0 WHERE n = ?', roomNumber);

  if (now < booking.starts) {
    await note(env, now, 'Door', `${booking.name} was early at room ${roomNumber}.`);
    const message = "You're early. This code hasn't started yet.";
    return { open: false, starts: booking.starts, tz: env.TIMEZONE, message };
  }

  await note(env, now, 'Door', `${booking.name} opened room ${roomNumber} with ${method}.`);
  await checkGuestCount(env, now, booking, request.people);
  return { open: true, message: `Welcome, ${booking.name}. The door is open.` };
}

async function codeMatches(env, booking, request) {
  const { pin, qr } = await codes(env, booking);
  return request.qr ? same(request.qr, qr) : same(request.pin, pin);
}

// Counts can be wrong, so extra people alert staff but never lock a guest out.
async function checkGuestCount(env, now, booking, people) {
  const booked = booking.adults + booking.kids;
  if (!Number.isInteger(people) || people <= booked || people >= 100) return;
  await run(env, 'UPDATE bookings SET over = ? WHERE id = ?', people, booking.id);
  await note(
    env,
    now,
    'Door',
    `Guest count alert at room ${booking.room}: ${people} counted, ${booked} booked.`,
  );
}
