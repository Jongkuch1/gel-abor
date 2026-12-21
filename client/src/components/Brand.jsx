import { Link } from 'react-router-dom';

/** The Gel Abor logo: navy circle with the person-and-phone figure and the name (drawn in CSS, class "wm"). */
export function Logo({ size, to = '/' }) {
  return (
    <Link className="logo" to={to} dir="ltr" aria-label="Gel Abor home">
      <span className="wm" style={size ? { fontSize: size } : undefined}>
        Gel Abor
      </span>
    </Link>
  );
}

/** Two-layer water wave used under the hero and the sign-in pages. */
export function Wave({ className, a = '#E0F2FE', b = '#fff' }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none">
      <path d="M0 70 C240 30 480 110 720 70 S1200 30 1440 70 V120 H0z" fill={a} />
      <path d="M0 92 C260 60 520 120 780 90 S1220 62 1440 92 V120 H0z" fill={b} />
    </svg>
  );
}

export function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2.1 5-4.4 6.6v5.5h7.1c4.2-3.8 6.5-9.5 6.5-16.1z" />
      <path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.5v5.7C8.1 41.1 15.5 46 24 46z" />
      <path fill="#FBBC05" d="M11.8 28.2c-.4-1.3-.7-2.7-.7-4.2s.3-2.9.7-4.2v-5.7H4.5C3 17.1 2 20.4 2 24s1 6.9 2.5 9.9z" />
      <path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.5 2 8.1 6.9 4.5 14.1l7.3 5.7c1.7-5.2 6.5-9 12.2-9z" />
    </svg>
  );
}
