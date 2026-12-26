const { Pool, types } = require('pg');
const config = require('../config');

// Return bigint counts as JS numbers (our counts never exceed 2^53).
types.setTypeParser(20, (v) => parseInt(v, 10));
// date columns as plain YYYY-MM-DD strings.
types.setTypeParser(1082, (v) => v);
// numeric (lat/lng, medians) as floats.
types.setTypeParser(1700, (v) => parseFloat(v));

let pool;

function getPool() {
  if (!pool) {
    if (!config.databaseUrl) throw new Error('No database URL configured');
    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      // Every query stays inside this app's own schema when DB_SCHEMA is set.
      ...(config.dbSchema ? { options: `-c search_path=${config.dbSchema}` } : {}),
    });
  }
  return pool;
}

function query(text, params) {
  return getPool().query(text, params);
}

/** Runs fn(client) inside BEGIN/COMMIT, rolling back on any error. */
async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (pool) {
    const p = pool;
    pool = undefined;
    await p.end();
  }
}

module.exports = { getPool, query, withTransaction, closePool };
