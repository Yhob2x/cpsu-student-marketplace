import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Icon } from '@/components/icons';
import { LegacyButton } from '@/components/ui/legacy-button';
import { api, explain } from '@/lib/api';
import { parseGuidelineSections } from '@/lib/content/guidelines';
import { useMe } from '@/providers/session-provider';

const STEP = /^(\d+)\.\s+(.+)$/;
const LABELLED = /^([^:]{3,90}):\s+(.+)$/;

/** Consecutive "1. …" lines become a numbered list; "Problem: answer" lines get a bold lead. */
function renderParagraphs(paragraphs: string[]) {
  const out: ReactNode[] = [];
  let steps: string[] = [];
  const flush = () => {
    if (steps.length) out.push(<ol className="guidelines-steps" key={`steps-${out.length}`}>{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>);
    steps = [];
  };
  paragraphs.forEach((paragraph, index) => {
    const step = STEP.exec(paragraph);
    if (step) { steps.push(step[2]); return; }
    flush();
    const labelled = LABELLED.exec(paragraph);
    out.push(labelled
      ? <p className="guidelines-labelled" key={index}><strong>{labelled[1]}</strong><span>{labelled[2]}</span></p>
      : <p key={index}>{paragraph}</p>);
  });
  flush();
  return out;
}

export function Guidelines() {
  const [content, setContent] = useState<{ body: string; publishedAt: string | null } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { hash } = useLocation();
  const { me } = useMe();
  // Only university-wide administrators manage guideline content.
  const canEdit = Boolean(me?.roles.some(role => role.role === 'university_admin' && role.campusId === null));
  const panelRef = useRef<HTMLElement>(null);
  const tocRef = useRef<HTMLOListElement>(null);
  const load = () => {
    setLoading(true);
    setError('');
    return api<{ body: string; publishedAt: string | null }>('/guidelines')
      .then(result => setContent(result))
      .catch(e => setError(explain(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => { void load(); }, []);
  const sections = content ? parseGuidelineSections(content.body) : [];
  const found = sections.findIndex(section => `#${section.id}` === hash);
  const activeIndex = found < 0 ? 0 : found;
  const active = sections[activeIndex];
  const previous = sections[activeIndex - 1];
  const next = sections[activeIndex + 1];

  // Keep the selected topic chip visible in the horizontal mobile list.
  useEffect(() => {
    const list = tocRef.current;
    const item = list?.children[activeIndex] as HTMLElement | undefined;
    if (list && item && list.scrollWidth > list.clientWidth) {
      list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2, behavior: 'smooth' });
    }
  }, [activeIndex]);

  // From the bottom buttons, bring the new topic's start back into view.
  const revealPanel = () => requestAnimationFrame(() => {
    const panel = panelRef.current;
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' });
  });

  return <div className="guidelines-page">
    <nav className="guidelines-breadcrumb" aria-label="Breadcrumb">
      <Link to="/">Home</Link><Icon name="chevronRight" size={15} /><span aria-current="page">Guidelines</span>
    </nav>

    <header className="guidelines-hero">
      <span className="guidelines-eyebrow"><Icon name="book" size={16} /> CPSU Market guide</span>
      <h1>Marketplace guidelines</h1>
      <p className="guidelines-intro">The rules for buying and selling on campus, and how to use CPSU Market step by step. Pick a topic to start.</p>
      {content && <p className="guidelines-version"><Icon name="shield" size={16} />
        {content.publishedAt
          ? <>Published <time dateTime={content.publishedAt}>{new Date(content.publishedAt).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}</time></>
          : 'Pre-launch guidance · Final rules are set by CPSU before launch'}
      </p>}
      {canEdit && <Link className="btn ghost guidelines-edit" to="/admin?section=content#guidelines-editor">
        <Icon name="edit" size={16} /> Edit guidelines
      </Link>}
    </header>

    {loading && !content && <div className="guidelines-state" role="status" aria-live="polite">
      <span className="guidelines-loading-icon" aria-hidden="true"><Icon name="book" size={22} /></span>
      <div><strong>Loading guidelines</strong><p>Getting the community guide ready.</p></div>
    </div>}

    {error && <div className="guidelines-state guidelines-state-error" role="alert">
      <span className="guidelines-state-icon" aria-hidden="true"><Icon name="refresh" size={22} /></span>
      <div><strong>Guidelines couldn't be loaded</strong><p>{error}</p>
        <LegacyButton className="ghost" type="button" onClick={() => void load()} disabled={loading}>
          <Icon name="refresh" size={17} /> {loading ? 'Trying again…' : 'Try again'}
        </LegacyButton>
      </div>
    </div>}

    {content && active && <div className="guidelines-layout">
      {sections.length > 1 && <nav className="guidelines-toc" aria-label="Guideline topics">
        <h2>Topics</h2>
        <ol ref={tocRef}>{sections.map((section, index) => <li key={section.id}>
          <Link to={{ hash: section.id }} aria-current={index === activeIndex ? 'true' : undefined}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{section.title}
          </Link>
        </li>)}</ol>
      </nav>}
      <article className="guidelines-article" aria-label="Community guidelines" ref={panelRef}>
        <section className="guidelines-section" id={active.id} key={active.id} aria-labelledby={`${active.id}-title`}>
          {sections.length > 1 && <p className="guidelines-progress">Topic {activeIndex + 1} of {sections.length}</p>}
          <h2 id={`${active.id}-title`}>{active.title}</h2>
          <div className="guidelines-section-body">{renderParagraphs(active.paragraphs)}</div>
        </section>
        {sections.length > 1 && <nav className="guidelines-pager" aria-label="Previous and next topic">
          {previous
            ? <Link className="guidelines-pager-link" to={{ hash: previous.id }} onClick={revealPanel}>
              <small><Icon name="chevronLeft" size={15} /> Previous</small><span>{previous.title}</span>
            </Link>
            : <span />}
          {next && <Link className="guidelines-pager-link guidelines-pager-next" to={{ hash: next.id }} onClick={revealPanel}>
            <small>Next <Icon name="chevronRight" size={15} /></small><span>{next.title}</span>
          </Link>}
        </nav>}
      </article>
    </div>}
  </div>;
}
