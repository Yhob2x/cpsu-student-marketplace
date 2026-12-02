import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Clock3, History, MessageCircle, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { showActionFeedback } from '@/components/action-feedback';
import { MeetupLocationCard, type MeetupHandoff } from '@/components/meetup/meetup-location-card';
import { TransactionStoreReview } from '@/components/stores/store-review-widgets';
import { StatusPill } from '@/components/transactions/status-pill';
import { LegacyButton } from '@/components/ui/legacy-button';
import { Field, Panel } from '@/components/ui/primitives';
import { useForegroundRefresh } from '@/hooks/use-foreground-refresh';
import { api, explain, peso } from '@/lib/api';
import { preferredCampusName } from '@/lib/meetup/meetup-campus';
import { statusLabels, transactionPhase, type TransactionStatus } from '@/lib/transactions/transaction-flow';
import { stamp } from '@/lib/transactions/transaction-format';
import { useMe } from '@/providers/session-provider';
import type { TransactionRow } from '@/types/transaction';

type Event = { id: number; actorUserId: number; event: string; fromStatus: TransactionStatus | null;
  toStatus: TransactionStatus; reason: string | null; createdAt: string };

type Detail = TransactionRow & { history: Event[]; handoff: MeetupHandoff | null };

const eventName: Record<string, string> = {
  requested: 'Request sent', accepted: 'Request accepted', rejected: 'Request declined',
  negotiating: 'Meetup planning started', meetup_confirmed: 'Meetup confirmed',
  meetup_location_shared: 'Meetup location shared',
  meetup_location_revised: 'Meetup changed and needs confirmation again',
  completion_confirmed: 'Exchange confirmed', cancelled: 'Transaction cancelled',
};

const steps = ['Request sent', 'Accepted', 'Meetup agreed', 'Completed'];

