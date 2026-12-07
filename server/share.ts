/**
 * Personalized challenge links (`/c?day=…&vs=…&r=…&g=…`) and their preview images
 * (`/c/card.png?…`), served by one Vercel Function (api/share.js).
 *
 * - Link-preview crawlers (X, iMessage, WhatsApp, Discord, Slack, Facebook…) get a tiny HTML
 *   document whose Open Graph and X card metadata name this exact score, with an absolute
 *   image URL. They never need to run JavaScript.
 * - People get the same document with an immediate refresh into the game at `/?day=…`, the
 *   existing challenge link, so the app, its validation and its integrity rules are unchanged.
 * - Every parameter is validated with the app's own parser. A malformed, future or unpublished
 *   day gets the generic preview; people still go to the game with that day, which explains the
 *   link can't be opened and shows today's. Nothing about an answer is read: the
 *   function only checks that the day file exists; it never opens it.
 * - Images are deterministic for their (canonical) query, so the CDN caches them for a year.
 *   A non-canonical image query is redirected to its canonical form before any rendering,
 *   and a small per-instance budget caps renders; over budget, crawlers get the static image.
 */
import { parseChallenge } from '../src/engine/challenge.ts';
import { scoringRuleForDay } from '../src/engine/scoring.ts';
import { publicNumber, playableDays, type SeasonConfig } from '../src/engine/season.ts';
import { formatDay } from '../src/lib/format.ts';
import { buildShareModel, previewTitle, PREVIEW_DESCRIPTION, statLine, type ShareModel } from '../src/share/model.ts';
import { decodeRounds } from '../src/share/outcome.ts';
import type { ShareFormat } from '../src/share/render.ts';
import { PROMO_SLUG, promoBySlug, promoHeld, type PromoQuestion } from '../src/content/promo.ts';
import { referralChannel } from '../src/lib/referral.ts';
import { QUESTION_CARD_SIZE, questionCardAlt, questionCardModel, questionResultCardModel, type QuestionCardModel } from '../src/share/question-card.ts';
import { CLAIM_PARAM, parseQuestionClaim } from '../src/engine/question-challenge.ts';
import { claimInvite } from '../src/share/question-result.ts';
import { SHARE_METHOD_PARAM } from '../src/engine/challenge.ts';

export type ShareDeps = {
  origin: string;
  today: () => string;
  season: SeasonConfig;
  /** True when content/days/{day}.json exists. The file is not read. */
  dayExists: (day: string) => Promise<boolean>;
  render: (model: ShareModel, format: ShareFormat) => Promise<Uint8Array<ArrayBuffer>>;
  /** Per-instance render budget; returns false when the caller should get the fallback image. */
  allowRender?: (key: string) => boolean;
  /** Renders a question link's preview card (`/q/<slug>/card.png`). Without it, crawlers get the static image. */
  renderQuestion?: (model: QuestionCardModel) => Promise<Uint8Array<ArrayBuffer>>;
};

const CRAWLER = /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|discord|slack|linkedinbot|embedly|pinterestbot|vkshare|skypeuripreview|iframely|preview|metainspector|mastodon|bluesky|cardyb|snapchat-crawler|outbrain|quora|tumblr|google-inspectiontool|applebot/i;

const sortedQuery = (q: string): string => {
  const p = new URLSearchParams(q);
  p.sort();
  return p.toString();
};

export const isCrawler = (ua: string | null): boolean => !!ua && CRAWLER.test(ua);

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type Parsed =
  | { ok: false }
  | { ok: true; day: string; vs: number | null; timeMs: number | null; model: ShareModel | null; query: URLSearchParams };

/** Bump when the rendered card changes; old image URLs then 301 to the new canonical one. */
export const CARD_VERSION = '1';

