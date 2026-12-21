import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { LANGUAGES, useI18n } from '../i18n';

/** Language switch: English and Arabic, with Dinka and Nuer listed as coming soon. */
export default function LanguageMenu({ compact = false }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.code === lang);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="langb" aria-label={t('common.chooseLanguage')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="globe" size={18} />
        <span className="ll">{compact ? lang.toUpperCase() : current.label}</span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="lmenu">
          {LANGUAGES.map((l) =>
            l.enabled ? (
              <button
                key={l.code}
                type="button"
                aria-current={l.code === lang}
                lang={l.code}
                style={l.code === 'ar' ? { fontFamily: 'var(--ar)' } : undefined}
                onClick={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
              >
                {l.label}
              </button>
            ) : (
              <span key={l.code}>
                {l.label} ({t('common.comingSoon')})
              </span>
            )
          )}
        </div>
      )}
    </div>
  );
}
