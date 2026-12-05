/**
 * Social Content Studio: the pure part. Turns each promo question (src/content/promo.ts) into
 * everything a post needs: the canonical /q link, tagged per-channel links, the preview the link
 * unfurls to, the publishing metadata and its verification record. Never the answer, note, reveal
 * or source quote, so an export can be pasted into a caption tool without spoiling anything.
 * docs/SOCIAL-STUDIO.md has the workflow; cli.ts is the command line around it.
 */
import { PROMO_HELD, PROMO_QUESTIONS, promoBySlug, promoHeld, type PromoQuestion } from '../../src/content/promo.ts';
import { puzzleDay } from '../../src/engine/daily.ts';
import { CAMPAIGN_ID, CAMPAIGNS, type Campaign } from '../../src/lib/campaigns.ts';
import { REFERRAL_CHANNELS, type ReferralChannel } from '../../src/lib/referral.ts';
import { CANONICAL_ORIGIN } from '../../src/lib/site.ts';
import { questionPreview } from '../../server/share.ts';

/** The channels a question post goes out on, each a fixed referral channel the app already counts. */
export const SOCIAL_CHANNELS = ['x', 'threads', 'bluesky', 'reddit', 'facebook', 'video', 'groupchat', 'email', 'creator'] as const satisfies readonly ReferralChannel[];
export type SocialChannel = typeof SOCIAL_CHANNELS[number];

export const canonicalUrl = (slug: string): string => `${CANONICAL_ORIGIN}/q/${slug}`;

function checkCampaign(campaign: string | undefined, campaigns: readonly Campaign[]): string[] {
  if (campaign === undefined) return [];
  if (campaign.length > 40 || !CAMPAIGN_ID.test(campaign)) {
    throw new Error(`Campaign "${campaign}" must be lowercase letters, digits and single hyphens (at most 7 parts, 40 characters).`);
  }
  return campaigns.some((c) => c.id === campaign) ? [] : [`Campaign "${campaign}" is not in CAMPAIGNS (src/lib/campaigns.ts), so analytics will count it as "other".`];
}

/** A /q link tagged for one channel (utm_source) and optionally one campaign (utm_campaign). */
export function campaignLink(slug: string, opts: { channel: string; campaign?: string | undefined }, campaigns: readonly Campaign[]): { url: string; warnings: string[] } {
  const promo = promoBySlug(slug);
  if (!promo || promo.slug !== slug) throw new Error(`Unknown slug "${slug}". Run \`npm run -s social -- list\` for the live ones.`);
  if (!(REFERRAL_CHANNELS as readonly string[]).includes(opts.channel)) {
    throw new Error(`Unknown channel "${opts.channel}". Use one of: ${REFERRAL_CHANNELS.join(', ')}.`);
  }
  const warnings = checkCampaign(opts.campaign, campaigns);
  const params = new URLSearchParams({ utm_source: opts.channel });
  if (opts.campaign !== undefined) params.set('utm_campaign', opts.campaign);
  return { url: `${canonicalUrl(promo.slug)}?${params}`, warnings };
}

/**
 * Fixed platform-by-placement campaign ids (src/lib/campaigns.ts) and the referral channel each
 * one implies, so `--placement` always sets utm_source and utm_campaign consistently. Per-post
 * identity is the question slug. The seo-* ids are for the static SEO pages, not posts.
 */
export const PLACEMENTS = {
  'ig-bio': 'video', 'ig-story': 'video', 'tt-bio': 'video', 'yt-short': 'video',
  'x-post': 'x', 'x-reply': 'x', 'threads-post': 'threads', 'bsky-post': 'bluesky',
  'reddit-post': 'reddit', 'reddit-comment': 'reddit', dm: 'groupchat',
} as const satisfies Record<string, SocialChannel>;
export type PlacementId = keyof typeof PLACEMENTS;

export function isPlacement(id: string): id is PlacementId {
  return Object.prototype.hasOwnProperty.call(PLACEMENTS, id);
}

/** The /q link for one placement: utm_source is the placement's channel, utm_campaign the placement id. */
export function placementLink(slug: string, placement: string, campaigns: readonly Campaign[]): string {
  if (!isPlacement(placement)) throw new Error(`Unknown placement "${placement}". Use one of: ${Object.keys(PLACEMENTS).join(', ')}.`);
  if (!campaigns.some((c) => c.id === placement)) throw new Error(`Placement "${placement}" is not in CAMPAIGNS (src/lib/campaigns.ts).`);
  return campaignLink(slug, { channel: PLACEMENTS[placement], campaign: placement }, campaigns).url;
}

