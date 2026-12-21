import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from '../components/Icon';
import { Wave } from '../components/Brand';
import { SiteFooter, SiteNav } from '../components/SiteChrome';
import { useI18n } from '../i18n';
import { useAuth, HOME_FOR_ROLE } from '../lib/auth';

/** Landing page, ported from the latest prototype: photo hero, how it works, photo band, features, FAQ, footer. */
export default function Home() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { hash } = useLocation();
  const [faq, setFaq] = useState(0);
  const startTo = user ? HOME_FOR_ROLE[user.role] : '/register';
  const list = (k) => {
    const v = t(k);
    return Array.isArray(v) ? v : [];
  };
  const features = list('home.features');

  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) el.scrollIntoView();
  }, [hash]);

  return (
    <div>
      <SiteNav />
      <section className="hero" id="top" style={{ '--hbg': 'url(/img/hero.jpg)' }}>
        <div className="wrap">
          <div>
            <p className="eyebrow">{t('home.eyebrow')}</p>
            <h1 className="disp">
              {t('home.h1a')}
              <br />
              <span>{t('home.h1b')}</span>
            </h1>
            <p className="lead">{t('home.lead')}</p>
            <div className="hbtn">
              <Link className="btn btn-o btn-lg" to={startTo}>
                <Icon name="mic" size={20} />
                {t('home.cta')}
              </Link>
              <a className="btn btn-g btn-lg" href="#how">
                {t('home.cta2')}
              </a>
            </div>
          </div>
        </div>
        <Wave className="hwave" />
      </section>

      <section className="sec" id="how">
        <div className="wrap">
          <div className="sh">
            <h2 className="disp">{t('home.howT')}</h2>
            <p className="sub">{t('home.howS')}</p>
          </div>
          <ol className="flow">
            {list('home.steps').map(([a, b], i) => (
              <li key={a}>
                <span className="num">{i + 1}</span>
                <h3>{a}</h3>
                <p>{b}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="psec">
        <div className="wrap">
          <figure className="pfig">
            <img src="/img/aerial.jpg" alt={t('home.phAlt')} loading="lazy" />
            <figcaption>
              <h2 className="disp">{t('home.phT')}</h2>
              <p>{t('home.phB')}</p>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="sec alt" id="features">
        <div className="wrap">
          <div className="sh">
            <h2 className="disp">{t('home.featT')}</h2>
          </div>
          <div className="fgroups">
            {[
              [t('home.fgA'), features.slice(0, 3)],
              [t('home.fgB'), features.slice(3)],
            ].map(([g, items]) => (
              <div key={g}>
                <h3 className="fgt">{g}</h3>
                <ul className="flist2">
                  {items.map(([a, b]) => (
                    <li key={a}>
                      <h4>{a}</h4>
                      <p>{b}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="faq">
        <div className="wrap">
          <div className="sh">
            <h2 className="disp">{t('home.faqT')}</h2>
            <p className="sub">
              {t('home.faqSub')} <Link to="/help">{t('home.helpPage')}</Link>.
            </p>
          </div>
          <div className="faqg">
            {list('home.faqs').map(([q, a], i) => (
              <div className="qa" key={q}>
                <h3>
                  <button aria-expanded={faq === i} aria-controls={faq === i ? `qa${i}` : undefined} onClick={() => setFaq(faq === i ? -1 : i)}>
                    <span>{q}</span>
                    <span className="pm" aria-hidden="true">
                      {faq === i ? '−' : '+'}
                    </span>
                  </button>
                </h3>
                {faq === i && <p id={`qa${i}`}>{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
