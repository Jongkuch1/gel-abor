export const SEVERITIES = ['Low', 'Moderate', 'High', 'Severe'];
export const STATUSES = ['Awaiting', 'Verified', 'Help sent', 'Resolved', 'Rejected'];

// [background, text, map colour]
export const SEV = {
  Severe: ['#FEE2E2', '#991B1B', '#991B1B'],
  High: ['#FFEDD5', '#9A3412', '#EA580C'],
  Moderate: ['#FEF3C7', '#92400E', '#F59E0B'],
  Low: ['#E0F2FE', '#075985', '#0284C7'],
  not_given: ['#F3F4F6', '#4B5563', '#6B7280'],
};
// [background, text, icon]
export const ST = {
  Awaiting: ['#FEF3C7', '#92400E', 'clock'],
  Verified: ['#DCFCE7', '#166534', 'check'],
  'Help sent': ['#DBEAFE', '#1E40AF', 'users'],
  Resolved: ['#DCFCE7', '#166534', 'check'],
  Rejected: ['#F3F4F6', '#4B5563', 'alert'],
};

export const statusKey = (s) => ({ Awaiting: 'awaiting', Verified: 'verified', 'Help sent': 'helpSent', Resolved: 'resolved', Rejected: 'rejected' })[s] || 'awaiting';

export const stepOf = (s) => ({ Awaiting: 0, Verified: 1, 'Help sent': 2, Resolved: 3, Rejected: 0 })[s] ?? 0;

const locale = (lang) => (lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB');

/** "6 min ago", "3 h ago", "2 days ago". */
export function ago(date, t, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(date).getTime()) / 60000));
  if (m < 1) return t('time.justNow');
  if (m < 60) return t('time.minAgo', { n: m });
  if (m < 1440) return t('time.hAgo', { n: Math.round(m / 60) });
  return t('time.daysAgo', { n: Math.round(m / 1440) });
}

/** Duration without "ago": "41 min", "3 h". */
export function duration(date, t, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(date).getTime()) / 60000));
  if (m < 60) return t('time.min', { n: m });
  if (m < 1440) return t('time.h', { n: Math.round(m / 60) });
  return t('time.days', { n: Math.round(m / 1440) });
}

/** "13 Dec 2026, 14:05". */
export function fdt(date, lang = 'en') {
  const d = new Date(date);
  const day = d.toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day}, ${time}`;
}

export function longDate(date, lang = 'en') {
  return new Date(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** "Voice note, 0:42", "Text", "SMS", "USSD", "Voice call, 0:31". */
export function modeLabel(r, t) {
  if (r.channel === 'voice') return r.audioSeconds ? t('mode.voiceCallLen', { d: clock(r.audioSeconds) }) : t('mode.voiceCall');
  if (r.channel === 'sms') return t('mode.sms');
  if (r.channel === 'ussd') return t('mode.ussd');
  if (r.hasAudio) return r.audioSeconds ? t('mode.voiceNoteLen', { d: clock(r.audioSeconds) }) : t('mode.voiceNote');
  return t('mode.text');
}

export const isVoice = (r) => r.channel === 'voice' || r.hasAudio;

export function placeLabel(r, t) {
  if (r.placeText) return r.placeText;
  if (!r.payam || r.payam === 'not given') return t('common.placeNotGiven');
  return r.payam;
}

export function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.floor((v.length - 1) / 2)];
}

/** Normalises a typed code and explains forbidden characters (UC5, 2a). */
export function checkCodeInput(input) {
  const code = String(input || '').toUpperCase().replace(/[\s-]/g, '');
  if (/[01ILO]/.test(code)) return { code, error: 'forbidden' };
  if (code.length !== 8 || !/^[A-Z2-9]{8}$/.test(code)) return { code, error: 'length' };
  return { code, error: null };
}
