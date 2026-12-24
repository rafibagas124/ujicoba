import crypto from 'node:crypto';

/**
 * Kredensial Owner disimpan dalam bentuk hash satu-arah (scrypt + salt + Base64),
 * sehingga NIP dan Nama Owner TIDAK pernah tersimpan dalam bentuk teks biasa di source code.
 *
 * Untuk mengganti NIP & Nama Owner secara aman, jalankan:
 *   npm run set-owner -- <NIP_BARU> "<Nama Baru>"
 *
 * Atau atur Environment Variable di Vercel:
 *   OWNER_NIP + OWNER_NAME (atau OWNER_NIP_B64 + OWNER_NAME_B64)
 */
const OWNER_AUTH_SALT = 'ra_own_277ff3b537b5e257cbcd';
const OWNER_AUTH_DIGEST_B64 = 'yo9KLCTmMhz6CiuuFJXxmFWS4QfHBq5ItmKUD23LFew=';

function safeEqual(aBuf, bBuf) {
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function decodeBase64Env(val) {
  try {
    return Buffer.from(String(val || '').trim(), 'base64').toString('utf8').trim();
  } catch {
    return '';
  }
}

export function verifyOwnerCredentials(rawNip, rawName) {
  const nip = String(rawNip || '').trim();
  const nameLower = String(rawName || '').trim().toLowerCase();
  if (!nip || !nameLower) return false;

  // Prioritas 1: Environment Variable di Vercel / server (teks atau Base64)
  const envNip = process.env.OWNER_NIP?.trim() || decodeBase64Env(process.env.OWNER_NIP_B64);
  const envName = (process.env.OWNER_NAME?.trim() || decodeBase64Env(process.env.OWNER_NAME_B64)).toLowerCase();
  if (envNip && envName) {
    const a = crypto.createHash('sha256').update(`${nip}::${nameLower}`).digest();
    const b = crypto.createHash('sha256').update(`${envNip}::${envName}`).digest();
    return safeEqual(a, b);
  }

  // Prioritas 2: Hash scrypt + salt + Base64 satu arah (tidak bisa dibalik ke teks asli)
  const derived = crypto.scryptSync(`${nip}::${nameLower}`, OWNER_AUTH_SALT, 32);
  const expected = Buffer.from(OWNER_AUTH_DIGEST_B64, 'base64');
  return safeEqual(derived, expected);
}
