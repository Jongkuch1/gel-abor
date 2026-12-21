/*
 * Situation report text (FR13, US-C7): verified reports by payam and severity, the awaiting
 * count and the median time to verify. Never includes phone numbers or reporter names.
 */
const { dateTime } = require('./time');

const SEV_ORDER = ['Severe', 'High', 'Moderate', 'Low', 'not_given'];
const sevLabel = (s) => (s === 'not_given' ? 'severity not given' : s);
const ACTED = ['Verified', 'Help sent', 'Resolved'];

/**
 * reports: [{ id, payam, place, severity, channel, hasAudio, status, description, createdAt }]
 * meta: { countyName, from, to, generatedAt, medianMinutes }
 */
function buildSitrep(reports, meta) {
  const voice = reports.filter((r) => r.channel === 'voice' || r.hasAudio).length;
  const acted = reports.filter((r) => ACTED.includes(r.status));
  const awaiting = reports.filter((r) => r.status === 'Awaiting');
  const rejected = reports.filter((r) => r.status === 'Rejected');

  const byPayam = {};
  for (const r of acted) {
    const key = r.payam === 'not given' ? 'Payam not given' : r.payam;
    byPayam[key] = byPayam[key] || {};
    byPayam[key][r.severity] = (byPayam[key][r.severity] || 0) + 1;
  }

  const lines = [];
  lines.push('GEL ABOR SITUATION REPORT');
  lines.push(`${meta.countyName}, Jonglei State`);
  lines.push(`Period: ${dateTime(meta.from)} to ${dateTime(meta.to)}`);
  lines.push(`Generated: ${dateTime(meta.generatedAt)}`);
  lines.push('');
  lines.push('SUMMARY');
  lines.push(
    `${reports.length} flood reports received (${voice} by voice, ${reports.length - voice} by text). ` +
      `${reports.filter((r) => r.severity === 'Severe').length} rated severe. ` +
      `${acted.length} verified, ${awaiting.length} still awaiting verification, ${rejected.length} rejected. ` +
      `Median time to verify: ${meta.medianMinutes == null ? 'not enough data' : `${meta.medianMinutes} minutes`}.`
  );
  lines.push('');
  lines.push('VERIFIED REPORTS BY PAYAM AND SEVERITY');
  const payams = Object.keys(byPayam).sort();
  if (!payams.length) lines.push('- None yet.');
  for (const p of payams) {
    const parts = SEV_ORDER.filter((s) => byPayam[p][s]).map(
      (s) => `${byPayam[p][s]} ${sevLabel(s)}`
    );
    lines.push(`- ${p}: ${parts.join(', ')}`);
  }
  lines.push('');
  lines.push('VERIFIED REPORTS');
  if (!acted.length) lines.push('- None yet.');
  for (const r of acted) {
    lines.push(
      `- ${r.id}, ${r.place} (${sevLabel(r.severity)}): ${r.description ? `${r.description} ` : ''}Status: ${r.status}.`
    );
  }
  lines.push('');
  lines.push('AWAITING VERIFICATION');
  if (!awaiting.length) lines.push('- None.');
  for (const r of awaiting)
    lines.push(
      `- ${r.id}, ${r.place} (${sevLabel(r.severity)}), received ${dateTime(r.createdAt)}.`
    );
  lines.push('');
  lines.push(
    'Prepared from Gel Abor reports. Locations are given at payam level. Reports are checked by the county; a report is not a promise of aid.'
  );
  return lines.join('\n');
}

module.exports = { buildSitrep };
