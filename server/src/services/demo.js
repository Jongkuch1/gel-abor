/*
 * Public demonstration (DEMO_MODE=true). The site shows sample data, sends nothing to real phones,
 * and is put back to its starting state once a day, so whatever visitors typed does not stay.
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { query } = require('../db/pool');
const { hashPhone } = require('../lib/phone');
const { systemEvent } = require('./audit');

const RESET_HOURS = 24;
const CHECK_EVERY_MS = 15 * 60e3;
const SERVICE = 'Demo';
const RESET_MESSAGE = 'Sample data loaded';

let sharedHashes;

/** True on a demo site for the accounts listed on the sign-in page, which all visitors share. */
function isSharedDemoUser(user) {
  if (!config.demoMode || !user) return false;
  if (!sharedHashes) {
    const { DEMO_ACCOUNTS } = require('../../db/seedData');
    sharedHashes = new Set(DEMO_ACCOUNTS.map((a) => hashPhone(a.phone)));
  }
  return sharedHashes.has(user.phone_hash);
}

async function resetIsDue() {
  const { rows } = await query(
    `SELECT 1 FROM system_events
      WHERE service = $1 AND message = $2 AND created_at > now() - make_interval(hours => $3)`,
    [SERVICE, RESET_MESSAGE, RESET_HOURS]
  );
  return rows.length === 0;
}

/** Reloads the sample data when the last load is more than a day old. Returns whether it did. */
async function resetIfDue() {
  if (!config.demoMode) throw new Error('Sample data is only reloaded when DEMO_MODE=true');
  if (!(await resetIsDue())) return false;
  const { seed } = require('../../db/seed');
  await seed({ demoReports: true, force: true, log: () => {} });
  // Voice notes from visitors go too. The sample recording is written again below.
  for (const name of fs.existsSync(config.uploadDir) ? fs.readdirSync(config.uploadDir) : []) {
    if (name !== '.gitkeep' && name !== 'seed')
      fs.rmSync(path.join(config.uploadDir, name), { recursive: true, force: true });
  }
  await systemEvent(SERVICE, RESET_MESSAGE);
  return true;
}

/** Creates the tables, loads the sample data and keeps resetting it while the server runs. */
async function startDemo() {
  const { migrate } = require('../../db/migrate');
  const { writeSampleAudio } = require('../../db/seed');
  await migrate();
  const reset = await resetIfDue();
  writeSampleAudio(); // the disk of a free host is empty after every restart
  console.log(reset ? 'Demo: sample data loaded' : 'Demo: sample data is less than a day old');
  setInterval(() => {
    resetIfDue().catch((err) => console.error('Demo reset failed:', err.message));
  }, CHECK_EVERY_MS).unref();
}

module.exports = { isSharedDemoUser, resetIfDue, startDemo };
