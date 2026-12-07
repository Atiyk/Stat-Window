import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { TeachingExample } from '../content/teaching';
import type { RoundScore } from '../engine/scoring';
import { questionChallengeUrl, type QuestionClaim } from '../engine/question-challenge';
import type { ShareLinkMethod } from '../engine/challenge';
import { inAppChannel } from '../lib/referral';
import { CANONICAL_ORIGIN } from '../lib/site';
import { track, trackOnce, type ShareMethod } from '../lib/track';
import {
  CLAIM_NOTE, claimInvite, claimTier, comparisonLine, questionPrompt, questionResultText, questionResultTier, xQuestionIntent,
} from '../share/question-result';
import { copyText } from './clipboard';
import { dataUrlOf } from './data-url';
import { downloadQuestionCard, preloadQuestionCard, renderQuestionResultCard } from './question-card-loader';
import { TeachingPlay } from './TeachingPlay';
import './warm-up.css';

/**
 * One untimed question before the official five. The first-play home and standalone links
 * use the same TeachingPlay controls and keep scores, streaks and timers separate.
 *
 * Question links (V7, docs/V7-SPRINT.md 4.2) also offer one way to challenge someone with this
 * question and score (`/q/<slug>?s=<score>&m=<method>`), and a link that arrives with a claimed
 * score shows it before the question and the real difference after the reveal. The claim is
 * unverified, labelled so, and never stored.
 */