/** Validates a share query with the app's own challenge parser, then rebuilds the share model. */
export async function parseShare(search: string, deps: Pick<ShareDeps, 'today' | 'season' | 'dayExists'>): Promise<Parsed> {
  if (search.length > 300) return { ok: false };
  let params: URLSearchParams;
  try { params = new URLSearchParams(search); } catch { return { ok: false }; }
  const day = params.get('day') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false };
  const today = deps.today();
  const playable = playableDays([day], today, deps.season);
  const published = playable.length === 1 && await deps.dayExists(day) ? [day] : [];
  // The image query carries whole seconds (`s`); the link carries milliseconds (`time`).
  const secs = params.get('s');
  const search2 = new URLSearchParams(params);
  if (secs !== null && !params.has('time')) {
    if (/^\d{1,3}$/.test(secs) && Number(secs) <= 120) search2.set('time', String(Number(secs) * 1000));
    search2.delete('s');
  }
  // Image queries leave out the link version; their rounds are always version 2.
  if (search2.has('r') && !search2.has('v')) search2.set('v', '2');
  const link = parseChallenge(search2.toString(), today, published);
  if (link.kind !== 'day') return { ok: false };
  const pub = publicNumber(day, deps.season, today);
  let model: ShareModel | null = null;
  if (link.vs !== null && link.rounds) {
    const g = params.get('g');
    model = buildShareModel({
      day,
      label: pub.label,
      dateLabel: formatDay(day),
      rounds: decodeRounds(link.rounds, g !== null && g.length === 5 ? g : null, scoringRuleForDay(day)),
      timeMs: link.vsTime,
      // No context line: the image for a link must not depend on when it was first fetched.
    });
  }
  const query = new URLSearchParams();
  query.set('day', day);
  if (model) {
    query.set('vs', String(model.total));
    query.set('r', model.rounds.map((r) => r.points).join('.'));
    const g = params.get('g');
    if (g && model.rounds.every((r) => r.kind !== 'unknown')) query.set('g', g);
    if (model.timeMs !== null) query.set('s', String(Math.ceil(model.timeMs / 1000)));
  }
  // Only the fields above reach the card: a rematch token (`rv`, contract 4.3) or share-method tag never does,
  // so every rematch link shares one cached image and the token is never part of a rendered URL.
  // Render version: bump CARD_VERSION when the card's look changes, so year-long cached images refresh.
  query.set('cv', CARD_VERSION);
  return { ok: true, day, vs: link.vs, timeMs: link.vsTime, model, query };
}

function gameHref(search: string): string {
  // The existing in-app challenge link: same parameters, at the root.
  // `rv` rides along untouched: the app alone validates it and keeps it in the browser.
  const params = new URLSearchParams(search);
  params.delete('s');
  params.set('via', 'card');
  const q = params.toString();
  return q ? `/?${q}` : '/';
}

