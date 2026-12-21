/*
 * Inbound SMS parser (proposal Appendix I, inbound formats).
 *   FLOOD <payam> <severity> <description>     (REPORT is accepted as a synonym)
 *   STATUS <report number or code>
 * Case does not matter; payam may be the full name or its first three letters; severity
 * may be 1 to 4 or the word.
 */
const { parseSeverity } = require('./severity');
const { normaliseCode, validateCode } = require('./verificationCode');

const REPORT_KEYWORDS = ['FLOOD', 'REPORT'];

/** "GA-1043", "ga1043", "1043" -> "GA-1043"; codes -> normalised code. */
function parseReference(ref) {
  const r = String(ref || '').trim();
  const num = r.match(/^(?:GA)?[\s-]?(\d{3,9})$/i);
  if (num) return { reportId: `GA-${num[1]}` };
  const code = normaliseCode(r);
  if (validateCode(code).ok) return { code };
  return null;
}

function parseInboundText(text) {
  const tokens = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) return { type: 'unknown' };
  const keyword = tokens[0].toUpperCase().replace(/[^A-Z]/g, '');

  if (keyword === 'STATUS') {
    const ref = parseReference(tokens.slice(1).join(''));
    return ref ? { type: 'status', ...ref } : { type: 'unknown' };
  }

  if (REPORT_KEYWORDS.includes(keyword)) {
    const rest = tokens.slice(1);
    if (!rest.length) return { type: 'unknown' };
    // One-word place followed by a severity.
    let sev = parseSeverity(rest[1]);
    if (sev) {
      return {
        type: 'report',
        placeTokens: [rest[0]],
        severity: sev,
        description: rest.slice(2).join(' '),
      };
    }
    // Two-word place ("Old Fangak 3 ...").
    sev = parseSeverity(rest[2]);
    if (sev && rest.length >= 3) {
      return {
        type: 'report',
        placeTokens: [rest[0], rest[1]],
        severity: sev,
        description: rest.slice(3).join(' '),
      };
    }
    // Severity missing: keep the text, severity "not given" for the county to complete.
    return {
      type: 'report',
      placeTokens: [rest[0]],
      severity: null,
      description: rest.slice(1).join(' '),
    };
  }
  return { type: 'unknown' };
}

module.exports = { parseInboundText, parseReference, REPORT_KEYWORDS };
