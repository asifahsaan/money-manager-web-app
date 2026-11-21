// Runs Money Manager with invented demo data entirely on this PC.
//
//   cd demo-local
//   npm install      (once)
//   npm start
//
// It starts its OWN small database (in demo-local/data), the backend and the website, and fills the
// database with the demo data the first time. Your real database is never used or touched: the
// backend here gets the demo database's address directly, whatever backend/.env says.
//
// Press Ctrl+C to stop everything. Run `npm start` again to carry on with the same data.

import EmbeddedPostgres from 'embedded-postgres';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const BACKEND = join(ROOT, 'backend');
const FRONTEND = join(ROOT, 'frontend');
const DATA = join(HERE, 'data');
const DB_DIR = join(DATA, 'postgres');
const SEEDED_MARK = join(DATA, 'seeded.txt');
const SECRET_FILE = join(DATA, 'jwt-secret.txt');

const PG_PORT = 54330;
const API_PORT = 3001; // the website's dev server forwards /api to this port
const WEB_PORT = 5173;
const PASSWORD = process.env.DEMO_PASSWORD || 'Demo@2026';
const DB_URL = `postgresql://demo:demo@localhost:${PG_PORT}/money_manager_demo`;
const API = `http://localhost:${API_PORT}/api`;
const WEB = `http://localhost:${WEB_PORT}`;

const say = (text) => console.log(text);
const fail = (text) => {
  console.error(`\n✖ ${text}\n`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Ports must be free: a running normal backend or website would clash ─────
const portFree = (port) =>
  new Promise((ok) => {
    const probe = createServer().once('error', () => ok(false)).once('listening', () => probe.close(() => ok(true)));
    probe.listen(port, '127.0.0.1');
  });
for (const [port, what] of [[PG_PORT, 'the demo database'], [API_PORT, 'the backend'], [WEB_PORT, 'the website']]) {
  if (!(await portFree(port))) {
    fail(`Port ${port} (needed for ${what}) is already in use. Stop whatever is using it (a normal "npm run dev" of the backend or the website, or an earlier demo) and try again.`);
  }
}

// ── 1. The demo database ────────────────────────────────────────────────────
say('1/5  Starting the demo database…');
mkdirSync(DATA, { recursive: true });
try {
  // The Windows build ships its helper links as a post-install step; do it here so `npm install` need not.
  const hydrate = join(HERE, 'node_modules', '@embedded-postgres', 'windows-x64', 'scripts', 'hydrate-symlinks.js');
  if (existsSync(hydrate)) spawnSync(process.execPath, [hydrate], { stdio: 'ignore' });
} catch {
  /* not on Windows */
}
const pg = new EmbeddedPostgres({
  databaseDir: DB_DIR,
  user: 'demo',
  password: 'demo',
  port: PG_PORT,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
  onError: () => {},
});
const freshDatabase = !existsSync(join(DB_DIR, 'PG_VERSION'));
if (freshDatabase) await pg.initialise();
await pg.start();
if (freshDatabase) await pg.createDatabase('money_manager_demo');

const children = [];
let stopping = false;
async function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  say('\nStopping the demo…');
  for (const child of children) {
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else child.kill('SIGTERM');
    } catch {
      /* already gone */
    }
  }
  try {
    await pg.stop();
  } catch {
    /* already stopped */
  }
  say('Stopped. Your data is kept for next time (npm start).');
  process.exit(code);
}
process.on('SIGINT', () => void stopAll());
process.on('SIGTERM', () => void stopAll());

const run = (command, args, options = {}) => spawnSync(command, args, { shell: true, stdio: 'inherit', ...options });

try {
  // ── 2. Tables ──
  say('2/5  Preparing the tables…');
  const env = { ...process.env, DATABASE_URL: DB_URL };
  if (run('npx', ['prisma', 'generate'], { cwd: BACKEND, env }).status !== 0) throw new Error('prisma generate failed (is a normal backend running? stop it first)');
  if (run('npx', ['nest', 'build'], { cwd: BACKEND, env }).status !== 0) throw new Error('the backend did not build');
  if (run('npx', ['prisma', 'migrate', 'deploy'], { cwd: BACKEND, env }).status !== 0) throw new Error('the tables could not be created');

  // ── 3. Backend ──
  say('3/5  Starting the backend…');
  if (!existsSync(SECRET_FILE)) writeFileSync(SECRET_FILE, randomBytes(32).toString('hex'));
  const backend = spawn('node', ['dist/main'], {
    cwd: BACKEND,
    env: { ...process.env, DATABASE_URL: DB_URL, JWT_SECRET: readFileSync(SECRET_FILE, 'utf8').trim(), PORT: String(API_PORT), NODE_ENV: 'development' },
    stdio: 'ignore',
  });
  children.push(backend);
  backend.on('exit', (code) => {
    if (!stopping) fail(`The backend stopped unexpectedly (code ${code}).`);
  });
  for (let i = 0; ; i++) {
    if (i > 60) throw new Error('the backend did not come up');
    try {
      await fetch(`${API}/auth/me`);
      break;
    } catch {
      await sleep(1000);
    }
  }

  // ── 4. Demo data, the first time only ──
  if (existsSync(SEEDED_MARK)) {
    say('4/5  Demo data is already there.');
  } else {
    say('4/5  Filling it with demo data (about 3 minutes, only the first time)…');
    const seed = run('node', ['scripts/demo/seed-demo.mjs', '--api', API, '--password', `"${PASSWORD}"`], { cwd: BACKEND });
    if (seed.status !== 0) throw new Error('the demo data could not be created. Run `npm run reset` and then `npm start` to try again from scratch.');
    writeFileSync(SEEDED_MARK, new Date().toISOString());
  }

  // ── 5. Website ──
  say('5/5  Starting the website…');
  const web = spawn('npx', ['vite', '--port', String(WEB_PORT), '--strictPort'], { cwd: FRONTEND, shell: true, stdio: 'ignore' });
  children.push(web);
  for (let i = 0; ; i++) {
    if (i > 60) throw new Error('the website did not come up');
    try {
      if ((await fetch(WEB)).ok) break;
    } catch {
      /* not yet */
    }
    await sleep(1000);
  }

  say('\n✔ Ready.\n');
  say(`  Open        ${WEB}`);
  say('  Log in as   adeel.rauf@example.com');
  say(`  Password    ${PASSWORD}`);
  say('  Also in the groups (same password): danish.rauf@example.com, bilal.rauf@example.com');
  say('\n  Press Ctrl+C here when you are done.\n');
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', WEB], { stdio: 'ignore', detached: true }).unref();
} catch (err) {
  console.error(`\n✖ ${err.message}\n`);
  await stopAll(1);
}
