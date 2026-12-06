import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { raceOutcome } from '../engine/friend-race';
import type { ShareLinkMethod } from '../engine/challenge';
import {
  headToHead, mintToken, ownRunsFrom, parseRematchToken, readBook, receiveClaim, recordLine, recordRematch,
  forgetRival, recordReply, rematchText, replyKey, replyLine, rivalName, setLabel, weekLine, withToken, writeBook,
  type Claim, type Rival, type RivalBook,
} from '../engine/rivalry';
import type { SavedRun, StorageLike } from '../engine/storage';
import { formatDay } from '../lib/format';
import { trackOnce, type PlayMode } from '../lib/track';
import { copyText } from './clipboard';
import './rivalry.css';

/** localStorage, or null where the browser blocks it (no record, no token; links still work). */
export function rivalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * A same-puzzle link arrived. If it carries a valid rematch token and a claimed score, file the
 * claim under the token in this browser, and count the arrival once per puzzle day (never the token).
 * Returns the token, or null.
 */
export function noteRematchArrival(search: string, link: { day: string; vs: number | null; vsTime: number | null }, today: string, storage: StorageLike | null = rivalStorage()): string | null {
  const rv = parseRematchToken(search);
  if (!rv || link.vs === null) return null;
  trackOnce(`rematch:open:${link.day}`, today, { name: 'rematch', step: 'open' });
  const book = readBook(storage);
  if (book) writeBook(storage, receiveClaim(book, rv, link.day, { total: link.vs, ms: link.vsTime }, today));
  return rv;
}

/** What App passes Results so a run can join a rivalry. */
export type RivalryContext = {
  /** The valid rematch token on the link that opened this run, else null. */
  rv: string | null;
  today: string;
  /** The run was finished on this screen (not a results page reopened later). */
  fresh: boolean;
  /** This browser's official runs (`runs`, never practice). */
  runs: () => Readonly<Record<string, SavedRun>>;
};

type Game = {
  day: string;
  playMode: PlayMode;
  /** The player's own official daily record (`runs`). */
  official: boolean;
  untimed: boolean;
  vs: number | null;
  vsTime: number | null;
  vsRounds: readonly number[] | null;
  total: number;
  answerMs: number | null;
  /** This game's challenge link and copied result (format E2) for a share method. */
  link: (method: ShareLinkMethod) => string;
  base: (method: ShareLinkMethod) => string;
};

export type Reply = {
  label: string;
  toast: string;
  text: (method: ShareLinkMethod) => string;
  /** The share card's closing line on a reply: the reply's own words, no link (P-04). */
  cardLine: string;
  /** Call after a copy or share attempt: the token is saved only now. */
  sent: () => void;
};

const MAX_SHOWN = 3;

/**
 * Rematch wiring for the results screen: the reframed primary (Send it back) for a friend's
 * challenge, and the one small head-to-head slot. Results stays the owner of every button.
 */