export function sharePage(opts: { origin: string; url: string; title: string; description: string; image: string; imageAlt: string; target: string; refresh: boolean; large: boolean; linkText?: string }): string {
  const { origin } = opts;
  const meta = [
    ['og:type', 'website'], ['og:site_name', 'Stat Window'], ['og:url', opts.url],
    ['og:title', opts.title], ['og:description', opts.description],
    ['og:image', opts.image], ['og:image:alt', opts.imageAlt],
    ...(opts.large ? [['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:type', 'image/png']] : []),
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'], ['twitter:title', opts.title],
    ['twitter:description', opts.description], ['twitter:image', opts.image], ['twitter:image:alt', opts.imageAlt],
  ];
  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escape(opts.title)}</title>`,
    `<meta name="description" content="${escape(opts.description)}">`,
    '<meta name="robots" content="noindex">',
    '<meta name="theme-color" content="#F7F4EE">',
    `<link rel="canonical" href="${escape(opts.url)}">`,
    ...meta.map(([k, v]) => `<meta property="${k}" content="${escape(v!)}">`),
    ...tw.map(([k, v]) => `<meta name="${k}" content="${escape(v!)}">`),
    `<link rel="icon" href="${origin}/favicon.svg" type="image/svg+xml">`,
    opts.refresh ? `<meta http-equiv="refresh" content="0; url=${escape(opts.target)}">` : '',
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F4EE;color:#132A47;font:600 18px/1.4 system-ui,sans-serif;text-align:center}a{color:#17365D}</style>',
    '</head><body>',
    `<main><p>${escape(opts.title)}</p><p><a href="${escape(opts.target)}">${escape(opts.linkText ?? 'Play the same five questions')}</a></p></main>`,
    '</body></html>',
  ].join('');
}

const GENERIC = {
  title: 'Stat Window · Daily NBA trivia and stats game',
  description: 'Five NBA stats every day. Set a range for each answer. A tighter hit scores more. Free to play, no account needed.',
  imageAlt: 'Stat Window: five real NBA numbers. Bracket your best guess.',
};

const QUESTION = {
  description: 'One NBA question. Guess the range and see how close you get, then play today’s five. Free, no account.',
  challenge: 'One NBA question, no timer. Beat the score, then play today’s five. Free, no account.',
};

/**
 * Bump when the question card's look changes; cached images are keyed by it, the slug and the
 * claimed score. v2 (V7): the personalised challenge card (`&s=<0-100>`).
 */
export const QUESTION_CARD_VERSION = '2';

/** The card for a question, or for a challenge of it with a claimed score. Bounded: 101 scores per live slug. */
export const questionCardPath = (slug: string, score: number | null = null): string =>
  `/q/${slug}/card.png?v=${QUESTION_CARD_VERSION}${score === null ? '' : `&${CLAIM_PARAM}=${score}`}`;

/**
 * A question link's preview metadata, as crawlers see it (also exported by the Social Content Studio).
 * With a claimed score (a question challenge, docs/V7-SPRINT.md 4.2) the title, image and alt are
 * personalised from that bounded integer alone; no other parameter ever reaches the metadata.
 */
export function questionPreview(promo: PromoQuestion, origin: string, score: number | null = null) {
  const card = score === null ? questionCardModel(promo.example.question) : questionResultCardModel(promo.example.question, { points: score, hit: null });
  return {
    url: `${origin}/q/${promo.slug}${score === null ? '' : `?${CLAIM_PARAM}=${score}`}`,
    title: score === null ? `${card.prompt} · Stat Window` : `${claimInvite(score)} ${card.prompt}`,
    description: score === null ? QUESTION.description : QUESTION.challenge,
    image: `${origin}${questionCardPath(promo.slug, score)}`,
    imageAlt: questionCardAlt(card),
    width: QUESTION_CARD_SIZE.width,
    height: QUESTION_CARD_SIZE.height,
  };
}

/**
 * A question link's preview image, `/q/<slug>/card.png?v=<version>` (rewritten here as
 * `?_k=qcard&slug=<slug>`). Only an allow-listed slug is ever rendered, from the spoiler-safe card
 * model (prompt, context, scale ends; never the answer). The canonical URL is the only one rendered,
 * so the CDN keeps one image per version and slug for a year; anything else is redirected to it
 * first. Unknown or malformed slugs, an exhausted render budget or a render failure get /og.png.
 */
async function handleQuestionCard(request: Request, url: URL, deps: ShareDeps): Promise<Response> {
  const fallback = () => new Response(null, { status: 302, headers: { Location: `${deps.origin}/og.png`, 'Cache-Control': 'no-store' } });
  const raw = url.searchParams.get('slug');
  const promo = promoBySlug(raw);
  // A link held from promotion (it prints an upcoming answer; promo.ts PROMO_HELD) gets no card yet.
  if (!promo || promoHeld(promo.slug, deps.today())) return fallback();
  // A challenge card is keyed by its claimed score; anything else about the score (a leading zero,
  // out of range, repeated) canonicalises to the plain card, and every other parameter is dropped.
  const score = parseQuestionClaim(url.search)?.score ?? null;
  const keys = [...url.searchParams.keys()].filter((k) => k !== '_k').sort().join(',');
  if (raw !== promo.slug || url.searchParams.get('v') !== QUESTION_CARD_VERSION || keys !== (score === null ? 'slug,v' : 's,slug,v')) {
    return new Response(null, { status: 301, headers: { Location: `${deps.origin}${questionCardPath(promo.slug, score)}`, 'Cache-Control': 'public, max-age=86400' } });
  }
  if (!deps.renderQuestion || (deps.allowRender && !deps.allowRender(`q:${promo.slug}${score === null ? '' : `:${score}`}`))) return fallback();
  try {
    const model = score === null ? questionCardModel(promo.example.question) : questionResultCardModel(promo.example.question, { points: score, hit: null });
    const png = await deps.renderQuestion(model);
    return new Response(request.method === 'HEAD' ? null : png, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return fallback();
  }
}

/**
 * A standalone question link, `/q/<slug>` (rewritten here as `?_k=q&slug=<slug>`). Crawlers get
 * the question as the preview title and its own card image, `/q/<slug>/card.png` (never the
 * answer, which only the app reveals); people are
 * refreshed into the app at `/?q=<slug>`. Attribution survives the hop: explicit `utm_*` tags are
 * forwarded, otherwise the inbound referrer's fixed channel (the same allow-list the app uses) is
 * added as `utm_source`, or `question` when there is none. Unknown slugs get the generic page.
 */
export function handleQuestion(request: Request, url: URL, origin: string, today?: string): Response {
  const raw = url.searchParams.get('slug');
  const promo = promoBySlug(raw);
  const crawler = isCrawler(request.headers.get('user-agent'));
  const target = new URLSearchParams();
  // An unknown slug of the right shape still goes to the app as ?q=, so it can say the link isn't
  // available and count the miss; anything else is dropped.
  const slug = promo?.slug ?? (raw && raw.length <= 60 && PROMO_SLUG.test(raw.trim().toLowerCase()) ? raw.trim().toLowerCase() : null);
  if (slug) target.set('q', slug);
  // A question challenge's claimed score (and how it was shared) rides along to the app, only for a
  // live question and only when well formed; the app shows it as the friend's unverified score.
  const claim = promo ? parseQuestionClaim(url.search) : null;
  if (claim) {
    target.set(CLAIM_PARAM, String(claim.score));
    if (claim.method) target.set(SHARE_METHOD_PARAM, claim.method);
  }
  for (const [k, v] of url.searchParams) if (/^utm_(source|medium|campaign|content)$/.test(k) && v.length <= 60) target.set(k, v);
  if (!target.has('utm_source')) {
    // In-app browsers often send no referrer; their user agent names the app (fixed channel only).
    const channel = referralChannel('', request.headers.get('referer') ?? '', request.headers.get('user-agent') ?? '');
    if (channel) target.set('utm_source', channel);
    else if (promo) target.set('utm_source', 'question');
  }
  const query = target.toString();
  const href = query ? `/?${query}` : '/';
  // A held link still works for people, but crawlers get the generic preview: its prompt or card
  // would print an upcoming answer (promo.ts PROMO_HELD).
  const preview = promo && !(today && promoHeld(promo.slug, today)) ? questionPreview(promo, origin, claim?.score ?? null) : null;
  const html = sharePage({
    origin,
    url: preview?.url ?? `${origin}/`,
    title: preview?.title ?? GENERIC.title,
    description: preview?.description ?? GENERIC.description,
    image: preview?.image ?? `${origin}/og.png`,
    imageAlt: preview?.imageAlt ?? GENERIC.imageAlt,
    target: href,
    refresh: !crawler,
    large: true,
    linkText: promo ? 'Play this question' : 'Play today’s game',
  });
  return new Response(request.method === 'HEAD' ? null : html, {
    status: promo ? 200 : 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // The refresh and its target depend on the user agent and referrer: never a shared CDN copy.
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function handleShare(request: Request, deps: ShareDeps): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  if (url.searchParams.get('_k') === 'q') return handleQuestion(request, url, deps.origin, deps.today());
  if (url.searchParams.get('_k') === 'qcard') return handleQuestionCard(request, url, deps);
  const card = url.pathname.endsWith('/card.png') || url.searchParams.get('_k') === 'card';
  url.searchParams.delete('_k');
  const search = url.searchParams.toString();
  const parsed = await parseShare(search, deps);
  const fallbackImage = `${deps.origin}/og.png`;

  if (card) {
    if (!parsed.ok || !parsed.model) return Response.redirect(fallbackImage, 302);
    const canonical = parsed.query.toString();
    // Order-insensitive, so a proxy or rewrite that reorders the query can't cause a redirect loop.
    if (sortedQuery(canonical) !== sortedQuery(search)) return new Response(null, { status: 301, headers: { Location: `${deps.origin}/c/card.png?${canonical}`, 'Cache-Control': 'public, max-age=86400' } });
    if (deps.allowRender && !deps.allowRender(canonical)) return new Response(null, { status: 302, headers: { Location: fallbackImage, 'Cache-Control': 'no-store' } });
    try {
      const png = await deps.render(parsed.model, 'og');
      return new Response(request.method === 'HEAD' ? null : png, {
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return Response.redirect(fallbackImage, 302);
    }
  }

  const crawler = isCrawler(request.headers.get('user-agent'));
  const page = (o: Omit<Parameters<typeof sharePage>[0], 'origin' | 'refresh'>, maxAge: number) =>
    new Response(request.method === 'HEAD' ? null : sharePage({ ...o, origin: deps.origin, refresh: !crawler }), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        // The CDN keeps one copy per user-agent class: crawlers get no refresh, people do.
        'Cache-Control': `public, max-age=0, s-maxage=${maxAge}`,
        Vary: 'User-Agent',
      },
    });

  if (!parsed.ok) {
    // A link with a day the game can't open (future, retired beta, unpublished, malformed) still
    // goes to the game, which says why and counts the arrival. Anything else goes home.
    const params = new URLSearchParams(search);
    const target = search.length <= 300 && params.getAll('day').length === 1 ? gameHref(search) : '/';
    return page({ url: `${deps.origin}/`, title: GENERIC.title, description: GENERIC.description, image: fallbackImage, imageAlt: GENERIC.imageAlt, target, large: true }, 300);
  }
  const target = gameHref(search);
  const self = `${deps.origin}/c?${new URLSearchParams(search).toString()}`;
  if (!parsed.model) {
    const pub = publicNumber(parsed.day, deps.season, deps.today());
    const title = parsed.vs !== null && parsed.vs > 0 ? previewTitle({ total: parsed.vs, untimed: false, label: pub.label }) : `Play Stat Window ${pub.label}`;
    return page({ url: self, title, description: PREVIEW_DESCRIPTION, image: fallbackImage, imageAlt: GENERIC.imageAlt, target, large: true }, 3600);
  }
  const m = parsed.model;
  const stats = statLine(m);
  return page({
    url: self,
    title: previewTitle(m),
    description: PREVIEW_DESCRIPTION,
    image: `${deps.origin}/c/card.png?${parsed.query.toString()}`,
    imageAlt: `Stat Window ${m.label} scorecard: ${m.total} of 500${stats ? `, ${stats}` : ''}. “${m.headline}” ${m.closer}`,
    target,
    large: true,
  }, 86400);
}

/** A per-instance sliding budget: at most `perMinute` new renders a minute. */
export function renderBudget(perMinute: number, now: () => number = Date.now): (key: string) => boolean {
  let windowStart = now();
  let count = 0;
  return () => {
    const t = now();
    if (t - windowStart >= 60_000) { windowStart = t; count = 0; }
    count++;
    return count <= perMinute;
  };
}
