import { useEffect, useState } from 'react';

import { LegacyButton } from '@/components/ui/legacy-button';
import { Field, Panel } from '@/components/ui/primitives';
import { api, explain } from '@/lib/api';

import { HomePageEditor } from './home-page-editor';

type Guidelines = { draftBody: string; publishedBody: string | null; publishedAt: string | null };
type Announcement = { id: number; title: string; body: string; pendingTitle: string | null; pendingBody: string | null; status: 'draft' | 'published' | 'archived'; publishedAt: string | null };

export function ManagedContentAdmin() {
  const [guidelines, setGuidelines] = useState<Guidelines | null>(null);
  const [draft, setDraft] = useState('');
  const [guidelinesLoading, setGuidelinesLoading] = useState(true);
  const [guidelinesBusy, setGuidelinesBusy] = useState(false);
  const [guidelinesError, setGuidelinesError] = useState('');
  const [guidelinesNotice, setGuidelinesNotice] = useState('');

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementsReady, setAnnouncementsReady] = useState(false);
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);
  const [announcementsBusy, setAnnouncementsBusy] = useState(false);
  const [announcementsError, setAnnouncementsError] = useState('');
  const [announcementsNotice, setAnnouncementsNotice] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  // Fail and retry each editor independently. One missing table must never
  // hide an otherwise available content editor or the homepage photo editor.
  const loadGuidelines = async () => {
    setGuidelinesLoading(true); setGuidelinesError('');
    try {
      const data = await api<Guidelines>('/admin/content/guidelines');
      setGuidelines(data);
      setDraft(data.draftBody);
    } catch (e) { setGuidelinesError(explain(e)); }
    finally { setGuidelinesLoading(false); }
  };

  // Opened from "Edit guidelines" on the public page: bring the editor into view once loaded.
  useEffect(() => {
    if (guidelinesLoading || window.location.hash !== '#guidelines-editor') return;
    const heading = document.getElementById('guideline-editor-title');
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }, [guidelinesLoading]);
  const loadAnnouncements = async () => {
    setAnnouncementsLoading(true); setAnnouncementsError('');
    try {
      const data = await api<{ items: Announcement[] }>('/admin/content/announcements');
      setAnnouncements(data.items);
      setAnnouncementsReady(true);
    } catch (e) { setAnnouncementsError(explain(e)); }
    finally { setAnnouncementsLoading(false); }
  };
  useEffect(() => {
    void loadGuidelines();
    void loadAnnouncements();
  }, []);

  const act = async (work: () => Promise<void>, message: string,
    setBusy: (busy: boolean) => void, setError: (message: string) => void,
    setNotice: (message: string) => void) => {
    setBusy(true); setError(''); setNotice('');
    try { await work(); setNotice(message); }
    catch (e) { setError(explain(e)); }
    finally { setBusy(false); }
  };
  const saveGuidelines = () => act(async () => {
    const data = await api<Guidelines>('/admin/content/guidelines', { method: 'PUT', body: { body: draft } });
    setGuidelines(data);
    setDraft(data.draftBody);
  }, 'Guideline draft saved. Students still see the published version.',
  setGuidelinesBusy, setGuidelinesError, setGuidelinesNotice);
  const publishGuidelines = () => act(async () => {
    const data = await api<Guidelines>('/admin/content/guidelines/publish', { method: 'POST', body: { expectedBody: guidelines?.draftBody } });
    setGuidelines(data); setDraft(data.draftBody);
  }, 'Guidelines published for students.',
  setGuidelinesBusy, setGuidelinesError, setGuidelinesNotice);

  const select = (item: Announcement | null) => {
    setSelectedId(item?.id ?? null);
    setTitle(item?.pendingTitle ?? item?.title ?? '');
    setBody(item?.pendingBody ?? item?.body ?? '');
    setAnnouncementsNotice('');
    setAnnouncementsError('');
  };
  const saveAnnouncement = () => act(async () => {
    const endpoint = selectedId ? `/admin/content/announcements/${selectedId}` : '/admin/content/announcements';
    const item = await api<Announcement>(endpoint, { method: selectedId ? 'PATCH' : 'POST', body: { title, body } });
    setAnnouncements(prev => [item, ...prev.filter(a => a.id !== item.id)]);
    setSelectedId(item.id);
  }, 'Announcement draft saved. Publish it when approved.',
  setAnnouncementsBusy, setAnnouncementsError, setAnnouncementsNotice);
  const changeAnnouncement = (action: 'publish' | 'archive') => act(async () => {
    const item = await api<Announcement>(`/admin/content/announcements/${selectedId}/${action}`, {
      method: 'POST', ...(action === 'publish' ? { body: { expectedTitle: title, expectedBody: body } } : {}),
    });
    setAnnouncements(prev => prev.map(a => a.id === item.id ? item : a));
    select(item);
  }, action === 'publish' ? 'Announcement published for students.' : 'Announcement archived. It is no longer visible to students.',
  setAnnouncementsBusy, setAnnouncementsError, setAnnouncementsNotice);

  const selected = announcements.find(a => a.id === selectedId);
  return <div className="admin-content-editor">
    <h2>Student-facing content</h2>
    <p className="muted">Confirm institutional approval before publishing policy text.</p>
    <HomePageEditor />

    <Panel as="section" className="stack guidelines-editor" id="guidelines-editor" aria-labelledby="guideline-editor-title">
      <div>
        <h3 id="guideline-editor-title" tabIndex={-1}>Marketplace guidelines</h3>
        {guidelines && <p className="muted">{guidelines.publishedAt
          ? `Published ${new Date(guidelines.publishedAt).toLocaleDateString('en-PH')}`
          : 'No managed version published yet. Students see the existing guidelines.'}</p>}
      </div>
      {guidelinesLoading && <p role="status">Loading guidelines…</p>}
      {guidelinesError && <p className="err" role="alert">{guidelinesError}{' '}
        <LegacyButton className="ghost" type="button" disabled={guidelinesLoading} onClick={() => void loadGuidelines()}>Retry guidelines</LegacyButton>
      </p>}
      {guidelines && <Field>Draft text
        <textarea value={draft} onChange={e => setDraft(e.target.value)} maxLength={10000} rows={15}
          aria-describedby="guideline-format-hint guideline-length"
          disabled={guidelinesBusy || guidelinesLoading || Boolean(guidelinesError)} />
      </Field>}
      {guidelines && <p className="muted guideline-length" id="guideline-length">{draft.length.toLocaleString('en-PH')} / 10,000 characters</p>}
      {guidelines && <div className="guideline-format-hint muted" id="guideline-format-hint">
        <p>How students see each line:</p>
        <ul>
          <li><code># Selling</code> starts a new topic with its own page in the Topics menu.</li>
          <li><code>1. Click Sell.</code> on consecutive lines become numbered steps.</li>
          <li><code>Problem: How to fix it.</code> becomes a card with the text before the colon in bold. Any line with a colon near the start does this.</li>
          <li>Any other line is a normal paragraph. Plain text only; &lt; and &gt; are not allowed.</li>
        </ul>
        <p>Students see changes only after you save the draft and publish it.</p>
      </div>}
      {guidelines && draft !== guidelines.draftBody && <p className="muted">You have unsaved changes.</p>}
      {guidelines && <div className="row">
        <LegacyButton type="button" className="ghost"
          disabled={guidelinesBusy || guidelinesLoading || Boolean(guidelinesError) || !draft.trim() || draft === guidelines.draftBody}
          onClick={saveGuidelines}>Save draft</LegacyButton>
        <LegacyButton type="button" className=""
          disabled={guidelinesBusy || guidelinesLoading || Boolean(guidelinesError) || !guidelines.draftBody || draft !== guidelines.draftBody || draft === guidelines.publishedBody}
          onClick={publishGuidelines}>Publish saved draft</LegacyButton>
      </div>}
      {guidelinesNotice && <p role="status" className="muted">{guidelinesNotice}</p>}
    </Panel>

    <section aria-labelledby="announcement-editor-title">
      <h3 id="announcement-editor-title">Announcements</h3>
      <p className="muted">Drafts stay private. Archived announcements disappear from student view.</p>
      {announcementsLoading && <p role="status">Loading announcements…</p>}
      {announcementsError && <p className="err" role="alert">{announcementsError}{' '}
        <LegacyButton className="ghost" type="button" disabled={announcementsLoading}
          onClick={() => void loadAnnouncements()}>Retry announcements</LegacyButton>
      </p>}
      {announcementsNotice && <p role="status" className="muted">{announcementsNotice}</p>}
      {announcementsReady && <div className="admin-content-grid">
        <div className="admin-content-list">
          <LegacyButton type="button" className="ghost"
            disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError)}
            onClick={() => select(null)}>New announcement</LegacyButton>
          {announcements.map(a => <button type="button" key={a.id} className="admin-content-item"
            aria-pressed={selectedId === a.id} disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError)}
            onClick={() => select(a)}>
            <strong>{a.pendingTitle ?? a.title}</strong>
            <span>{a.status}{a.pendingBody != null ? ' · unpublished edits' : ''}</span>
          </button>)}
        </div>
        <Panel className="stack">
          <Field>Title<input value={title} onChange={e => setTitle(e.target.value)} maxLength={120}
            disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError) || selected?.status === 'archived'} /></Field>
          <Field>Message<textarea value={body} onChange={e => setBody(e.target.value)} maxLength={2000} rows={7}
            disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError) || selected?.status === 'archived'} /></Field>
          <div className="row">
            <LegacyButton className="ghost" type="button"
              disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError) || selected?.status === 'archived' || !title.trim() || !body.trim()}
              onClick={saveAnnouncement}>Save draft</LegacyButton>
            {selected && selected.status !== 'archived' && <>
              <LegacyButton className="" type="button"
                disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError) ||
                  title !== (selected.pendingTitle ?? selected.title) || body !== (selected.pendingBody ?? selected.body) ||
                  (selected.status === 'published' && selected.pendingBody == null)}
                onClick={() => changeAnnouncement('publish')}>Publish saved version</LegacyButton>
              <LegacyButton className="danger" type="button"
                disabled={announcementsBusy || announcementsLoading || Boolean(announcementsError)}
                onClick={() => changeAnnouncement('archive')}>Archive</LegacyButton>
            </>}
          </div>
        </Panel>
      </div>}
    </section>
  </div>;
}
