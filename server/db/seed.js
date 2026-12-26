/*
 * Seeds development demo content: one demo user per role (plus more reporters) and the twelve
 * sample reports from the prototype, with receipts, status history and SMS messages. The real
 * county and payam list is reference data, not demo content: it ships in
 * db/migrations/003_counties_reference_data.sql and is already in place before this runs.
 * Run with: npm run db:seed   (it clears existing demo content first, but leaves counties alone)
 */
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const { getPool, closePool } = require('../src/db/pool');
const { insertUser } = require('../src/services/userService');
const { generateCode } = require('../src/lib/verificationCode');
const { render } = require('../src/lib/smsTemplates');
const { encryptPhone, last3 } = require('../src/lib/phone');
const { DEMO_PASSWORD, COUNTIES, USERS, REPORTS } = require('./seedData');

const SAMPLE_AUDIO_KEY = 'seed/sample-voice.wav';
const STATUS_PATH = {
  Awaiting: [],
  Verified: ['Verified'],
  'Help sent': ['Verified', 'Help sent'],
  Resolved: ['Verified', 'Help sent', 'Resolved'],
  Rejected: ['Rejected'],
};
const TEMPLATE = { Verified: 'T2', Rejected: 'T3', 'Help sent': 'T4', Resolved: 'T5' };

/** Writes a short, quiet two-tone WAV so seeded voice notes can be played in the browser. */
function writeSampleAudio() {
  const file = path.join(config.uploadDir, SAMPLE_AUDIO_KEY);
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const rate = 8000;
  const seconds = 3;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i += 1) {
    const t = i / rate;
    const f = t < 1.5 ? 330 : 392;
    const env = Math.min(1, t * 8, (seconds - t) * 8);
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * f * t) * 6000 * env), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

