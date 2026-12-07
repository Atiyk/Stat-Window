/**
 * Social Content Studio command line (docs/SOCIAL-STUDIO.md).
 *
 *   npm run -s social -- list
 *   npm run -s social -- check "<subject or text>" [--json] [--today YYYY-MM-DD]
 *   npm run -s social -- show <slug> [--campaign <id>] [--json]
 *   npm run -s social -- links <slug> [--channel <channel>] [--campaign <id> | --placement <id>]
 *   npm run -s social -- export --json [--out <file>] [--campaign <id>] [--cards <dir>]
 *   npm run -s social -- themes [--json]
 *   npm run -s social -- community daily|weekly|question [slug] [--channel <channel>] [--campaign <id>] [--json]
 *   npm run -s social -- cards --out <dir> [--slug <slug>]
 *
 * `-s` keeps npm's banner off stdout, so `--json` output parses.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROMO_HELD, PROMO_QUESTIONS, promoHeld, type PromoQuestion } from '../../src/content/promo.ts';
import { puzzleDay } from '../../src/engine/daily.ts';
import { challengeUrl } from '../../src/engine/challenge.ts';
import { LAUNCH_DAY } from '../../src/engine/launch-config.ts';
import { publicNumber } from '../../src/engine/season.ts';
import { dailyTheme, publicThemeEntries } from '../../src/content/themes.ts';

/** Questions that may be posted today (held ones print an upcoming answer; promo.ts PROMO_HELD). */
const promotable = () => PROMO_QUESTIONS.filter((p) => !promoHeld(p.slug, puzzleDay(new Date())));
import { CAMPAIGNS } from '../../src/lib/campaigns.ts';
import { REFERRAL_CHANNELS, type ReferralChannel } from '../../src/lib/referral.ts';
import { CANONICAL_ORIGIN } from '../../src/lib/site.ts';
import { dailyInvite, weeklyInvite } from '../../src/share/community.ts';
import { questionCardModel } from '../../src/share/question-card.ts';
import { checkSubject, type CheckDay } from './spoiler-check.ts';
import { campaignLink, isPlacement, parseArgs, PLACEMENTS, placementLink, type PlacementId, SOCIAL_CHANNELS, studioEntry, studioExport, type StudioEntry } from './studio.ts';

const HELP = `Social Content Studio: links, previews and metadata for question links (/q/<slug>).

  list                                   every live question: slug, format, verification, hook
  check "<subject or text>" [--json] [--today YYYY-MM-DD]
                                         spoiler gate: does the subject touch an upcoming official day?
                                         prints a count, the last day and a rule (never a prompt or answer);
                                         exit 2 on a match, 0 when clear; suggests related live links
  show <slug> [--campaign id | --placement id] [--json]
                                         one question in full
  links <slug> [--channel c] [--campaign id]
                                         tagged link for one channel, or for every social channel
  links <slug> --placement id            one link for a fixed placement (sets channel and campaign)
  export --json [--out file] [--campaign id] [--cards dir]
                                         everything, as JSON (stdout unless --out); --cards also renders previews
  themes [--json]                        confirmed daily theme titles and safe posting copy
  community daily|weekly|question [slug] [--channel c] [--campaign id] [--json]
                                         copy and an attributed link for your group, newsletter or creator challenge
  cards --out dir [--slug slug]          render 1200x630 preview PNGs, one per question

Channels: ${SOCIAL_CHANNELS.join(', ')} (any fixed referral channel is accepted by links).
Placements: ${Object.entries(PLACEMENTS).map(([id, c]) => `${id} (${c})`).join(', ')}.
Campaign ids: lowercase words and hyphens; ids not in src/lib/campaigns.ts count as "other".
Run it as \`npm run -s social -- …\`: without -s, npm prints a banner on stdout and --json no longer parses.`;

const DAYS_DIR = new URL('../../content/days/', import.meta.url);
const SEASON = { launchDay: LAUNCH_DAY };
const DEFAULT_COMMUNITY_CAMPAIGN: Partial<Record<ReferralChannel, string>> = {
  groupchat: 'groupchat-1',
  creator: 'creator-1',
  email: 'newsletter-1',
};
/** Official day files (read only for the spoiler gate; nothing from them is printed). */
const loadDays = (): CheckDay[] => readdirSync(DAYS_DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(new URL(f, DAYS_DIR), 'utf8')) as CheckDay);

const str = (v: string | true | undefined): string | undefined => (typeof v === 'string' ? v : undefined);

function warn(lines: readonly string[]): void {
  for (const l of lines) process.stderr.write(`warning: ${l}\n`);
}

function find(slug: string | undefined): PromoQuestion {
  const p = PROMO_QUESTIONS.find((q) => q.slug === slug);
  if (!p) throw new Error(`Unknown slug "${slug ?? ''}". Run \`npm run -s social -- list\` for the live ones.`);
  return p;
}