export function useRematch(ctx: RivalryContext | undefined, g: Game): { reply: Reply | null; slot: ReactNode } {
  const storage = useMemo(() => (ctx ? rivalStorage() : null), [ctx]);
  const [book, setBook] = useState<RivalBook | null>(() => readBook(storage));
  const [candidate] = useState(() => mintToken());
  // Once sent from this screen, the button keeps its job (and its "Copied" state) until the page changes.
  const [sentHere, setSentHere] = useState(false);
  // A record forgotten from this screen leaves one focused line saying so, then nothing.
  const [forgotten, setForgotten] = useState(false);
  const challenge = g.playMode === 'challenge' && g.vs !== null && !g.untimed;
  const claim: Claim | null = challenge ? { total: g.vs!, ms: g.vsTime } : null;
  const key = claim ? replyKey(g.day, claim, g.vsRounds) : null;
  const incoming = ctx?.rv && book?.rivals[ctx.rv] ? ctx.rv : null;
  const token = incoming ?? (key ? book?.replies[key] : undefined) ?? null;

  // Analytics: coarse outcomes only, never the token or a score.
  useEffect(() => {
    if (!ctx || !challenge) return;
    const o = raceOutcome(g.total, g.vs!, g.answerMs, g.vsTime);
    trackOnce(`race-end:${g.official ? 'runs' : 'practice'}:${g.day}`, ctx.today, { name: 'race_end', result: o.result });
    if (ctx.rv && ctx.fresh) trackOnce(`rematch:complete:${g.day}`, ctx.today, { name: 'rematch', step: 'complete' });
    // Once per mounted result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ctx) return { reply: null, slot: null };

  const save = (next: RivalBook) => {
    if (writeBook(storage, next)) setBook(next);
  };

  // Send it back: offered on a friend's challenge unless that friend already has this day's score from here.
  const theyHaveIt = token !== null && !!book?.rivals[token]?.out.includes(g.day);
  const reply: Reply | null = challenge && (!theyHaveIt || sentHere) ? {
    label: 'Send it back',
    toast: 'Copied. Paste it back to your friend.',
    cardLine: replyLine(g.total, g.answerMs, g.vs!, g.vsTime),
    text: (method) => {
      const line = replyLine(g.total, g.answerMs, g.vs!, g.vsTime);
      // Storage blocked: still a reply, just without a token or a record.
      const url = book ? withToken(g.link(method), token ?? candidate) : g.link(method);
      return rematchText(g.base(method), line, url);
    },
    sent: () => {
      trackOnce(`rematch:send:${g.day}`, ctx.today, { name: 'rematch', step: 'send' });
      setSentHere(true);
      if (!book || !claim || !key) return;
      save(token && book.rivals[token]
        ? recordRematch(book, token, g.day, ctx.today)
        : recordReply(book, { token: candidate, key, day: g.day, claim }, ctx.today));
    },
  } : null;

  let shown: Rival[] = [];
  if (book && challenge && token && book.rivals[token]) shown = [book.rivals[token]];
  else if (book && g.official && g.playMode === 'daily') {
    shown = Object.values(book.rivals).sort((a, b) => b.touched.localeCompare(a.touched)).slice(0, MAX_SHOWN);
  }
  const slot = forgotten && shown.length === 0 ? <ForgottenNote /> : shown.length > 0 ? (
    <RivalryRecord
      rivals={shown}
      own={ownRunsFrom(ctx.runs())}
      today={ctx.today}
      day={g.day}
      // Rematch buttons only on the player's own official daily (the challenge primary already replies).
      rematch={g.official && g.playMode === 'daily' ? (r) => rematchText(g.base('copy'), null, withToken(g.link('copy'), r.token)) : null}
      onSent={(r) => {
        trackOnce(`rematch:send:${g.day}`, ctx.today, { name: 'rematch', step: 'send' });
        const fresh = readBook(storage);
        if (fresh) save(recordRematch(fresh, r.token, g.day, ctx.today));
      }}
      onLabel={(r, label) => {
        const fresh = readBook(storage);
        if (fresh) save(setLabel(fresh, r.token, label));
      }}
      onForget={(r) => {
        const fresh = readBook(storage);
        if (fresh) { save(forgetRival(fresh, r.token)); setForgotten(true); }
      }}
      forgotten={forgotten}
    />
  ) : null;
  return { reply, slot };
}

const FORGOTTEN = 'Record forgotten in this browser. Opening one of their old rematch links would start a new one.';

/** What stays after the last shown record is forgotten: one line, focused so the place isn't lost. */
function ForgottenNote() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section className="rivalry" aria-label="Head-to-head">
      <p ref={ref} className="rivalry__line" tabIndex={-1} role="status">{FORGOTTEN}</p>
    </section>
  );
}