async function seed({ log = console.log, demoReports = false, force = false } = {}) {
  if (config.isProduction && !force && !process.argv.includes('--force')) {
    throw new Error('Refusing to seed a production database. Pass --force if you really mean it.');
  }
  const pool = getPool();
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    // Counties are not truncated here: they are real reference data owned by the migrations
    // (003_counties_reference_data.sql), not demo content this script should clear and redo.
    await db.query(`TRUNCATE audit_log, system_events, voice_sessions, one_time_codes, sms_messages, receipts,
                    status_changes, reports, flood_events, users RESTART IDENTITY CASCADE`);

    const { rows: countyRows } = await db.query('SELECT id, name FROM counties');
    if (countyRows.length === 0) {
      throw new Error('No counties found. Run `npm run db:migrate` before seeding demo data.');
    }
    const countyId = Object.fromEntries(countyRows.map((c) => [c.name, c.id]));

    const userIds = {};
    const created = new Date(Date.now() - 45 * 24 * 3600e3);
    for (const u of USERS) {
      userIds[u.key] = await insertUser(db, {
        role: u.role,
        countyId: u.county ? countyId[u.county] : null,
        name: u.name,
        phone: u.phone,
        password: u.password ? DEMO_PASSWORD : null,
        homePayam: u.payam || null,
      });
      await db.query('UPDATE users SET created_at = $2 WHERE id = $1', [userIds[u.key], created]);
    }
    const phoneOf = Object.fromEntries(USERS.map((u) => [u.key, u.phone]));
    const officerFor = (county) =>
      ({ 'Twic East': 'akol', 'Bor South': 'bor_officer', Duk: 'duk_officer' })[county] || 'state';

    // Demo reports, receipts, SMS history and the sample "degraded" health event are all
    // fabricated, not real flood reports, so they are off by default: a fresh install starts
    // with real counties and working demo logins, but nothing that looks like it already
    // happened. Pass demoReports: true (the test suite does) to also load the 12 sample reports
    // from the prototype, so there is something to click through.
    if (demoReports) {
      writeSampleAudio();
      const now = Date.now();
      let maxNum = 0;
      for (const r of REPORTS) {
        maxNum = Math.max(maxNum, Number(r.id.slice(3)));
        const c = COUNTIES.find((x) => x.name === r.county);
        const at = new Date(now - r.m * 60e3);
        const point = r.point || c.points[r.payam] || c.centre;
        await db.query(
          `INSERT INTO reports (id, reporter_id, county_id, payam, place_text, lat, lng, severity, channel, description_text,
                                audio_key, audio_seconds, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            r.id,
            userIds[r.who],
            c.id,
            r.payam,
            r.place || null,
            point[0],
            point[1],
            r.sev,
            r.channel,
            r.text,
            r.audio ? SAMPLE_AUDIO_KEY : null,
            r.audio || null,
            r.status,
            at,
          ]
        );
        const code = generateCode();
        await db.query(
          'INSERT INTO receipts (report_id, verification_code, issued_at) VALUES ($1, $2, $3)',
          [r.id, code, at]
        );
        await db.query(
          `INSERT INTO status_changes (report_id, to_status, changed_at) VALUES ($1, 'Awaiting', $2)`,
          [r.id, at]
        );

        const phone = phoneOf[r.who];
        const sms = async (template, when, values) => {
          await db.query(
            `INSERT INTO sms_messages (report_id, user_id, direction, template, phone_encrypted, phone_last3, body,
                                       gateway_message_id, gateway_status, attempts, queued_at, first_attempt_at, sent_at, delivered_at)
             VALUES ($1,$2,'out',$3,$4,$5,$6,$7,'delivered',1,$8,$8,$8,$8)`,
            [
              r.id,
              userIds[r.who],
              template,
              encryptPhone(phone),
              last3(phone),
              render(template, values),
              `SEED-${r.id}-${template}`,
              when,
            ]
          );
        };
        await sms('T1', new Date(at.getTime() + 4000), { reportId: r.id, county: r.county, code });

        const gap = Math.max(1, (r.m - (r.vt || 20)) / 3);
        const steps = STATUS_PATH[r.status].map((s, i) => ({
          s,
          when: new Date(at.getTime() + ((r.vt || 20) + i * gap) * 60e3),
        }));
        let prev = 'Awaiting';
        const actor = officerFor(r.county);
        for (const { s, when } of steps) {
          await db.query(
            `INSERT INTO status_changes (report_id, actor_id, from_status, to_status, reason, note, changed_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [r.id, userIds[actor], prev, s, s === 'Rejected' ? r.reason : null, null, when]
          );
          await sms(TEMPLATE[s], when, { reportId: r.id, code, helpline: config.sms.helpline });
          prev = s;
        }
      }
      await db.query(`SELECT setval('report_number_seq', $1)`, [maxNum]);

      // Three messages that failed on the first attempt, so System health starts as Degraded,
      // as in the prototype. The worker retries them on schedule.
      for (let i = 0; i < 3; i += 1) {
        const phone = `+21192100000${i}`;
        await db.query(
          `INSERT INTO sms_messages (direction, template, phone_encrypted, phone_last3, body, gateway_status, attempts,
                                     first_attempt_at, next_attempt_at, last_error, queued_at)
           VALUES ('out', 'T9', $1, $2, $3, 'failed', 1, now() - interval '3 minutes', now() + interval '10 minutes',
                   'Timed out (sample)', now() - interval '3 minutes')`,
          [
            encryptPhone(phone),
            last3(phone),
            render('T9', {
              county: 'Twic East',
              text: 'Water levels near Kongor are rising. Move to higher ground.',
            }),
          ]
        );
      }
      await db.query(
        `INSERT INTO system_events (service, level, message, created_at) VALUES
          ('SMS gateway', 'warn', '3 messages timed out, retrying', now() - interval '3 minutes'),
          ('Database', 'info', 'Seed data loaded', now() - interval '1 minute')`
      );
    }
    await db.query('COMMIT');
    log(
      demoReports
        ? `Seeded ${USERS.length} demo users and ${REPORTS.length} demo reports (${countyRows.length} counties were already in place).`
        : `Seeded ${USERS.length} demo users, no demo reports (${countyRows.length} counties were already in place). Pass --demo-reports to also load sample reports.`
    );
    log(`Demo password for every staff and web account: ${DEMO_PASSWORD}`);
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}

module.exports = { seed, writeSampleAudio };

if (require.main === module) {
  seed({ demoReports: process.argv.includes('--demo-reports') })
    .then(() => closePool())
    .catch(async (err) => {
      console.error(err.message);
      await closePool();
      process.exit(1);
    });
}
