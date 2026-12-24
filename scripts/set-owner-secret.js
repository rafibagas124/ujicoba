import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const [nipArg, ...nameParts] = process.argv.slice(2);
const nameArg = nameParts.join(' ').trim();

if (!nipArg || !nameArg) {
  console.log('Cara pakai:');
  console.log('  npm run set-owner -- <NIP_OWNER> "<NAMA_OWNER>"');
  console.log('Contoh:');
  console.log('  npm run set-owner -- 199801012023011009 "Rafi Bagas"');
  process.exit(1);
}

const cleanNip = nipArg.trim();
const cleanNameLower = nameArg.toLowerCase();
const newSalt = 'ra_own_' + crypto.randomBytes(10).toString('hex');
const newDigest = crypto.scryptSync(`${cleanNip}::${cleanNameLower}`, newSalt, 32).toString('base64');

const authFile = path.join(__dirname, '..', 'server', 'owner-auth.js');
let content = fs.readFileSync(authFile, 'utf8');
content = content
  .replace(/const OWNER_AUTH_SALT = '[^']*';/, `const OWNER_AUTH_SALT = '${newSalt}';`)
  .replace(/const OWNER_AUTH_DIGEST_B64 = '[^']*';/, `const OWNER_AUTH_DIGEST_B64 = '${newDigest}';`);
fs.writeFileSync(authFile, content, 'utf8');

console.log('Berhasil memperbarui hash aman (scrypt + Base64) untuk Owner di server/owner-auth.js!');
console.log('NIP & Nama asli TIDAK ditulis ke kode — hanya kode acak hash yang tersimpan.');
console.log('Jalankan "npm run push" agar perubahan langsung aktif di GitHub & Vercel.');
