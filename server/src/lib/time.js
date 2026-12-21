const config = require('../config');

/** "13 Dec 2026" in the app time zone. */
function shortDate(d) {
  return new Date(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: config.timezone,
  });
}

/** "13 Dec 2026, 14:05" in the app time zone. */
function dateTime(d) {
  const date = new Date(d);
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: config.timezone,
  });
  return `${shortDate(date)}, ${time}`;
}

function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

module.exports = { shortDate, dateTime, median };
