import { Link } from 'react-router-dom';
import PAGES from '../content/publicPages';
import { SiteFooter, SiteNav } from '../components/SiteChrome';

/** Help, Privacy policy and Terms of use. English only, as in the prototype. */
export default function PublicPage({ page }) {
  const { title, lead, sections } = PAGES[page];
  return (
    <div dir="ltr" lang="en">
      <SiteNav languages={false} />
      <main className="ppage">
        <div className="wrap">
          <nav className="pnav" aria-label="Pages">
            {Object.keys(PAGES).map((k) => (
              <Link key={k} to={`/${k}`} aria-current={k === page ? 'page' : undefined}>
                {PAGES[k].title}
              </Link>
            ))}
          </nav>
          <h1 className="disp">{title}</h1>
          <p className="lead">{lead}</p>
          {page !== 'help' && (
            <p className="small muted">
              <b>Draft.</b> Written to match how this app works, but not yet reviewed by a lawyer or the county
              and state partners. Do not treat it as final until that review is done.
            </p>
          )}
          {sections.map(([h, html]) => (
            <section key={h}>
              <h2>{h}</h2>
              {/* Static text from content/publicPages.js, written by the project, not by users. */}
              <div dangerouslySetInnerHTML={{ __html: html }} />
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
