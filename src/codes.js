// Door PINs and QR codes.
import { enc, hex } from './util.js';

// Codes are calculated from the secret APP_KEY, so they are never stored in the database.
// "New code" raises keyv, which changes both the PIN and the QR text.
export async function codes(env, b) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(env.APP_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const make = (kind) => crypto.subtle.sign('HMAC', key, enc.encode(`${kind}:${b.id}:${b.room}:${b.keyv}`));
  const n = new DataView(await make('pin')).getUint32(0);
  return { pin: String(n % 1e6).padStart(6, '0'), qr: hex(await make('qr')).slice(0, 40) };
}