async function renderCards(dir: string, promos: readonly PromoQuestion[]): Promise<string[]> {
  const { renderQuestionCardPng } = await import('../../server/question-card-render.ts');
  mkdirSync(dir, { recursive: true });
  const files: string[] = [];
  for (const p of promos) {
    const file = resolve(dir, `${p.slug}.png`);
    writeFileSync(file, await renderQuestionCardPng(questionCardModel(p.example.question)));
    files.push(file);
  }
  return files;
}

function describe(e: StudioEntry): string {
  const list = (xs: readonly string[]) => (xs.length ? xs.join(', ') : '(none)');
  return [
    `${e.slug}`,
    `  url          ${e.url}`,
    `  prompt       ${e.prompt}`,
    `  context      ${e.context}`,
    `  format       ${e.format ?? '(none)'}`,
    `  hook         ${e.hook ?? '(none)'}`,
    `  topics       ${list(e.topics)}`,
    `  players      ${list(e.players)}`,
    `  teams        ${list(e.teams)}`,
    `  related      ${e.related ? `${e.related.slug}  ${e.related.url}` : '(none)'}`,
    `  verification ${e.verification.status}${e.verification.on ? ` on ${e.verification.on} by ${e.verification.by}` : ''}`,
    ...e.verification.sources.map((s) => `  source       ${s.name}  ${s.url}`),
    `  preview      ${e.preview.title}`,
    `               ${e.preview.description}`,
    `  image        ${e.preview.image}  (${e.preview.width}x${e.preview.height})`,
    `  image alt    ${e.preview.imageAlt}`,
    '  links',
    ...Object.entries(e.links).map(([c, u]) => `    ${c.padEnd(10)} ${u}`),
  ].join('\n');
}

