/* Severity levels across channels (proposal Table 3.27) and inbound text parsing helpers. */

const SEVERITIES = ['Low', 'Moderate', 'High', 'Severe'];

const SEVERITY_DESCRIPTIONS = {
  Low: 'Water on roads or fields',
  Moderate: 'Paths cut, crops at risk',
  High: 'Water near homes',
  Severe: 'Homes flooded, people at risk',
};

/** "3", "high", "HIGH", "sev" -> "High" / "Severe"; returns null when not a severity. */
function parseSeverity(token) {
  if (token == null) return null;
  const t = String(token).trim().toLowerCase();
  if (/^[1-4]$/.test(t)) return SEVERITIES[Number(t) - 1];
  const byWord = SEVERITIES.find((s) => s.toLowerCase() === t);
  if (byWord) return byWord;
  if (t.length >= 3) {
    const byPrefix = SEVERITIES.find((s) => s.toLowerCase().startsWith(t));
    if (byPrefix) return byPrefix;
  }
  return null;
}

/** Matches a payam by full name or its first three letters, ignoring case. */
function matchPayam(token, payams) {
  if (!token) return null;
  const t = String(token).trim().toLowerCase();
  if (t.length < 3) return null;
  return (
    payams.find((p) => p.toLowerCase() === t) ||
    payams.find((p) => p.toLowerCase().startsWith(t)) ||
    null
  );
}

module.exports = { SEVERITIES, SEVERITY_DESCRIPTIONS, parseSeverity, matchPayam };
