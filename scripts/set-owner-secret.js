import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const [nipArg, nameArg, passArg] = process.argv.slice(2);

if (!nipArg || !nameArg || !passArg) {
  console.log('Cara pakai:');
  console.log('  npm run set-owner -- <NIP> "<NAMA>" "<PASSWORD>"');
  console.log('Contoh:');
  console.log('  npm run set-owner -- 100101 "Owner Utama" "owner123"');
  process.exit(1);
}

const cleanNip = nipArg.trim();
const cleanNameLower = nameArg.trim().toLowerCase();
const newSalt = 'ra_own_' + crypto.randomBytes(10).toString('hex');
const nipHash = crypto.scryptSync(cleanNip, newSalt, 32).toString('base64');
const nameHash = crypto.scryptSync(cleanNameLower, newSalt, 32).toString('base64');
const passHash = crypto.scryptSync(passArg, newSalt, 32).toString('base64');

const authFile = path.join(__dirname, '..', 'server', 'owner-auth.js');
let content = fs.readFileSync(authFile, 'utf8');
content = content
  .replace(/const OWNER_AUTH_SALT = '[^']*';/, `const OWNER_AUTH_SALT = '${newSalt}';`)
  .replace(/const OWNER_NIP_HASH_B64 = '[^']*';/, `const OWNER_NIP_HASH_B64 = '${nipHash}';`)
  .replace(/const OWNER_NAME_HASH_B64 = '[^']*';/, `const OWNER_NAME_HASH_B64 = '${nameHash}';`)
  .replace(/const OWNER_PASS_HASH_B64 = '[^']*';/, `const OWNER_PASS_HASH_B64 = '${passHash}';`);
fs.writeFileSync(authFile, content, 'utf8');

console.log('Berhasil memperbarui hash aman (scrypt + Base64) untuk Owner di server/owner-auth.js!');
console.log('NIP, Nama, & Password asli TIDAK ditulis ke kode — hanya kode acak hash yang tersimpan.');
console.log('Jalankan "npm run push" agar perubahan langsung aktif di GitHub & Vercel.');
