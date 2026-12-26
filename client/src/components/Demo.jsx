import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { DEMO_MODE } from '../lib/demo';

/** Stays at the top of every page of a demo site, so nobody reports a real flood there and waits for help. */
export function DemoBanner() {
  const { t } = useI18n();
  const ref = useRef(null);

  // The site's own sticky bars sit below the banner, whatever height its text wraps to.
  useEffect(() => {
    if (!DEMO_MODE || !ref.current) return undefined;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--demo-h', `${ref.current ? ref.current.offsetHeight : 0}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  if (!DEMO_MODE) return null;
  return (
    <div className="demobar" role="note" ref={ref}>
      <b>{t('demo.title')}</b> {t('demo.text')}
    </div>
  );
}

/** Shown where a visitor is about to type or record something. */
export function DemoNote() {
  const { t } = useI18n();
  if (!DEMO_MODE) return null;
  return (
    <p className="note" style={{ margin: '0 0 16px' }}>
      {t('demo.note')}
    </p>
  );
}
