/*
 * Prepares the test database once per run: drops the schema, applies migrations and loads the
 * seed data. Integration tests are skipped when DATABASE_URL_TEST is not set.
 */
module.exports = async () => {
  require('./setupEnv');
  const config = require('../src/config');
  if (!config.databaseUrl) {
    console.log('\nDATABASE_URL_TEST is not set: integration tests will be skipped.\n');
    return;
  }
  const { migrate } = require('../db/migrate');
  const { seed } = require('../db/seed');
  const { closePool } = require('../src/db/pool');
  const quiet = () => {};
  await migrate({ reset: true, log: quiet });
  await seed({ log: quiet, demoReports: true });
  await closePool();
};