export function TransactionDetail() {
  const { id } = useParams();
  const { me, syncUnread } = useMe();
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reason, setReason] = useState('');
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState('');
  const requestVersion = useRef(0);
  const closeToggle = useRef<HTMLButtonElement>(null);
  const reasonField = useRef<HTMLTextAreaElement>(null);

  const reload = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const next = await api<Detail>('/transactions/' + id);
      if (version === requestVersion.current) {
        setData(next);
        setError('');
      }
    } catch (e) {
      if (version === requestVersion.current) setError(explain(e));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [id]);
  useEffect(() => {
    setData(null); setLoading(true); setError(''); setActionError(''); setClosing(false); setRefreshNotice('');
    void reload();
    return () => { requestVersion.current += 1; };
  }, [reload]);
  useForegroundRefresh(() => reload(), 5_000,
    Boolean(me && data && !refreshingStatus && data.status !== 'completed' && data.status !== 'cancelled'));
  useEffect(() => { if (closing) reasonField.current?.focus(); }, [closing]);

  const refreshStatus = async () => {
    if (refreshingStatus || busy) return;
    setRefreshingStatus(true);
    setRefreshNotice('');
    // A manual check reports success only after the server actually returns fresh data.
    const version = ++requestVersion.current;
    try {
      const next = await api<Detail>('/transactions/' + id);
      if (version !== requestVersion.current) return;
      setData(next);
      setError('');
      setRefreshNotice('Checked just now');
    } catch (e) {
      if (version !== requestVersion.current) return;
      setError(explain(e));
      setRefreshNotice('');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const act = async (suffix: string, body: unknown = {}) => {
    if (busy) return;
    setBusy(true); setActionError('');
    try {
      const updated = await api<{ status: TransactionStatus }>('/transactions/' + id + '/' + suffix, { body });
      setReason('');
      setClosing(false);
      await reload();
      void syncUnread();
      const message = suffix === 'confirm-meetup'
        ? updated.status === 'for_meetup' ? 'Both students have agreed to the meetup.' : 'Your meetup confirmation is saved. Waiting for the other student.'
        : suffix === 'confirm-completion'
          ? updated.status === 'completed' ? 'Both students confirmed the exchange is complete.' : 'Your confirmation is saved. Waiting for the other student.'
          : suffix === 'decision' && (body as { action?: string }).action === 'accept'
            ? 'The buyer has been notified. You can now arrange the meetup.'
            : updated.status === 'cancelled'
              ? 'The other student has been notified.'
              : 'Use chat to agree on a time and place.';
      const accepted = suffix === 'decision' && (body as { action?: string }).action === 'accept';
      const title = updated.status === 'completed' ? 'Transaction completed'
        : updated.status === 'cancelled' ? 'Request closed'
          : accepted ? 'Request accepted'
            : suffix === 'confirm-meetup' ? 'Meetup confirmed'
              : suffix === 'confirm-completion' ? 'Confirmation saved'
                : 'Meetup planning started';
      showActionFeedback({
        kind: 'success', title, message,
        presentation: updated.status === 'completed' || updated.status === 'cancelled' || accepted ? 'center' : 'toast',
      });
    } catch (e) {
      setActionError(explain(e));
      showActionFeedback({ kind: 'error', title: 'Could not update transaction', message: explain(e) });
      await reload();
    } finally { setBusy(false); }
  };

  if (loading && !data) return <p role="status" className="muted">Loading transaction…</p>;
  if (error && !data) return <section className="empty"><h1>Transaction unavailable</h1>
    <p className="err" role="alert">{error}</p>
    <LegacyButton type="button" className="ghost" onClick={() => void reload()}>Try again</LegacyButton>
    <Link to="/transactions">Back to transactions</Link>
  </section>;
  if (!data) return null;

  const buyer = data.buyerUserId === me?.id;
  const seller = data.sellerUserId === me?.id;
  const terminal = data.status === 'completed' || data.status === 'cancelled';
  const myMeetupConfirmed = Boolean(buyer ? data.buyerMeetupConfirmedAt : data.sellerMeetupConfirmedAt);
  const otherMeetupConfirmed = Boolean(buyer ? data.sellerMeetupConfirmedAt : data.buyerMeetupConfirmedAt);
  const myCompletionConfirmed = Boolean(buyer ? data.buyerCompletionConfirmedAt : data.sellerCompletionConfirmedAt);
  const otherCompletionConfirmed = Boolean(buyer ? data.sellerCompletionConfirmedAt : data.buyerCompletionConfirmedAt);
  const canMeetup = data.status === 'accepted' || data.status === 'negotiating';
  const canComplete = data.status === 'for_meetup';
  const closeLabel = data.status === 'pending' && seller ? 'Decline request'
    : data.status === 'pending' && buyer ? 'Withdraw request' : 'Cancel transaction';
  const service = data.listing.type === 'service';
  const phase = transactionPhase(data.status);
  const waitingForStudent = canMeetup ? myMeetupConfirmed : canComplete && myCompletionConfirmed;
  const nextTitle = data.status === 'pending' ? (seller ? 'Review the request' : 'Waiting for the seller')
    : waitingForStudent ? 'Waiting for the other student'
      : canMeetup ? 'Plan your meetup' : 'Confirm the exchange';
  const chatLabel = buyer ? 'Chat with seller' : 'Chat with buyer';
  const confirmations = [
    { label: 'You', confirmed: canMeetup ? myMeetupConfirmed : myCompletionConfirmed },
    { label: buyer ? 'Seller' : 'Buyer', confirmed: canMeetup ? otherMeetupConfirmed : otherCompletionConfirmed },
  ];
  const closeReason = data.status === 'cancelled' ? [...data.history].reverse().find(event => event.toStatus === 'cancelled')?.reason : null;

  return <article className="stack transaction-page transaction-detail-page" aria-labelledby="transaction-heading">
    <Link className="transaction-browse-link" to="/transactions"><ArrowLeft size={17} aria-hidden="true" /> My transactions</Link>
    <header className="transaction-detail-head">
      <div className="transaction-head-main">
        <span className="transaction-eyebrow">{buyer ? 'Buying' : seller ? 'Selling' : 'Transaction'} · {service ? 'Service' : 'Product'} · #{data.id}</span>
        <h1 id="transaction-heading">{data.listing.title}</h1>
      </div>
      <div className="transaction-price-summary">
        <div><span>Price at request</span><strong>{peso(data.price)}</strong></div>
        <StatusPill status={data.status} />
      </div>
    </header>

    <div className="transaction-detail-layout">
      <div className="transaction-detail-column">
        {!terminal && <Panel as="section" className="transaction-next-card" aria-labelledby="transaction-next-title" aria-busy={busy}>
          <h2 id="transaction-next-title">{nextTitle}</h2>
          {data.status === 'pending' && buyer && <p>You can chat with the seller while they review your request.</p>}
          {data.status === 'pending' && seller && <p>{service
            ? 'Accept if you’re available to do the service. You can ask the buyer questions in chat.'
            : 'Accepting reserves one item for this buyer. You can ask them questions in chat first.'}</p>}
          {canMeetup && <p>{myMeetupConfirmed
            ? 'You’ve confirmed the meetup.'
            : 'Agree on a time and place in chat, then confirm here. You can share a map pin below.'}</p>}
          {canComplete && <p>{myCompletionConfirmed
            ? 'You’ve confirmed that the exchange is done.'
            : service ? 'Confirm when the service is finished and you’ve settled payment, if any.'
              : buyer ? 'Confirm after you’ve received the item and settled payment, if any.'
                : 'Confirm after you’ve handed over the item and settled payment, if any.'}</p>}
          {(canMeetup || canComplete) && <div className="transaction-confirm-grid" role="status" aria-label={canMeetup ? 'Meetup confirmations' : 'Exchange confirmations'}>
            {confirmations.map(({ label, confirmed }) => (
              <span key={label} className={confirmed ? 'is-confirmed' : ''}>
                {confirmed ? <CheckCircle2 size={17} aria-hidden="true" /> : <Clock3 size={17} aria-hidden="true" />}
                {label}: {confirmed ? 'Confirmed' : 'Waiting'}
              </span>
            ))}
          </div>}
          <div className="transaction-next-links">
            {data.status === 'pending' && seller && <LegacyButton type="button" className="transaction-main-cta" disabled={busy}
              onClick={() => void act('decision', { action: 'accept' })}>{busy ? 'Saving…' : 'Accept request'}</LegacyButton>}
            {canMeetup && !myMeetupConfirmed && <LegacyButton type="button" className="transaction-main-cta" disabled={busy}
              onClick={() => void act('confirm-meetup')}>{busy ? 'Saving…' : 'Confirm meetup'}</LegacyButton>}
            {canComplete && !myCompletionConfirmed && <LegacyButton type="button" className="transaction-main-cta" disabled={busy}
              onClick={() => void act('confirm-completion')}>{busy ? 'Saving…' : 'Confirm exchange'}</LegacyButton>}
            <Link to={'/inquiries/' + data.inquiryThreadId} className="btn ghost transaction-chat-link"><MessageCircle size={17} aria-hidden="true" /> {chatLabel}</Link>
          </div>
          <div className="transaction-close">
            <button ref={closeToggle} type="button" className="transaction-disclosure-trigger transaction-close-toggle" disabled={busy} aria-expanded={closing}
              aria-controls="transaction-close-form"
              onClick={() => { setClosing(!closing); setActionError(''); }}>
              <span>{closeLabel}</span>
              <ChevronDown className="transaction-disclosure-chevron" size={18} aria-hidden="true" />
            </button>
            <div id="transaction-close-form" hidden={!closing}>
              {closing && <form className="transaction-close-form" onSubmit={event => {
                event.preventDefault();
                if (reason.trim().length < 10) return;
                const note = reason.trim();
                if (data.status === 'pending' && seller) void act('decision', { action: 'reject', reason: note });
                else void act('cancel', { reason: note });
              }}>
                <p>The other student will be notified. Once closed, this request can’t be reopened.</p>
                <Field className="" htmlFor="transaction-cancellation-reason">
                  <span>Reason</span>
                  <textarea ref={reasonField} id="transaction-cancellation-reason" value={reason} maxLength={500} minLength={10} required
                    aria-describedby="transaction-reason-help" onChange={event => setReason(event.target.value)} />
                </Field>
                <p id="transaction-reason-help">Use 10 to 500 characters.</p>
                <div className="transaction-close-actions">
                  <LegacyButton type="button" className="ghost" disabled={busy}
                    onClick={() => { setClosing(false); setReason(''); setActionError(''); closeToggle.current?.focus(); }}>Go back</LegacyButton>
                  <LegacyButton type="submit" className="danger" disabled={busy || reason.trim().length < 10}>
                    {busy ? 'Closing…' : closeLabel}</LegacyButton>
                </div>
              </form>}
            </div>
          </div>
          {actionError && <p role="alert" className="err">{actionError}</p>}
        </Panel>}

        {terminal && <Panel as="section" className="transaction-result" aria-labelledby="transaction-result-heading">
          {data.status === 'completed'
            ? <><CheckCircle2 size={24} aria-hidden="true" /><div><h2 id="transaction-result-heading">Exchange complete</h2>
              <p>Both students confirmed the exchange.</p></div></>
            : <><X size={24} aria-hidden="true" /><div><h2 id="transaction-result-heading">Transaction closed</h2>
              {closeReason ? <p>Reason: {closeReason}</p> : <p>See the activity log for past updates.</p>}</div></>}
        </Panel>}
        {data.status !== 'pending' && (!terminal || data.handoff) && <MeetupLocationCard key={data.id}
          transactionId={data.id} handoff={data.handoff}
          campusName={preferredCampusName(me?.affiliations)}
          editable={(canMeetup || data.status === 'for_meetup') && !myCompletionConfirmed && !otherCompletionConfirmed}
          requiresReconfirmation={data.status === 'for_meetup' || myMeetupConfirmed || otherMeetupConfirmed}
          unavailableReason={terminal ? undefined : 'The meeting spot stays fixed once someone confirms the exchange.'}
          onSaved={reload} />}

        {buyer && data.status === 'completed' && <TransactionStoreReview transactionId={data.id} />}
      </div>
      <div className="transaction-detail-column">
        {data.status !== 'cancelled' && <Panel as="section" className="transaction-progress-card" aria-labelledby="transaction-progress-heading">
          <h2 id="transaction-progress-heading">Progress</h2>
          <ol className="transaction-progress">
            {steps.map((step, index) => {
              const complete = index < phase || data.status === 'completed';
              return <li key={step} className={complete ? 'is-done' : index === phase ? 'is-current' : 'is-future'}
                aria-current={index === phase && data.status !== 'completed' ? 'step' : undefined}>
                <span className="transaction-step-mark" aria-hidden="true">{complete ? <Check size={16} /> : index + 1}</span>
                <span>{step}</span>
              </li>;
            })}
          </ol>
        </Panel>}
        <Panel as="section" className="transaction-tools" aria-labelledby="transaction-tools-heading">
          <h2 id="transaction-tools-heading">Transaction details</h2>
          <p>You and the other student arrange payment directly. CPSU Market records what you confirm here.</p>
          <div className="transaction-tool-links">
            {terminal && <Link to={'/inquiries/' + data.inquiryThreadId} className="transaction-text-link"><MessageCircle size={17} aria-hidden="true" /> {chatLabel}</Link>}
            <Link to={'/listings/' + data.listingId} className="transaction-text-link">View listing <ArrowRight size={16} aria-hidden="true" /></Link>
            {data.status === 'accepted' && <button className="transaction-inline-action" type="button" disabled={busy}
              onClick={() => void act('negotiating')}>Mark as planning meetup</button>}
            <button type="button" className="transaction-refresh" disabled={busy || refreshingStatus}
              onClick={() => void refreshStatus()}>
              <RefreshCw size={17} className={refreshingStatus ? 'transaction-refresh-spin' : ''} aria-hidden="true" />
              {refreshingStatus ? 'Checking…' : 'Check for updates'}
            </button>
          </div>
          {refreshNotice && !error && <p className="transaction-refresh-note" role="status">
            <Check size={15} aria-hidden="true" /> {refreshNotice}
          </p>}
          {error && <p className="err" role="alert">Could not check for updates: {error}</p>}
        </Panel>
        <details className="panel transaction-history">
          <summary className="transaction-disclosure-trigger">
            <span className="transaction-history-label"><History size={18} aria-hidden="true" /> Activity log</span>
            <span className="transaction-history-count">{data.history.length} {data.history.length === 1 ? 'update' : 'updates'}</span>
            <ChevronDown className="transaction-disclosure-chevron" size={18} aria-hidden="true" />
          </summary>
          <div className="transaction-history-body">
            {data.history.length > 0 ? <ol role="list">
              {data.history.map(event => <li key={event.id}>
                <div className="transaction-event-heading">
                  <strong>{eventName[event.event] ?? event.event}</strong>
                  <span>{event.actorUserId === me?.id ? 'You' : 'Other student'}</span>
                </div>
                <time dateTime={event.createdAt}>{stamp(event.createdAt)} · {statusLabels[event.toStatus]}</time>
                {event.reason && <p>Reason: {event.reason}</p>}
              </li>)}
            </ol> : <p>No updates yet.</p>}
          </div>
        </details>
      </div>
    </div>
  </article>;
}
