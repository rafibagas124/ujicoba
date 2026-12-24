import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const isWatchMode = process.argv.includes('--watch');
const customMessage = process.argv.find((arg) => !arg.startsWith('-') && arg !== process.argv[0] && arg !== process.argv[1]);

function run(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function commitAndPush(reason = '') {
  try {
    const status = run('git status --porcelain');
    if (!status) {
      if (!isWatchMode) console.log('Tidak ada perubahan baru untuk di-push.');
      return;
    }

    const timestamp = new Date().toLocaleString('id-ID', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const message = customMessage || (reason ? `Auto-update (${reason}) - ${timestamp}` : `Auto-update - ${timestamp}`);

    run('git add -A');
    run(`git commit -m "${message.replace(/"/g, "'")}"`);
    run('git push origin main');
    console.log(`[AUTO-PUSH] Berhasil push ke GitHub: "${message}"`);
  } catch (err) {
    console.error('[AUTO-PUSH] Gagal:', err.stderr || err.message);
  }
}

if (!isWatchMode) {
  commitAndPush();
} else {
  console.log('[AUTO-PUSH] Mode pantau aktif! Setiap perubahan file akan otomatis di-commit & push ke GitHub (jeda 5 detik)...');
  console.log('[AUTO-PUSH] Tekan Ctrl+C untuk berhenti.');

  const ignored = new Set(['.git', 'node_modules', 'dist']);
  let timer = null;
  let lastFile = '';

  const rootDir = process.cwd();
  fs.watch(rootDir, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    const normalized = filename.replace(/\\/g, '/');
    const topFolder = normalized.split('/')[0];
    if (ignored.has(topFolder) || normalized.endsWith('.db') || normalized.endsWith('.db-wal') || normalized.endsWith('.db-shm')) {
      return;
    }

    lastFile = path.basename(normalized);
    clearTimeout(timer);
    timer = setTimeout(() => {
      commitAndPush(lastFile);
    }, 5000);
  });
}