export function WarmUp({ example, where, today, todayGame, playLabel, onPlay, onSkip, onComplete, slug, claim = null, shareable = false }: {
  example: TeachingExample;
  where: 'home' | 'link';
  today: string;
  /** The daily game name, with its theme when one is confirmed. */
  todayGame?: string;
  /** "Play today's game", or "See today's result" once today's five is done. */
  playLabel: string;
  onPlay: () => void;
  /** Bypass the question. Home starts today's game, a question link opens today's home. */
  onSkip?: (() => void) | undefined;
  /** Home uses completion to remember that this browser has seen the introduction. */
  onComplete?: () => void;
  /** Question links: the allow-listed slug this question was opened from. */
  slug?: string | undefined;
  /** Question links: a friend's claimed score from the link (unverified), or null. */
  claim?: QuestionClaim | null;
  /** Question links: offer the challenge (false while the link is held from promotion). */
  shareable?: boolean;
}) {
  const once = useCallback((step: 'start' | 'complete' | 'play' | 'skip') => {
    trackOnce(`warmup:${where}:${step}:${example.id}:${today}`, today, { name: 'warmup', where, step });
  }, [where, today, example.id]);
  const vs = where === 'link' && slug && claim ? { slug, score: claim.score } : null;
  // A friend's challenge arrived (counted once per browser, slug and day).
  useEffect(() => {
    if (vs) trackOnce(`promo:vs-open:${vs.slug}:${today}`, today, { name: 'promo', slug: vs.slug, step: 'vs-open' });
  }, [vs?.slug, vs?.score !== undefined, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [last, setLast] = useState<RoundScore | null>(null);
  const timerInfoId = useId();
  const onProgress = useCallback((step: 'move' | 'lock' | 'resolved', score: RoundScore | null) => {
    if (step === 'move') once('start');
    if (step === 'resolved') {
      setLast(score);
      once('complete');
      onComplete?.();
      if (vs) trackOnce(`promo:vs-complete:${vs.slug}:${today}`, today, { name: 'promo', slug: vs.slug, step: 'vs-complete' });
    }
  }, [onComplete, once, vs?.slug, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = () => { once('play'); onPlay(); };
  const skip = () => { once('skip'); (onSkip ?? onPlay)(); };
  const link = where === 'link';
  const dailyInfo = `${todayGame ?? 'Today’s game'} · 24 seconds per question`;
  const share = useQuestionShare(link && shareable && slug ? slug : null, example, last, today, vs?.score ?? null);
  const tier = last ? questionResultTier({ hit: last.hit, points: last.points }) : null;
  const claimed = vs ? claimTier(vs.score) : null;

  return (
    <>
      <TeachingPlay
        example={example}
        className={`warm-up warm-up--${where}`}
        label={where === 'home' ? 'Warm-up question' : 'One-question warm-up'}
        titleClassName={link ? '' : 'onboarding-practice-title'}
        focusTitle={where === 'link'}
        scoring={link ? undefined : 'logarithmic'}
        briefReveal={!link}
        showContext={link}
        coach
        onProgress={onProgress}
        status={(phase) => (
          <>
            <p className="context warm-up__status">
              {where === 'home' ? (
                <><span className="warm-up__kind">Warm-up</span><span aria-hidden="true"> · </span>No timer</>
              ) : (
                // A cold arrival from a post may not know the site: say what it is, then the terms.
                <><span className="warm-up__kind">Stat Window</span><span aria-hidden="true"> · </span>One NBA question · No timer</>
              )}
            </p>
            {vs && phase !== 'resolved' && (
              <p className="warm-up__claim">
                <strong>{claimInvite(vs.score)}</strong>
                {claimed && <span className="warm-up__claim-tier"> {claimed.emoji} {claimed.name}</span>}
              </p>
            )}
          </>
        )}
        payoff={vs && last ? <p className="warm-up__vs-line">{comparisonLine(last.points, vs.score)}</p> : null}
        storyLead={link && last && tier ? (
          <div className="warm-up__outcome">
            <p className="warm-up__result"><span aria-hidden="true">{tier.emoji}</span> {tier.name} · <span className="tabular">{last.points}/100</span></p>
            {vs && (
              <div className="warm-up__vs">
                <p className="warm-up__vs-note">{CLAIM_NOTE}</p>
              </div>
            )}
          </div>
        ) : null}
        actions={({ phase, moved, lock, replay }) => (
          phase === 'ready' ? (
            <>
              <button type="button" className="btn btn-primary" disabled={!moved} onClick={lock}>
                {moved || !link ? 'Lock it in' : 'Drag a bracket first'}
              </button>
              {link ? (
                <button type="button" className="btn btn-quiet warm-up__skip" onClick={skip}>Skip to today’s game</button>
              ) : (
                <div className="warm-up__official">
                  <button type="button" className="btn btn-quiet warm-up__skip home-play" aria-describedby={timerInfoId} onClick={skip}>Skip to today’s game</button>
                  <p className="home-eyebrow" id={timerInfoId}>{dailyInfo}</p>
                </div>
              )}
            </>
          ) : phase === 'resolved' ? (
            <>
              <p className="warm-up__today" id={timerInfoId}>{link
                ? 'Today’s game: five new NBA questions, 24 seconds each.'
                : dailyInfo}</p>
              <button type="button" className="btn btn-primary" aria-describedby={link ? undefined : timerInfoId} onClick={play}>{playLabel}</button>
              {share ? (
                <>
                  <button type="button" className="btn btn-quiet warm-up__challenge" aria-disabled={share.busy || undefined} onClick={share.challenge}>
                    {vs ? (share.native ? 'Send it back' : 'Copy result') : share.native ? 'Challenge a friend' : 'Copy challenge'}
                  </button>
                  {share.fallback && (
                    <textarea
                      ref={share.fallbackRef}
                      className="share-fallback warm-up__fallback"
                      readOnly
                      value={share.fallback}
                      rows={share.fallback.split('\n').length}
                      aria-label={vs ? 'Your result to copy' : 'Your challenge to copy'}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  )}
                  {share.card && (
                    <figure className="warm-up__card">
                      <img src={share.card.url} alt={share.card.alt} width={1200} height={630} />
                      <figcaption>
                        <span>Your friend’s link shows this card.</span>
                        <button type="button" className="btn-link" onClick={share.saveImage}>Save image</button>
                      </figcaption>
                    </figure>
                  )}
                  {(!share.native || !vs) && (
                    <p className="warm-up__links">
                      {!share.native && <a href={share.xUrl} target="_blank" rel="noopener noreferrer" onClick={share.postedToX}>Post on X</a>}
                      {!vs && <button type="button" className="btn-link warm-up__again" onClick={replay}>Try another window</button>}
                    </p>
                  )}
                </>
              ) : (
                <button type="button" className="btn btn-quiet warm-up__again" onClick={replay}>Try another window</button>
              )}
            </>
          ) : (
            <button type="button" className="btn btn-primary" disabled>Revealing…</button>
          )
        )}
      />
      {share && <div className="toast" role="status" aria-live="polite" data-visible={share.toast !== null}>{share.toast}</div>}
    </>
  );
}

const IN_APP_SAVE = 'If nothing saved, open Stat Window in your browser and try again.';

/**
 * The challenge for one finished question, with the daily results' share behaviour (Results.tsx):
 * the share sheet gets the text first, with nothing awaited, so the tap keeps its user activation;
 * a refused sheet falls back to the clipboard, a refused clipboard to selected text; closing the
 * sheet is a choice and says nothing; nothing ever claims a post went out. Null when no challenge
 * is offered (home warm-up, held link, or before the reveal).
 */
function useQuestionShare(slug: string | null, example: TeachingExample, score: RoundScore | null, today: string, vs: number | null = null) {
  const [toast, setToastText] = useState<string | null>(null);
  const [toastShown, setToastShown] = useState(0);
  const [fallback, setFallback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<{ url: string; blob: Blob; alt: string } | null>(null);
  const working = useRef(false);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);
  const imageFailed = useRef(false);
  const setToast = (t: string | null) => { setToastText(t); if (t) setToastShown((n) => n + 1); };
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToastText(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast, toastShown]);
  useEffect(() => {
    const box = fallbackRef.current;
    if (!fallback || !box) return;
    box.focus({ preventScroll: true });
    box.select();
    box.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [fallback]);

  const q = example.question;
  const outcome = score ? { hit: score.hit, points: score.points } : null;
  const prompt = useMemo(() => questionPrompt(q), [q]);
  const model = useMemo(() => (outcome ? { hit: outcome.hit, points: outcome.points } : null), [outcome?.hit, outcome?.points]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wide screens show the card a friend's link unfurls to; phones share the text, and the link brings the card.
  const wide = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 720px)').matches;
  useEffect(() => {
    setCard(null);
    if (!slug || !model) return;
    if (!wide) { preloadQuestionCard(); return; }
    let live = true;
    void renderQuestionResultCard(q, model).then(async (made) => {
      if (!live) return;
      if (!made) { reportImageFailure(); return; }
      const url = await dataUrlOf(made.blob);
      if (!live) return;
      if (url) setCard({ url, blob: made.blob, alt: made.alt });
      else reportImageFailure();
    }).catch(() => { if (live) reportImageFailure(); });
    return () => { live = false; };
  }, [slug, model, wide]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!slug || !outcome) return null;

  const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const textFor = (method: ShareLinkMethod) => questionResultText({ prompt, ...outcome, vs, url: questionChallengeUrl(CANONICAL_ORIGIN, slug, outcome.points, method) });
  const intent = () => trackOnce(`promo:share:${slug}:${today}`, today, { name: 'promo', slug, step: 'share' });
  const report = (method: ShareMethod) => track({ name: 'share', mode: 'question', method });
  function reportImageFailure() {
    if (imageFailed.current) return;
    imageFailed.current = true;
    track({ name: 'failure', source: 'share-image' });
  }

  const begin = (): boolean => {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setToast(null);
    setFallback(null);
    intent();
    return true;
  };
  const done = () => { working.current = false; setBusy(false); };

  const copyFallback = async (lead: string) => {
    const text = textFor('copy');
    if (await copyText(text)) {
      setToast(lead);
      report('clipboard');
    } else {
      setFallback(text);
      setToast('Copying is blocked here. The text is selected below.');
      report('failed');
    }
  };

  const challenge = () => {
    if (!begin()) return;
    if (!nativeShare) {
      void copyFallback(vs === null ? 'Challenge copied. Paste it anywhere.' : 'Result copied. Paste it anywhere.').finally(done);
      return;
    }
    let sharing: Promise<void>;
    try {
      // Text only: the link is its last line, so passing `url` too would paste it twice.
      sharing = navigator.share({ text: textFor('share') });
    } catch (e) {
      sharing = Promise.reject(e);
    }
    sharing.then(
      () => report('native'),
      async (e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') { report('cancelled'); return; }
        await copyFallback(`Sharing isn’t available here, so the ${vs === null ? 'challenge' : 'result'} was copied.`);
      },
    ).finally(done);
  };

  const postedToX = () => { intent(); report('x'); };

  const saveImage = async () => {
    if (!model || !begin()) return;
    try {
      const blob = card?.blob ?? (await renderQuestionResultCard(q, model))?.blob;
      if (!blob) {
        reportImageFailure();
        setToast('Couldn’t make the image. Try again.');
        report('failed');
        return;
      }
      await downloadQuestionCard(blob, `stat-window-${slug}-${outcome.points}.png`);
      // A started download is not a saved file, and in-app browsers often drop it.
      setToast(typeof navigator !== 'undefined' && inAppChannel(navigator.userAgent) !== null ? IN_APP_SAVE : 'Downloading the image.');
      report('image-saved');
    } finally {
      done();
    }
  };

  return {
    native: nativeShare,
    busy,
    toast,
    fallback,
    fallbackRef,
    card: card ? { url: card.url, alt: card.alt } : null,
    xUrl: xQuestionIntent({ prompt, ...outcome, vs, url: questionChallengeUrl(CANONICAL_ORIGIN, slug, outcome.points, 'x') }),
    challenge,
    postedToX,
    saveImage: () => void saveImage(),
  };
}
