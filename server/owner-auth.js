import crypto from 'node:crypto';

/**
 * Kredensial Owner disimpan dalam bentuk hash satu-arah (scrypt + salt + Base64),
 * sehingga NIP, Nama, dan Password Owner TIDAK pernah tersimpan dalam teks biasa di kode.
 *
 * Owner dapat masuk menggunakan NIP ATAU Nama + Password.
 *
 * Untuk mengganti kredensial Owner secara aman, jalankan:
 *   npm run set-owner -- <NIP> "<Nama>" "<Password>"
 *
 * Atau atur Environment Variable di Vercel:
 *   OWNER_NIP, OWNER_NAME, OWNER_PASSWORD (atau versi Base64: OWNER_NIP_B64, OWNER_NAME_B64, OWNER_PASSWORD_B64)
 */
const OWNER_AUTH_SALT = 'ra_own_8a100fdd15cc21df41b4';
const OWNER_NIP_HASH_B64 = '7A5zU3KfTbY0e5EORXA9l+A4oj7jQVF0OGETQwED9+s=';
const OWNER_NAME_HASH_B64 = 'CGcXLkGSAaqMO3hiRKRTm1+LQpwEaUJNlNlcPDPYjBg=';
const OWNER_PASS_HASH_B64 = '7u4pRKCDTWdwi2YcgxSDTp1uLAYOoJhIloSyA74Lx0Y=';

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

export function verifyOwnerCredentials(rawIdentifier, rawPassword) {
  const idClean = String(rawIdentifier || '').trim();
  const idLower = idClean.toLowerCase();
  const pass = String(rawPassword || '');
  if (!idClean || !pass) return false;

  // Prioritas 1: Environment Variable di Vercel / server
  const envNip = process.env.OWNER_NIP?.trim() || decodeBase64Env(process.env.OWNER_NIP_B64);
  const envName = (process.env.OWNER_NAME?.trim() || decodeBase64Env(process.env.OWNER_NAME_B64)).toLowerCase();
  const envPass = process.env.OWNER_PASSWORD || decodeBase64Env(process.env.OWNER_PASSWORD_B64);
  if ((envNip || envName) && envPass) {
    const idOk =
      (envNip && safeEqual(crypto.createHash('sha256').update(idClean).digest(), crypto.createHash('sha256').update(envNip).digest())) ||
      (envName && safeEqual(crypto.createHash('sha256').update(idLower).digest(), crypto.createHash('sha256').update(envName).digest()));
    const passOk = safeEqual(
      crypto.createHash('sha256').update(pass).digest(),
      crypto.createHash('sha256').update(envPass).digest()
    );
    return Boolean(idOk && passOk);
  }

  // Prioritas 2: Verifikasi hash scrypt + salt + Base64 satu arah
  const nipMatch = safeEqual(
    crypto.scryptSync(idClean, OWNER_AUTH_SALT, 32),
    Buffer.from(OWNER_NIP_HASH_B64, 'base64')
  );
  const nameMatch = safeEqual(
    crypto.scryptSync(idLower, OWNER_AUTH_SALT, 32),
    Buffer.from(OWNER_NAME_HASH_B64, 'base64')
  );
  const passMatch = safeEqual(
    crypto.scryptSync(pass, OWNER_AUTH_SALT, 32),
    Buffer.from(OWNER_PASS_HASH_B64, 'base64')
  );

  return (nipMatch || nameMatch) && passMatch;
}