async function main(argv: readonly string[]): Promise<void> {
  const { command, positional, flags } = parseArgs(argv);
  const campaign = str(flags.campaign);
  if (flags.campaign === true) throw new Error('--campaign needs an id');
  const placement = str(flags.placement);
  if (flags.placement === true) throw new Error(`--placement needs an id: ${Object.keys(PLACEMENTS).join(', ')}`);
  if (placement !== undefined) {
    if (!isPlacement(placement)) throw new Error(`Unknown placement "${placement}". Use one of: ${Object.keys(PLACEMENTS).join(', ')}.`);
    if (campaign !== undefined) throw new Error('--placement sets the campaign itself: drop --campaign.');
    const channel = str(flags.channel);
    if (channel !== undefined && channel !== PLACEMENTS[placement]) throw new Error(`--placement ${placement} posts on channel "${PLACEMENTS[placement]}", not "${channel}": drop --channel.`);
  }
  switch (command) {
    case 'themes': {
      const today = puzzleDay(new Date());
      const rows = publicThemeEntries().map(({ day, theme }) => {
        const { display, number } = publicNumber(day, SEASON, today);
        return { day, number, theme, url: challengeUrl(CANONICAL_ORIGIN, day), hook: `Stat Window ${display} · ${theme}` };
      });
      if (flags.json) console.log(JSON.stringify(rows, null, 2));
      else for (const { day, hook, url } of rows) console.log(`${day}  ${hook}  ${url}`);
      return;
    }
    case 'community': {
      const [kind, slug] = positional;
      if (kind !== 'daily' && kind !== 'weekly' && kind !== 'question') {
        throw new Error('community needs daily, weekly or question <slug>');
      }
      if (flags.channel === true) throw new Error('--channel needs a channel name');
      const channelName = placement ? PLACEMENTS[placement as PlacementId] : str(flags.channel) ?? (kind === 'question' ? 'creator' : 'groupchat');
      const channel = REFERRAL_CHANNELS.find((c) => c === channelName);
      if (!channel) throw new Error(`Unknown channel "${channelName}". Use one of: ${REFERRAL_CHANNELS.join(', ')}.`);
      const tag = placement ?? campaign ?? DEFAULT_COMMUNITY_CAMPAIGN[channel];
      if (tag && !CAMPAIGNS.some(({ id }) => id === tag)) throw new Error(`Unknown campaign "${tag}". Choose an id in src/lib/campaigns.ts.`);
      const audience = { channel, campaign: tag };
      const today = puzzleDay(new Date());
      let invite;
      if (kind === 'weekly') {
        invite = weeklyInvite(audience);
      } else if (kind === 'daily') {
        if (!existsSync(new URL(`${today}.json`, DAYS_DIR))) throw new Error(`No daily game is scheduled for ${today} Eastern.`);
        invite = dailyInvite({ day: today, label: publicNumber(today, SEASON, today).display, theme: dailyTheme(today) }, audience);
      } else {
        const promo = find(slug);
        if (promoHeld(promo.slug, today)) throw new Error(`${promo.slug} is held from promotion until ${PROMO_HELD[promo.slug]}.`);
        const { url } = campaignLink(promo.slug, audience, CAMPAIGNS);
        invite = { url, text: `One NBA question from Stat Window. Play it and share your score.\n${url}` };
      }
      console.log(flags.json ? JSON.stringify(invite, null, 2) : invite.text);
      return;
    }
    case 'check': {
      const text = positional.join(' ').trim();
      if (!text) throw new Error('check needs a subject or text, e.g. check "Kobe 81"');
      const today = str(flags.today) ?? puzzleDay(new Date());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error('--today needs YYYY-MM-DD');
      const r = checkSubject(text, { days: loadDays(), today, promos: PROMO_QUESTIONS });
      if (flags.json) console.log(JSON.stringify(r, null, 2));
      else {
        console.log(r.clear
          ? 'Clear: no upcoming official day touches this subject.'
          : `Spoiler risk: ${r.upcoming} upcoming official day${r.upcoming === 1 ? '' : 's'} touch${r.upcoming === 1 ? 'es' : ''} this subject (the last on ${r.lastAffected}).\nRule: ${r.rule}`);
        if (r.matched.length) console.log(`Matched: ${r.matched.map((m) => `${m.token} (${m.kind.replace('-', ' ')}, ${m.days} day${m.days === 1 ? '' : 's'})`).join(', ')}`);
        if (r.weak) console.log(`Weak only (a common first name or a number alone, not gated): ${r.weak} upcoming day${r.weak === 1 ? '' : 's'}.`);
        if (r.related.length) {
          console.log('\nRelated live questions:');
          for (const x of r.related) console.log(`  ${x.slug}  ${x.url}`);
        }
      }
      if (!r.clear) process.exitCode = 2;
      return;
    }
    case 'list': {
      const rows = PROMO_QUESTIONS.map((p) => studioEntry(p, { campaigns: CAMPAIGNS }));
      const w = Math.max(...rows.map((r) => r.slug.length));
      for (const r of rows) {
        console.log(`${r.slug.padEnd(w)}  ${(r.format ?? '-').padEnd(13)}  ${r.verification.status.padEnd(10)}  ${r.hook ?? r.prompt}${r.related ? `  -> ${r.related.slug}` : ''}`);
        warn(r.warnings.map((x) => `${r.slug}: ${x}`));
      }
      console.log(`\n${rows.length} live question${rows.length === 1 ? '' : 's'}.`);
      return;
    }
    case 'show': {
      const e = studioEntry(find(positional[0]), { campaign, campaigns: CAMPAIGNS });
      warn(e.warnings);
      if (campaign) warn(campaignLink(e.slug, { channel: 'x', campaign }, CAMPAIGNS).warnings);
      const chosen = placement ? { id: placement, channel: PLACEMENTS[placement as PlacementId], url: placementLink(e.slug, placement, CAMPAIGNS) } : null;
      if (flags.json) console.log(JSON.stringify(chosen ? { ...e, placement: chosen } : e, null, 2));
      else console.log(describe(e) + (chosen ? `\n  placement    ${chosen.id} (${chosen.channel})  ${chosen.url}` : ''));
      return;
    }
    case 'links': {
      const p = find(positional[0]);
      if (placement) { console.log(placementLink(p.slug, placement, CAMPAIGNS)); return; }
      const channel = str(flags.channel);
      if (flags.channel === true) throw new Error('--channel needs a channel name');
      const channels = channel ? [channel] : [...SOCIAL_CHANNELS];
      let warned = false;
      for (const c of channels) {
        const r = campaignLink(p.slug, { channel: c, campaign }, CAMPAIGNS);
        if (!warned) { warn(r.warnings); warned = true; }
        console.log(channel ? r.url : `${c.padEnd(10)} ${r.url}`);
      }
      return;
    }
    case 'export': {
      const cardsDir = str(flags.cards);
      if (cardsDir) await renderCards(cardsDir, promotable());
      const data = studioExport(PROMO_QUESTIONS, { campaign, campaigns: CAMPAIGNS, cardsDir: cardsDir ? resolve(cardsDir) : undefined });
      warn(data.campaignWarnings);
      warn(data.held.map((h) => `${h.slug}: held from promotion until ${h.until}, left out of the export`));
      for (const q of data.questions) warn(q.warnings.map((x) => `${q.slug}: ${x}`));
      const json = `${JSON.stringify(data, null, 2)}\n`;
      const out = str(flags.out);
      if (out) {
        writeFileSync(out, json);
        process.stderr.write(`Wrote ${data.questions.length} questions to ${out}\n`);
      } else process.stdout.write(json);
      return;
    }
    case 'cards': {
      const out = str(flags.out);
      if (!out) throw new Error('cards needs --out <dir>');
      const slug = str(flags.slug);
      if (slug && promoHeld(slug, puzzleDay(new Date()))) throw new Error(`${slug} is held from promotion until ${PROMO_HELD[slug]}: it prints an upcoming official answer.`);
      const files = await renderCards(out, slug ? [find(slug)] : promotable());
      for (const f of files) console.log(f);
      return;
    }
    case 'help':
    case '--help':
      console.log(HELP);
      return;
    default:
      throw new Error(`Unknown command "${command}".\n\n${HELP}`);
  }
}

main(process.argv.slice(2)).catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