function RivalryRecord({ rivals, own, today, day, rematch, onSent, onLabel, onForget, forgotten }: {
  rivals: readonly Rival[];
  own: ReturnType<typeof ownRunsFrom>;
  today: string;
  day: string;
  rematch: ((r: Rival) => string) | null;
  onSent: (r: Rival) => void;
  onLabel: (r: Rival, label: string) => void;
  onForget: (r: Rival) => void;
  forgotten: boolean;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // One of several records forgotten: the heading takes focus and the status says what happened.
  useEffect(() => { if (forgotten) title.current?.focus(); }, [forgotten, rivals.length]);
  return (
    <section className="rivalry" aria-labelledby="rivalry-title">
      <h2 id="rivalry-title" ref={title} tabIndex={-1} className="rivalry__title">Head-to-head</h2>
      {forgotten && <p className="rivalry__line" role="status">{FORGOTTEN}</p>}
      <ul className="rivalry__list">
        {rivals.map((r) => <RivalRow key={r.token} rival={r} own={own} today={today} day={day} rematch={rematch} onSent={onSent} onLabel={onLabel} onForget={onForget} />)}
      </ul>
      <p className="rivalry__note">
        Counts days you finished your daily and their score came by link. Their scores are as sent, not checked. Kept only on this device.
      </p>
    </section>
  );
}

function RivalRow({ rival, own, today, day, rematch, onSent, onLabel, onForget }: {
  rival: Rival;
  own: ReturnType<typeof ownRunsFrom>;
  today: string;
  day: string;
  rematch: ((r: Rival) => string) | null;
  onSent: (r: Rival) => void;
  onLabel: (r: Rival, label: string) => void;
  onForget: (r: Rival) => void;
}) {
  const h = headToHead(rival, own, today);
  const name = rivalName(rival, formatDay);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(rival.label ?? '');
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const forgetRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Where focus goes back to after the name form or the forget step closes (E4).
  const back = useRef<'rename' | 'forget' | null>(null);
  useEffect(() => {
    if (editing) { input.current?.focus(); return; }
    if (back.current === 'rename') renameRef.current?.focus();
    back.current = null;
  }, [editing]);
  useEffect(() => {
    if (confirming) { confirmRef.current?.focus(); return; }
    if (back.current === 'forget') forgetRef.current?.focus();
    back.current = null;
  }, [confirming]);
  const closeForm = () => { back.current = 'rename'; setEditing(false); };
  const sent = rival.out.includes(day);
  // Both scores for this day are already known on both sides: nothing left to send (P-06).
  const settled = sent && rival.claims[day] !== undefined;
  const last = h?.days.at(-1);

  const send = async () => {
    if (!rematch) return;
    const text = rematch(rival);
    onSent(rival);
    if (await copyText(text)) {
      setCopied(true);
      setFallback(null);
    } else setFallback(text);
  };

  return (
    <li className="rivalry__row">
      <div className="rivalry__head">
        {editing ? (
          <form
            className="rivalry__name-form"
            onSubmit={(e) => { e.preventDefault(); onLabel(rival, draft); closeForm(); }}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setDraft(rival.label ?? ''); closeForm(); } }}
          >
            <label className="sr-only" htmlFor={`rival-${rival.token}`}>Name for this rival (stays on this device)</label>
            <input id={`rival-${rival.token}`} ref={input} className="rivalry__input" value={draft} maxLength={24} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
            <button type="submit" className="btn-link">Save</button>
          </form>
        ) : (
          <>
            <span className="rivalry__name">{name}</span>
            {/* The accessible name starts with the visible word (WCAG 2.5.3). */}
            <button type="button" ref={renameRef} className="btn-link rivalry__rename" onClick={() => { setConfirming(false); setEditing(true); }}
              aria-label={rival.label ? `Rename ${name}` : `Name this rival, ${name}`}>{rival.label ? 'Rename' : 'Name'}</button>
            <button type="button" ref={forgetRef} className="btn-link rivalry__forget" onClick={() => setConfirming(true)}
              aria-label={`Forget ${name}`} aria-expanded={confirming}>Forget</button>
          </>
        )}
      </div>
      {confirming && (
        <div className="rivalry__confirm" role="group" aria-label={`Forget ${name}`}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); back.current = 'forget'; setConfirming(false); } }}>
          <p className="rivalry__line">Forget this record? This can’t be undone.</p>
          <button type="button" ref={confirmRef} className="btn btn-quiet btn-small" onClick={() => onForget(rival)}>Forget record</button>
          <button type="button" className="btn-link" onClick={() => { back.current = 'forget'; setConfirming(false); }}>Keep</button>
        </div>
      )}
      {h === null ? (
        <p className="rivalry__line">This link reached more than one player, so no record is kept for it.</p>
      ) : h.days.length === 0 ? (
        <p className="rivalry__line">No days counted yet. One counts when you both finish the same daily.</p>
      ) : (
        <>
          <p className="rivalry__score tabular">{recordLine(h)}</p>
          {(() => {
            // The week line only when it says something the total doesn't; the last day only when it isn't this screen's game.
            const sameAsTotal = h.week.you === h.you && h.week.them === h.them && h.week.ties === h.ties;
            const w = sameAsTotal ? null : weekLine(h);
            const lastLine = last && last.day !== day ? `Last: ${formatDay(last.day)}, you ${last.you}, them ${last.them}.` : null;
            if (!w && !lastLine) return null;
            return <p className="rivalry__line tabular">{[w, lastLine].filter(Boolean).join(' ')}</p>;
          })()}
        </>
      )}
      {rematch && !settled && (
        <div className="rivalry__actions">
          <button type="button" className="btn btn-quiet btn-small" onClick={() => void send()} aria-label={`Send today’s score to ${name}`}>
            {copied ? 'Copied' : sent ? 'Send again' : 'Send today’s score'}
          </button>
          {copied && <span className="rivalry__hint" role="status">Paste it to {rival.label ?? 'them'}.</span>}
        </div>
      )}
      {fallback && (
        <textarea className="share-fallback" readOnly value={fallback} rows={fallback.split('\n').length} aria-label="Your rematch to copy" onFocus={(e) => e.currentTarget.select()} />
      )}
    </li>
  );
}

/**
 * Home: one quiet line per recent rival with a counted day (at most two). Nothing for a new player.
 */
export function RivalryHome({ runs, today }: { runs: Readonly<Record<string, SavedRun>>; today: string }) {
  const book = readBook(rivalStorage());
  if (!book) return null;
  const own = ownRunsFrom(runs);
  const rows = Object.values(book.rivals)
    .sort((a, b) => b.touched.localeCompare(a.touched))
    .map((r) => ({ r, h: headToHead(r, own, today) }))
    .filter((x) => x.h && x.h.days.length > 0)
    .slice(0, 2);
  if (rows.length === 0) return null;
  return (
    <section className="rivalry rivalry--home" aria-label="Head-to-head">
      {rows.map(({ r, h }) => {
        const waiting = r.claims[today] && !own[today];
        return (
          <p key={r.token} className="rivalry__line">
            <span className="rivalry__name">{rivalName(r, formatDay)}</span>
            <span className="rivalry__sep" aria-hidden="true"> · </span>
            <span className="tabular">{recordLine(h!)}</span>
            {waiting ? <span className="rivalry__waiting"> · Their score for today is in. Play to compare.</span> : null}
          </p>
        );
      })}
    </section>
  );
}