export type StudioEntry = {
  slug: string;
  url: string;
  prompt: string;
  context: string;
  format: string | null;
  hook: string | null;
  topics: readonly string[];
  players: readonly string[];
  teams: readonly string[];
  subjects: readonly string[];
  /** A live question to send viewers to when a post already reveals this one's answer. */
  related: { slug: string; url: string } | null;
  preview: { title: string; description: string; image: string; imageAlt: string; width: number; height: number };
  /** Absolute path of the rendered card, when `cards` ran. */
  previewFile: string | null;
  /** Set while the question is held from promotion (it prints an upcoming answer): don't post it before this day. */
  heldUntil: string | null;
  links: Record<SocialChannel, string>;
  /** One link per fixed placement id (utm_source = its channel, utm_campaign = the id). Added in V6; version 1 readers can ignore it. */
  placements: Record<PlacementId, string>;
  verification: { status: 'verified' | 'unverified'; on: string | null; by: string | null; sources: { name: string; url: string }[] };
  warnings: string[];
};

/** `today` is the Eastern puzzle day (YYYY-MM-DD) holds are checked against; default now. */
export type StudioOptions = { campaign?: string | undefined; campaigns: readonly Campaign[]; cardsDir?: string | undefined; today?: string | undefined };

export function studioEntry(p: PromoQuestion, opts: StudioOptions): StudioEntry {
  const q = p.example.question;
  const warnings: string[] = [];
  const today = opts.today ?? puzzleDay(new Date());
  const heldUntil = promoHeld(p.slug, today) ? PROMO_HELD[p.slug]! : null;
  if (heldUntil) warnings.push(`held from promotion until ${heldUntil}: it prints an upcoming official answer (src/content/promo.ts PROMO_HELD)`);
  let related: StudioEntry['related'] = null;
  if (p.related !== undefined) {
    if (p.related === p.slug) warnings.push(`related slug "${p.related}" points at itself`);
    else if (promoBySlug(p.related)?.slug !== p.related) warnings.push(`related slug "${p.related}" is not a live question`);
    else related = { slug: p.related, url: canonicalUrl(p.related) };
  }
  const { url: _url, ...preview } = questionPreview(p, CANONICAL_ORIGIN);
  const links = Object.fromEntries(SOCIAL_CHANNELS.map((channel) => [channel, campaignLink(p.slug, { channel, campaign: opts.campaign }, opts.campaigns).url])) as Record<SocialChannel, string>;
  return {
    slug: p.slug,
    url: canonicalUrl(p.slug),
    prompt: q.prompt,
    context: q.context,
    format: q.meta?.format ?? null,
    hook: p.hook ?? null,
    topics: p.topics ?? [],
    players: p.players ?? [],
    teams: p.teams ?? [],
    subjects: q.meta?.subjects ?? [],
    related,
    preview,
    heldUntil,
    previewFile: opts.cardsDir ? `${opts.cardsDir.replace(/\/+$/, '')}/${p.slug}.png` : null,
    links,
    placements: Object.fromEntries(Object.keys(PLACEMENTS).map((id) => [id, placementLink(p.slug, id, CAMPAIGNS)])) as Record<PlacementId, string>,
    verification: {
      status: q.verified && q.source.url ? 'verified' : 'unverified',
      on: q.verified?.on ?? null,
      by: q.verified?.by ?? null,
      sources: [{ name: q.source.name, url: q.source.url }],
    },
    warnings,
  };
}

export function studioExport(promos: readonly PromoQuestion[] = PROMO_QUESTIONS, opts: StudioOptions) {
  return {
    version: 1 as const,
    origin: CANONICAL_ORIGIN,
    campaign: opts.campaign ?? null,
    campaignWarnings: checkCampaign(opts.campaign, opts.campaigns),
    channels: [...SOCIAL_CHANNELS],
    // Held questions are left out of the export so nothing schedules them early (see `held`).
    questions: promos.filter((p) => !promoHeld(p.slug, opts.today ?? puzzleDay(new Date()))).map((p) => studioEntry(p, opts)),
    held: promos.filter((p) => promoHeld(p.slug, opts.today ?? puzzleDay(new Date()))).map((p) => ({ slug: p.slug, until: PROMO_HELD[p.slug]! })),
  };
}

export type Args = { command: string; positional: string[]; flags: Record<string, string | true> };

/** `cmd a b --flag value --bool --k=v`. A flag followed by another flag or nothing is boolean. */
export function parseArgs(argv: readonly string[]): Args {
  const [command = 'help', ...rest] = argv;
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const eq = a.indexOf('=');
    if (eq > 0) { flags[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const next = rest[i + 1];
    if (next !== undefined && !next.startsWith('--')) { flags[a.slice(2)] = next; i++; }
    else flags[a.slice(2)] = true;
  }
  return { command, positional, flags };
}
