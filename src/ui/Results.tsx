import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Slate } from '../content/schema';
import { raceHighlight, raceOutcome } from '../engine/friend-race';
import { finalRecap } from '../engine/final-shot';
import { courtRunCheckpoints } from '../engine/court-run';
import { buildShotChart } from '../engine/shot-chart';
import { addDays, msUntilNextPuzzle, puzzleDay } from '../engine/daily';
import { scoringRuleForDay } from '../engine/scoring';
import { REMIND_COPY, followsPuzzleClock, googleCalendarUrl, icsPath, nextReminder, reminderHour, reminderTime } from '../engine/remind';
import { totalPoints, type Mode, type PracticeTiming, type RoundRecord } from '../engine/game';
import { MAX_TOTAL, answerTimeMs, gameTip, postgameHighlight, type OfficialHighlight, type PlayerStats } from '../engine/summary';
import { toughestQuestion } from '../engine/percentile';
import { crowdThreshold, questionCrowdFor } from '../lib/scores';
import { formatCountdown, formatDay, formatValue, plural } from '../lib/format';
import { isMixedSportDay } from '../content/cutover';
import { inventoryDays } from '../content/inventory';
import { dailyTheme, tomorrowTheme } from '../content/themes';
import { track, type AnalyticsCohort, type PlayMode, type ShareMethod } from '../lib/track';
import { CANONICAL_ORIGIN } from '../lib/site';
import { useNow } from './hooks';
import { ComparisonLine, ConsentChoice } from './Comparison';
import { PerformanceRecap, courtRunLine } from './PerformanceRecap';
import { LiveCourtRun } from './CourtRun';
import { useComparison } from './use-comparison';
import { Leaderboard } from './Leaderboard';
import { InstallPrompt } from './InstallPrompt';
import { PracticeTimingChoice } from './PracticeTimingChoice';
import { buildShareModel, resultTextOf, shareLink, statLine, xIntentUrl } from '../share/model';
import { shareRounds } from '../share/outcome';
import { dailyInvite } from '../share/community';
import { shownTop } from '../share/performance';
import { distributionView } from '../engine/distribution';
import { PERCENTILE_MIN_SAMPLE } from '../engine/percentile';
import { WindowLog } from './WindowLog';
import { PerformanceLegend, SignatureRow } from './Performance';
import { copyText } from './clipboard';
import { CopyInvite } from './CopyInvite';
import { inAppChannel } from '../lib/referral';
import './results-v2.css';
import { downloadBlob, renderSharePng, useShareAssets } from './use-share-assets';
import './share.css';
import './results-polish.css';
import { SiteLinks } from './SiteLinks';
import { questionReportHref } from '../lib/feedback';
import './home.css';
import { dataUrlOf } from './data-url';
import { useRematch, type RivalryContext } from './RivalryRecord';

type Props = {
  slate: Slate;
  /** Share label: "No. 4", or "Beta No. 4" once a formal season has launched (share formats keep it). */
  label: string;
  /** On-screen label: "Game 4" / "Beta Game 4", matching the "Play Game 4" button. Defaults to `label`. */
  screenLabel?: string;
  /** First completed run of today's official puzzle: may join the daily comparison. */
  eligible: boolean;
  onPrivacy?: (() => void) | undefined;
  mode: Mode;
  playMode: PlayMode;
  analyticsCohort: AnalyticsCohort;
  untimedPractice?: boolean;
  /** False when this is an earlier day (finished after midnight UTC, practice or a challenge). */
  isToday: boolean;
  /** The score a friend's link claimed. Unverified: shown for comparison only. */
  vs: number | null;
  vsTime: number | null;
  /** The friend's five round scores from a v2 link (a friend race), else null. Also unverified. */
  vsRounds?: readonly number[] | null | undefined;
  results: readonly RoundRecord[];
  stats: PlayerStats;
  officialHighlight?: OfficialHighlight | undefined;
  animateScorecard?: boolean;
  archive: readonly string[];
  onPractice: (day: string, timing?: PracticeTiming) => void;
  onBackToToday: () => void;
  /** Called after a share attempt (for the experiment's guardrail). */
  onShared?: ((method: ShareMethod) => void) | undefined;
  /** Survival is open and this player is offered it: a quiet secondary button. */
  survivalCta?: (() => void) | null | undefined;
  /** Compact week-so-far strip (renders nothing until there is an eligible game). Official runs only. */
  weekly?: ReactNode;
  /** Opens the Weekly Scoreboard. Official runs only. */
  onWeekly?: (() => void) | undefined;
  /** A quiet link to the Scouting Report. Official runs only. */
  onScouting?: (() => void) | undefined;
  /** A new player's first-week strip (FirstWeek.tsx; renders nothing after day seven). Under the return line, today's official daily only. */
  firstWeek?: ReactNode;
  /** V7 archive: one line naming the most useful past game to play next (src/ui/ArchiveNext.tsx). */
  continuation?: ReactNode;
  /** The calendar-week glance for the "Your stats" fold when the first-week strip is on screen: nothing in week one, the glance after it. */
  weeklyAfterFirstWeek?: ReactNode;
  /** Rematches (RivalryRecord.tsx): Send it back on a friend's challenge, and the head-to-head slot. */
  rivalry?: RivalryContext | undefined;
};

/** "7:00 PM" in the player's own time zone, or null when that zone is UTC anyway. */
function localTimeOf(at: Date): string | null {
  if (at.getTimezoneOffset() === 0) return null;
  return at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function friendLine(total: number, vs: number, time: number | null, vsTime: number | null): string {
  if (total > vs) return `You beat your friend by ${plural(total - vs, 'point')}.`;
  if (total < vs) return `Your friend leads by ${plural(vs - total, 'point')}. Send a rematch.`;
  if (time !== null && vsTime !== null) {
    if (time < vsTime) return `Tied at ${total}. You win the time tiebreaker!`;
    if (time > vsTime) return `Tied at ${total}. Your friend wins on time.`;
  }
  return `Tied at ${total} points. Rematch?`;
}

export function Results({ slate, label, screenLabel = label, eligible, onPrivacy, mode, playMode, analyticsCohort, untimedPractice = false, isToday, vs, vsTime, vsRounds = null, results, stats, officialHighlight, animateScorecard = false, archive, onPractice, onBackToToday, onShared, survivalCta = null, weekly = null, onWeekly, onScouting, firstWeek = null, weeklyAfterFirstWeek = null, continuation = null, rivalry }: Props) {
  const total = totalPoints(results);
  const scoredGames = stats.scoredGames ?? stats.played;
  const scoring = scoringRuleForDay(slate.date);
  const theme = dailyTheme(slate.date);
  const [archiveExpanded, setArchiveExpanded] = useState(false);
  const [practiceTiming, setPracticeTiming] = useState<PracticeTiming>('timed');
  const [pending, setPending] = useState<'copy' | 'share' | 'card' | 'story' | 'link' | null>(null);
  /** Copy result confirmed by the clipboard: the button says so for a moment. */
  const [copied, setCopied] = useState(0);
  const copyReported = useRef(false);
  const working = useRef(false);
  const answerMs = untimedPractice ? null : answerTimeMs(results);
  const raw = useComparison(eligible, slate.date, results, analyticsCohort);
  const slotRef = useRef<HTMLDivElement>(null);
  // After a yes or no the buttons go away; keep focus on the line that now answers.
  // The slot sits well above the consent box on phones, so bring it into view rather than move focus off-screen.
  const refocus = () => window.requestAnimationFrame(() => slotRef.current?.focus());
  const comparison = { ...raw, join: () => (raw.join(), refocus()), decline: () => (raw.decline(), refocus()) };
  const verified = comparison.state.kind === 'ready' ? comparison.state : null;
  // One percentile for the screen, the copied result and the card: from the day's buckets when the
  // server sent them (the same numbers the chart draws), else the server's own rounded value.
  const view = useMemo(() => (verified ? distributionView(verified.counts, verified.score, PERCENTILE_MIN_SAMPLE) : null), [verified]);
  const top = verified && verified.score === total ? shownTop(view ? view.percentile : verified.percentile) : null;
  // One deeper crowd line, from the read the round reveals already made (never on the share card).
  const counted = comparison.state.kind === 'ready' || comparison.state.kind === 'gathering';
  const toughest = eligible && isToday && counted
    ? toughestQuestion(slate.questions.map((q, i) => questionCrowdFor(slate.date, i, q.id)), crowdThreshold(slate.date))
    : null;
  const practice = mode === 'practice';
  const practiceLabel = playMode === 'challenge' ? 'Challenge' : untimedPractice ? 'Untimed practice' : 'Practice';
  const cardContext = practice ? practiceLabel : playMode === 'challenge' ? 'Challenge' : !isToday ? 'Past daily' : null;
  const checkpoints = useMemo(() => courtRunCheckpoints(results), [results]);
  const attempts = useMemo(() => buildShotChart(slate, results), [slate, results]);
  // One share model for this finished game: the scorecard on screen, the images, the text and the link.
  const model = useMemo(() => buildShareModel({
    day: slate.date,
    label,
    dateLabel: formatDay(slate.date),
    rounds: shareRounds(results, slate.questions, scoring),
    timeMs: answerMs,
    untimed: untimedPractice,
    // A practice replay, or a challenge run that isn't the player's own daily: the copied text says Practice.
    practice,
    context: cardContext,
    top,
  }), [slate, label, results, scoring, answerMs, untimedPractice, practice, cardContext, top]);
  // Each way out carries the same challenge link, tagged with how it was shared (challenge.ts).
  const link = useMemo(() => shareLink(CANONICAL_ORIGIN, model, 'link'), [model]);
  const xLink = useMemo(() => shareLink(CANONICAL_ORIGIN, model, 'x'), [model]);
  const filenameBase = `stat-window-${slate.date}${untimedPractice ? '-untimed' : ''}`;
  // On a friend's challenge the same primary becomes Send it back: the outcome line and a rematch token.
  const rematch = useRematch(rivalry, {
    day: slate.date, playMode, official: mode === 'daily', untimed: untimedPractice, vs, vsTime, vsRounds, total, answerMs,
    link: (m) => shareLink(CANONICAL_ORIGIN, model, m), base: (m) => resultTextOf(model, m) ?? shareLink(CANONICAL_ORIGIN, model, m),
  });
  // A reply's card closes on the reply's own words, not "Beat my score." (P-04).
  const cardLine = rematch.reply?.cardLine ?? null;
  const cardModel = useMemo(() => (cardLine ? { ...model, closer: cardLine } : model), [model, cardLine]);
  const assets = useShareAssets(cardModel, filenameBase);
  // The prepared portrait as a data URL (the deployed CSP blocks blob: images), shown beside the results on wide screens.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    const blob = assets.portrait?.blob;
    if (!blob || typeof FileReader === 'undefined') return;
    let live = true;
    // The next image replaces this one in place, never blanking the preview.
    void dataUrlOf(blob).then((url) => { if (live && url) setPreviewUrl(url); }).catch(() => undefined);
    return () => { live = false; };
  }, [assets.portrait]);
  // Wide screens reserve the preview column from the first paint (a card-shaped placeholder), so the
  // results don't reflow sideways when the image is ready. Dropped only if the card can't be drawn.
  const previewSlot = !assets.failed && typeof FileReader !== 'undefined';
  const now = useNow(1000);
  // The reminder slot is fixed when the screen opens, not every second.
  const remind = useMemo(() => {
    const at = new Date();
    return {
      href: icsPath(reminderHour(at)),
      google: googleCalendarUrl(at),
      time: reminderTime(nextReminder(at)),
      note: REMIND_COPY.note(followsPuzzleClock(at)),
    };
  }, []);
  const [toast, setToastText] = useState<string | null>(null);
  // Bumped on every show, so a repeat of the same message restarts its timer instead of vanishing early.
  const [toastShown, setToastShown] = useState(0);
  const setToast = (text: string | null) => {
    setToastText(text);
    if (text) setToastShown((n) => n + 1);
  };
  const [fallback, setFallback] = useState<{ text: string } | null>(null);
  const reminderLinkRef = useRef<HTMLAnchorElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);

  // The last round may have left the page scrolled down to its fact: open the day at the top,
  // with focus on the heading the player can see (as each new round does).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // The copy-me box appears right under the share button: bring it into view, focused and selected,
  // so "select the text below" is already done for the player.
  useEffect(() => {
    const box = fallbackRef.current;
    if (!fallback || !box) return;
    box.focus({ preventScroll: true });
    box.select();
    box.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [fallback]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToastText(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast, toastShown]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(0), 2400);
    return () => window.clearTimeout(t);
  }, [copied]);

  const report = (m: ShareMethod) => {
    track({ name: 'share', mode: playMode, method: m, cohort: analyticsCohort });
    onShared?.(m);
  };

  // Share (text) appears wherever the Web Share API exists; image sharing only where files can be shared.
  // Coarse pointers decide which image action is offered: phones share or save the Story, desktops save.
  const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const canShareFiles = nativeShare && coarse && typeof navigator.canShare === 'function';
  /** The copied result (format E), ending on the challenge link: the only text Copy result and Share send. */
  const text = rematch.reply?.text('copy') ?? resultTextOf(model, 'copy') ?? shareLink(CANONICAL_ORIGIN, model, 'copy');
  const sheetText = rematch.reply?.text('share') ?? resultTextOf(model, 'share') ?? shareLink(CANONICAL_ORIGIN, model, 'share');

  const copy = (value: string) => copyText(value);

  /** Copy result: the primary action. Success is shown only after the clipboard accepted the text. */
  // One copied result per results view: repeat copies, or a Share that falls back to copying
  // after a copy, don't inflate the share funnel.
  const reportCopied = () => {
    if (copyReported.current) return;
    copyReported.current = true;
    report('clipboard');
  };

  const copyResult = async () => {
    if (working.current) return;
    working.current = true;
    setPending('copy');
    setToast(null);
    setFallback(null);
    track({ name: 'share_tap', mode: playMode, path: 'copy', cohort: analyticsCohort });
    rematch.reply?.sent();
    try {
      if (await copy(text)) {
        setCopied((n) => n + 1);
        setToast(rematch.reply?.toast ?? 'Result copied. Paste it anywhere.');
        reportCopied();
      } else {
        setFallback({ text });
        setToast('Copying is blocked here. The text is selected below.');
        report('failed');
      }
    } finally {
      working.current = false;
      setPending(null);
    }
  };

  /** Share: the same text through the system share sheet. Nothing is awaited first, so the tap keeps its activation. */
  const share = () => {
    if (working.current) return;
    working.current = true;
    setPending('share');
    setToast(null);
    setFallback(null);
    track({ name: 'share_tap', mode: playMode, path: 'text', cohort: analyticsCohort });
    rematch.reply?.sent();
    const done = () => {
      working.current = false;
      setPending(null);
    };
    let sharing: Promise<void>;
    try {
      // Text only: the link is already its last line, so passing `url` too would paste it twice.
      sharing = navigator.share({ text: sheetText });
    } catch (e) {
      sharing = Promise.reject(e);
    }
    sharing.then(
      () => report('native'),
      async (e: unknown) => {
        // Closing the sheet is a choice, not an error: say nothing.
        if (e instanceof DOMException && e.name === 'AbortError') {
          report('cancelled');
          return;
        }
        // The fallback is a copy, so it sends the copy-tagged text (m=copy) and is counted as one.
        if (await copy(text)) {
          setCopied((n) => n + 1);
          setToast('Sharing isn’t available here, so your result was copied.');
          reportCopied();
        } else {
          setFallback({ text });
          setToast('Copying is blocked here. The text is selected below.');
          report('failed');
        }
      },
    ).finally(done);
  };

  const saveImage = async (format: 'portrait' | 'story') => {
    const ready = format === 'portrait' ? assets.portrait : assets.story;
    const blob = ready?.blob ?? await renderSharePng(cardModel, format);
    if (!blob) throw new Error('Card unavailable');
    downloadBlob(blob, `${filenameBase}${format === 'story' ? '-story' : ''}.png`);
  };

  // Social apps' in-app browsers (Instagram, TikTok, Facebook) often ignore downloads, so a
  // started download is not claimed as a saved image there (docs/DEVICE-CHECKLIST.md C5).
  const inApp = typeof navigator !== 'undefined' && inAppChannel(navigator.userAgent) !== null;
  const IN_APP_SAVE = 'If nothing saved, open Stat Window in your browser and try again.';
  const savedToast = (text: string) => setToast(inApp ? IN_APP_SAVE : text);

  /** Share card: the portrait image, through the share sheet where files can be shared, else saved. */
  const card = () => {
    if (working.current) return;
    working.current = true;
    setPending('card');
    setToast(null);
    const file = canShareFiles ? assets.portrait?.file ?? null : null;
    if (file) track({ name: 'share_tap', mode: playMode, path: 'file', cohort: analyticsCohort });
    const done = () => {
      working.current = false;
      setPending(null);
    };
    const save = () => saveImage('portrait').then(
      () => {
        savedToast('Image saved');
        report('image-saved');
      },
      () => {
        setToast('Couldn’t make the image. Try again.');
        report('failed');
      },
    );
    if (file) {
      navigator.share({ files: [file] }).then(
        () => report('native-image'),
        async (e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') {
            report('cancelled');
            return;
          }
          await save();
        },
      ).finally(done);
      return;
    }
    void save().finally(done);
  };

  /** Instagram Story: the 1080 × 1920 card to the share sheet where files are supported, else a download. */
  const story = () => {
    if (working.current) return;
    working.current = true;
    setPending('story');
    setToast(null);
    const file = canShareFiles ? assets.story?.file ?? null : null;
    const done = () => {
      working.current = false;
      setPending(null);
    };
    if (file) {
      navigator.share({ files: [file] }).then(
        () => report('native-story'),
        async (e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') {
            report('story-cancelled');
            return;
          }
          try {
            await saveImage('story');
            savedToast('Story image saved. Add it from your camera roll.');
            report('story-saved');
          } catch {
            setToast('Couldn’t make the image. Try again.');
            report('failed');
          }
        },
      ).finally(done);
      return;
    }
    void saveImage(canShareFiles || coarse ? 'story' : 'portrait').then(
      () => {
        savedToast(coarse ? 'Story image saved. Add it from your camera roll.' : 'Image saved');
        report(coarse ? 'story-saved' : 'image-saved');
      },
      () => {
        setToast('Couldn’t make the image. Try again.');
        report('failed');
      },
    ).finally(done);
  };

  const copyLink = async () => {
    if (working.current) return;
    working.current = true;
    setPending('link');
    setToast(null);
    setFallback(null);
    try {
      if (await copy(link)) {
        setToast('Challenge link copied');
        report('link-copied');
      } else {
        setFallback({ text: link });
        setToast('Copy the selected link');
        report('failed');
      }
    } finally {
      working.current = false;
      setPending(null);
    }
  };

  const remindTapped = (method: 'ics' | 'google') => {
    track({ name: 'remind', method });
    setToast(REMIND_COPY.toast);
  };

  const nextAt = new Date(now.getTime() + msUntilNextPuzzle(now));
  const nextScheduled = inventoryDays.includes(addDays(puzzleDay(now), 1));
  const local = localTimeOf(nextAt);

  const race = vs !== null && vsRounds && vsRounds.length === results.length;

  // A personal best or a streak milestone is news; otherwise the headline already says it.
  const beatBest = officialHighlight && officialHighlight.lastBest !== null && total > officialHighlight.lastBest;
  // With only one earlier game, beating it is not yet a "personal best": say what it is.
  const verdict = beatBest && scoredGames <= 2
    ? `${total - officialHighlight.lastBest!} ${total - officialHighlight.lastBest! === 1 ? 'point' : 'points'} better than your last game.`
    : officialHighlight && (beatBest || officialHighlight.milestone)
      ? postgameHighlight(results, officialHighlight)
      : null;
  const statText = statLine(model);
  // V7: what the final question did to its objective (engine/final-shot.ts), only when no other verdict is shown.
  // Against a friend the race (or the total-only outcome) is the payoff line, never the tier gap (P-03).
  const finalLine = verdict || untimedPractice || vs !== null || (mode === 'daily' && vs === null && !officialHighlight) ? null
    : finalRecap({ results, friend: vs !== null ? { total: vs, ms: vsTime } : null, best: officialHighlight?.lastBest ?? null, priorGames: Math.max(0, scoredGames - 1), practice: mode !== 'daily', ms: answerMs, scoring });

  const archetype = model.archetype;
  const head = (
    <header className="results-head share-hero__head">
      <p className="context results-context">
        <span className="results-final">Final</span>
        <span aria-hidden="true"> · </span>
        {practice
          ? `${practiceLabel} · ${screenLabel} · ${theme ?? formatDay(slate.date)} · not counted in your stats`
          : `${screenLabel} · ${theme ?? formatDay(slate.date)}`}
      </p>
      <h1 className="results-title results-total" ref={headingRef} tabIndex={-1}>
        <span className="results-scoreline">
          <span className="sr-only">Final score </span>
          <span className="results-score tabular">{total}</span>
          <span className="results-max"><span aria-hidden="true">/</span><span className="sr-only"> of </span>{MAX_TOTAL}</span>
        </span>
      </h1>
      <p className="results-identity">
        {archetype && (
          <span className="results-archetype" data-archetype={archetype.id}>
            <span aria-hidden="true">{archetype.emoji}</span> {archetype.name}
          </span>
        )}
        {archetype && statText && <span className="results-identity__sep" aria-hidden="true">·</span>}
        {statText && <span className="results-stats tabular">{statText}</span>}
      </p>
      {verdict && <p className="results-verdict">{verdict}</p>}
      {finalLine && <p className="results-verdict results-final-line">{finalLine}</p>}
      {/* Against a total-only link the outcome is the headline: it sits with the score, above Share. */}
      {vs !== null && !vsRounds && <p className="versus">{friendLine(total, vs, answerMs, vsTime)}</p>}
      {/* A race: the verdict is the payoff, with the score and above the share buttons; the table follows. */}
      {race && vs !== null && <p className="race-verdict">{raceHeadline(total, vs, answerMs, vsTime)}</p>}
    </header>
  );

  const court = (
    <figure className="results-court">
      <LiveCourtRun earned={total} potential={null} friend={race ? vs : null} />
      <figcaption className="results-court__caption">{courtRunLine(total)}</figcaption>
    </figure>
  );

  const signatureRow = <SignatureRow rounds={model.rounds} arrive={animateScorecard} />;

  const busy = (what: typeof pending) => pending === what;
  const cta = (
    <div className="results-cta share-actions">
      {/* The result of the game just played always comes first, on practice and challenge runs too. */}
      <div className="share-main">
        <button type="button" className="btn btn-primary share-primary" aria-busy={busy('copy')} aria-disabled={pending !== null} onClick={() => void copyResult()}>
          <CopyGlyph done={copied > 0} />
          {copied > 0 ? 'Copied' : rematch.reply?.label ?? 'Copy result'}
        </button>
      </div>
      {fallback && (
        <textarea
          ref={fallbackRef}
          className="share-fallback"
          readOnly
          value={fallback.text}
          rows={fallback.text.split('\n').length}
          aria-label="Your result to copy"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      {/* Three weights: Copy result; then Share (text) and the card; then the quieter shortcuts. */}
      <div className="share-secondary" role="group" aria-label="Share" data-pair={nativeShare || undefined}>
        {nativeShare && (
          <button type="button" className="btn btn-quiet share-chip share-native" aria-busy={busy('share')} aria-disabled={pending !== null} onClick={share}>
            <ShareGlyph />
            Share
          </button>
        )}
        <button type="button" className="btn btn-quiet share-chip" aria-busy={busy('card') || (canShareFiles && !assets.portrait && !assets.failed)} aria-disabled={pending !== null} onClick={card}>
          {canShareFiles ? 'Share card' : 'Save image'}
        </button>
      </div>
      <div className="share-more" role="group" aria-label="More ways to share">
        {coarse && (
          <button type="button" className="btn-link share-chip share-more__link" aria-busy={busy('story') || (canShareFiles && !assets.story && !assets.failed)} aria-disabled={pending !== null} onClick={story}>
            {canShareFiles ? 'Story' : 'Save Story'}
          </button>
        )}
        <a
          className="btn-link share-chip share-more__link"
          href={xIntentUrl(model, xLink)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Post on X (opens a new tab)"
          onClick={() => report('x')}
        >
          Post on X
        </a>
        <button type="button" className="btn-link share-chip share-more__link" aria-busy={busy('link')} aria-disabled={pending !== null} onClick={() => void copyLink()}>
          Copy link
        </button>
      </div>
      <p className="share-note" id="challenge-share-note">
        Shares never give away an answer. Every link opens the same five questions.{total > 0 && answerMs !== null && ' Time breaks ties.'}
      </p>
    </div>
  );

  const secondary = (
    <>
      {race && <RaceResult you={results.map((r) => r.points)} friend={vsRounds} total={total} vs={vs} answerMs={answerMs} vsTime={vsTime} />}
      {rematch.slot}
      <ComparisonLine comparison={comparison} isToday={isToday} onPrivacy={onPrivacy} ref={slotRef} />
      {toughest && (
        <p className="percentile percentile-quiet crowd-toughest">
          Toughest for the crowd today: Question {toughest.index + 1}, scored in {toughest.scored}% of {toughest.n.toLocaleString('en-US')} eligible completed games.
        </p>
      )}
      <ConsentChoice comparison={comparison} isToday={isToday} onPrivacy={onPrivacy} />
      {(practice || !isToday) && (
        <button type="button" className="btn btn-quiet" onClick={onBackToToday}>
          Play today’s puzzle
        </button>
      )}
    </>
  );

  const review = (
    <ol className="recap" aria-label="Your five windows">
      {slate.questions.map((q, i) => {
        const r = results[i];
        if (!r) return null;
        return (
          <li key={q.id} className="recap-row" data-hit={r.hit} data-timeout={r.timedOut || undefined}>
            <div className="recap-text">
              <p className="recap-q">{q.prompt}</p>
              <p className="recap-a">
                {formatValue(q.answer, q.step)} {q.answer === 1 ? q.unit.singular : q.unit.plural} ·{' '}
                {r.timedOut ? 'Time ran out' : <>you said {formatValue(r.lo, q.step)}–{formatValue(r.hi, q.step)}</>}
              </p>
            </div>
            <p className="recap-points tabular">{r.hit ? `+${r.points}` : '0'}</p>
            <div className="question-report"><a href={questionReportHref(slate.date, i + 1, q.id)} aria-label={`Report question ${i + 1}`} aria-describedby="question-report-note">Report question</a></div>
          </li>
        );
      })}
    </ol>
  );

  const statsBlock = !practice && (
    <>
      <dl className="stats">
        <div><dt>Played</dt><dd className="tabular">{stats.played}</dd></div>
        <div><dt>Average</dt><dd className="tabular">{stats.average}</dd></div>
        <div><dt>Best</dt><dd className="tabular">{stats.best}</dd></div>
        <div><dt>Days in a row</dt><dd className="tabular">{stats.streak}</dd></div>
      </dl>
      {scoredGames > 0 && (
        <section className="dist" aria-labelledby="dist-title" data-arrive={animateScorecard || undefined}>
          <h2 id="dist-title" className="dist-title">{scoredGames === stats.played ? 'Your days' : `Score history · ${plural(scoredGames, 'game')}`}</h2>
          <p className="dist-sub">
            Longest run: <span className="tabular">{stats.longest}</span> {stats.longest === 1 ? 'day' : 'days'} in a row. Kept in this browser.
          </p>
          <ol className="dist-list">
            {stats.distribution.map((count, band) => {
              const bandLabel = band === 4 ? '400–500' : `${band * 100}–${band * 100 + 99}`;
              const max = Math.max(...stats.distribution, 1);
              const today = band === Math.min(4, Math.floor(total / 100));
              return (
                <li key={band} className="dist-row" data-today={today || undefined}>
                  <span className="dist-label tabular">{bandLabel}</span>
                  <span className="dist-track" aria-hidden="true">
                    <span className="dist-bar" style={{ width: `${(count / max) * 100}%` }} />
                  </span>
                  <span className="dist-count tabular">
                    {count}
                    <span className="sr-only"> {count === 1 ? 'day' : 'days'}{today ? ', including today' : ''}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );

  const archiveBlock = archive.length > 0 && (
    <section className="archive" aria-labelledby="archive-title">
      <h2 id="archive-title" className="archive-title">Past games</h2>
      <p className="archive-sub">Practice runs don’t count toward your stats.</p>
      <PracticeTimingChoice timing={practiceTiming} onChange={setPracticeTiming} />
      <ul className="archive-list" id="past-games">
        {(archiveExpanded ? archive : archive.slice(0, 5)).map((day) => (
          <li key={day}>
            <button type="button" className="btn btn-quiet" onClick={() => onPractice(day, practiceTiming)}>
              {formatDay(day)}
              {isMixedSportDay(day) && <span className="archive-tag"> · mixed sports</span>}
            </button>
          </li>
        ))}
      </ul>
      {archive.length > 5 && (
        <button type="button" className="btn-link archive-toggle" aria-expanded={archiveExpanded} aria-controls="past-games" onClick={() => setArchiveExpanded(!archiveExpanded)}>
          {archiveExpanded ? 'Show recent games' : 'View all past games'}
        </button>
      )}
    </section>
  );

  const nextBlock = (
    <>
      <p className="next-window">
        Next puzzle in <span className="tabular">{formatCountdown(msUntilNextPuzzle(now))}</span>, at 12:00 AM Eastern
        {local ? ` (${local} your time)` : ''}.
      </p>
      <div className="remind">
        <p className="remind-row">
          {REMIND_COPY.label(remind.time)}{' '}
          <span className="remind-keep">
            <a className="btn-link" href={remind.href} onClick={() => remindTapped('ics')}>
              {REMIND_COPY.ics}
            </a>
            <span aria-hidden="true">{' ·'}</span>
          </span>{' '}
          <a
            className="btn-link"
            href={remind.google}
            ref={reminderLinkRef}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={REMIND_COPY.googleName}
            onClick={() => remindTapped('google')}
          >
            {REMIND_COPY.google}
          </a>
        </p>
        <p className="remind-note">{remind.note}</p>
      </div>
      {!practice && playMode === 'daily' && <InstallPrompt completedDays={stats.played} onDismiss={() => reminderLinkRef.current?.focus({ preventScroll: true })} />}
    </>
  );

  // Quiet ways on: the player's own records and the other mode. Never above the share.
  const links = (!practice && onWeekly) || (!practice && onScouting) || survivalCta ? (
    <nav className="results-links" aria-label="More from Stat Window">
      {!practice && onWeekly && <button type="button" className="btn-link" onClick={onWeekly}>Weekly Scoreboard</button>}
      {!practice && onScouting && <button type="button" className="btn-link" onClick={onScouting}>Scouting Report</button>}
      {survivalCta && <button type="button" className="btn-link" onClick={survivalCta}>Try Survival: 20 rounds, one life</button>}
    </nav>
  ) : null;

  const footer = (
    <>
      <Leaderboard day={slate.date} results={results} eligible={eligible && isToday} />
      {onPrivacy && (
        <p className="privacy-foot">
          <button type="button" className="btn-link" onClick={onPrivacy}>
            Privacy and your data
          </button>
        </p>
      )}
      <div className="toast" role="status" aria-live="polite" data-visible={toast !== null}>
        {toast}
      </div>
    </>
  );

  // One practical note from this game's own windows (null when nothing specific applies).
  const tip = gameTip(slate.questions, results);
  // A low score leads with the lesson: the same line, moved above the share block.
  const tipFirst = tip !== null && total < 150;
  // Today's official game: a visible reason and time to come back, with the reminder one tap away.
  const returnLine = !practice && eligible && isToday;
  const nextTheme = returnLine ? tomorrowTheme(slate.date) : undefined;
  const sameScoringTomorrow = scoringRuleForDay(addDays(slate.date, 1)) === scoring;
  // Not only a streak: the best score when today fell short of it, and never "Beat 0".
  const goal = stats.streak >= 2 ? `Keep your ${stats.streak}-day streak going.${sameScoringTomorrow && stats.best > total ? ` Your best is ${stats.best}.` : ''}`
    : scoredGames <= 1 || total <= 0 || !sameScoringTomorrow ? (nextTheme ? '' : 'Come back for five new questions.') : `Beat ${total} tomorrow.`;
  const nextFold = useRef<HTMLDetailsElement>(null);
  const openReminders = () => {
    const d = nextFold.current;
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    d.querySelector('summary')?.focus({ preventScroll: true });
  };

  const fold = (title: string, body: ReactNode, onToggle?: (open: boolean) => void, ref?: Ref<HTMLDetailsElement>) => (
    <details className="results-fold" ref={ref} onToggle={onToggle && ((e) => onToggle(e.currentTarget.open))}>
      <summary>{title}</summary>
      <div className="results-fold__body">{body}</div>
    </details>
  );

  return (
    <article className={`results daily-results results-simple${previewSlot ? ' has-preview' : ''}`}>
      {previewSlot && (
        <figure className="share-preview" aria-busy={!previewUrl || undefined}>
          {previewUrl
            ? <img src={previewUrl} width={1080} height={1350} alt={`Your share card: ${model.headline} ${total} of ${MAX_TOTAL}.${model.archetype ? ` ${model.archetype.name}.` : ''} ${cardModel.closer}`} />
            : <span className="share-preview__slot" aria-hidden="true" />}
          <figcaption>Your share card. {rematch.reply ? 'Send it back' : 'Copy result'} sends text with your challenge link.</figcaption>
        </figure>
      )}
      <section className="results-main share-hero" aria-label="Your game">
        {head}
        {signatureRow}
        {/* Inside the head, so the wide layout's grid rows (head, actions) stay as they were. */}
        {tipFirst && <p className="results-tip results-tip--lead">{tip}</p>}
      </section>
      <div className="results-actions">
        {cta}
        {secondary}
      </div>
      <WindowLog questions={slate.questions} results={results} arrive={animateScorecard} scoring={scoring} />
      {tip && !tipFirst && <p className="results-tip">{tip}</p>}
      {returnLine && (nextScheduled ? (
        <p className="results-next">
          {nextTheme && <strong className="results-next__theme">Tomorrow’s five · {nextTheme}</strong>}
          {nextTheme ? 'Opens at' : 'Tomorrow’s game opens at'} {local ? `${local} your time` : '12:00 AM Eastern'}, in <span className="tabular">{formatCountdown(msUntilNextPuzzle(now))}</span>. {goal}{' '}
          <button type="button" className="btn-link" onClick={openReminders}>Get a reminder</button>
        </p>
      ) : <p className="results-next">Check back for the next game.</p>)}
      {returnLine && firstWeek}
      {continuation}
      <PerformanceLegend scoring={scoring} />
      <div className="results-folds">
        {fold('Your answers', <>
          <p id="question-report-note" className="question-report-note">Reports open an email with the game date, question number and public question ID.</p>
          {review}
          {court}
          <PerformanceRecap attempts={attempts} checkpoints={checkpoints} total={total} />
        </>)}
        {returnLine && fold('Play with friends', <>
          <p className="competition-invite__note">Post your scores in the chat after playing.</p>
          <CopyInvite label="Copy group invite" text={dailyInvite({ day: slate.date, label: screenLabel, theme }).text} />
        </>)}
        {!practice && fold('Your stats', <>{returnLine && weeklyAfterFirstWeek ? weeklyAfterFirstWeek : weekly}{statsBlock}</>)}
        {archive.length > 0 && fold('Practice a past game', archiveBlock)}
        {nextScheduled && fold('Next puzzle and reminders', nextBlock, undefined, nextFold)}
      </div>
      {links}
      <p className="privacy-foot"><a href="/contact.html#feedback">Give feedback</a></p>
      {footer}
      <SiteLinks />
    </article>
  );
}

function CopyGlyph({ done }: { done: boolean }) {
  return (
    <svg className="share-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {done
        ? <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        : <path d="M9 9h10v11H9zM5 15V4h10" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}

function ShareGlyph() {
  return (
    <svg className="share-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Who won a race with a friend's v2 link, in one line: the results hero's payoff (P-03). */
export function raceHeadline(total: number, vs: number, answerMs: number | null, vsTime: number | null): string {
  const outcome = raceOutcome(total, vs, answerMs, vsTime);
  const by = `${outcome.margin} ${outcome.margin === 1 ? 'point' : 'points'}`;
  return outcome.result === 'tie' ? `Tied at ${total}.`
    : outcome.byTime ? (outcome.result === 'won' ? `You won on time, tied at ${total}.` : `Your friend won on time, tied at ${total}.`)
    : outcome.result === 'won' ? `You won by ${by}.` : `Your friend won by ${by}.`;
}

/**
 * Head to head with a friend's v2 link: who won, every round side by side, and one
 * true sentence about how it went. The friend's numbers come from the link as sent.
 */
function RaceResult({ you, friend, total, vs, answerMs, vsTime }: {
  you: readonly number[];
  friend: readonly number[];
  total: number;
  vs: number;
  answerMs: number | null;
  vsTime: number | null;
}) {
  const outcome = raceOutcome(total, vs, answerMs, vsTime);
  const highlight = raceHighlight(you, friend);
  return (
    <section className="race-result" aria-labelledby="race-result-title" data-result={outcome.result}>
      <h2 id="race-result-title" className="race-result__title">Round by round</h2>
      <table className="race-table">
        <caption className="sr-only">Your points and your friend’s, question by question</caption>
        <thead>
          <tr>
            <td />
            {you.map((_, i) => <th key={i} scope="col"><span className="sr-only">Question {i + 1}</span><span aria-hidden="true">Q{i + 1}</span></th>)}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr data-row="you">
            <th scope="row">You</th>
            {you.map((p, i) => <td key={i} className="tabular" data-won={p > friend[i]! || undefined}>{p}</td>)}
            <td className="tabular race-table__total">{total}</td>
          </tr>
          <tr data-row="friend">
            <th scope="row">Friend <span className="race-table__claim">claimed</span></th>
            {friend.map((p, i) => <td key={i} className="tabular" data-won={p > you[i]! || undefined}>{p}</td>)}
            <td className="tabular race-table__total">{vs}</td>
          </tr>
        </tbody>
      </table>
      {highlight && <p className="race-result__note">{highlight}</p>}
    </section>
  );
}
