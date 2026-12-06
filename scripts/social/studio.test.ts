import { describe, expect, it } from 'vitest';
import { PROMO_QUESTIONS, type PromoQuestion } from '../../src/content/promo';
import { REFERRAL_CHANNELS } from '../../src/lib/referral';
import { CAMPAIGNS } from '../../src/lib/campaigns';
import { campaignLink, canonicalUrl, parseArgs, PLACEMENTS, placementLink, SOCIAL_CHANNELS, studioEntry, studioExport } from './studio';

const blowout = PROMO_QUESTIONS.find((p) => p.slug === 'biggest-blowout')!;

describe('links', () => {
  it('gives the canonical question URL on the production host', () => {
    expect(canonicalUrl('biggest-blowout')).toBe('https://www.statwindow.app/q/biggest-blowout');
  });

  it('tags a channel link with a fixed channel and a well-formed campaign, warning when the campaign is not allow-listed', () => {
    const r = campaignLink('biggest-blowout', { channel: 'x', campaign: 'finals-week' }, []);
    expect(r.url).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=x&utm_campaign=finals-week');
    expect(r.warnings).toEqual(['Campaign "finals-week" is not in CAMPAIGNS (src/lib/campaigns.ts), so analytics will count it as "other".']);
    const known = campaignLink('biggest-blowout', { channel: 'x', campaign: 'finals-week' }, [{ id: 'finals-week', note: '' }]);
    expect(known.warnings).toEqual([]);
  });

  it('leaves the campaign out when none is given', () => {
    expect(campaignLink('biggest-blowout', { channel: 'reddit' }, []).url).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=reddit');
  });

  it('refuses a channel outside the fixed list, an alias, or a malformed campaign', () => {
    expect(() => campaignLink('biggest-blowout', { channel: 'myspace' }, [])).toThrow(/Unknown channel "myspace"/);
    expect(() => campaignLink('biggest-blowout', { channel: 'twitter' }, [])).toThrow(/Unknown channel "twitter"/);
    for (const bad of ['Finals Week', 'finals_week', 'a-b-c-d-e-f-g-h', 'x'.repeat(41), '-x']) {
      expect(() => campaignLink('biggest-blowout', { channel: 'x', campaign: bad }, [])).toThrow(/Campaign/);
    }
  });

  it('refuses an unknown slug', () => {
    expect(() => campaignLink('not-a-question', { channel: 'x' }, [])).toThrow(/Unknown slug/);
  });

  it('offers only social channels the app recognises', () => {
    for (const c of SOCIAL_CHANNELS) expect(REFERRAL_CHANNELS).toContain(c);
  });
});

describe('entry', () => {
  it('carries the publishing metadata, preview and per-channel links, and nothing that reveals the answer', () => {
    const e = studioEntry(blowout, { campaign: 'finals-week', campaigns: [] });
    expect(e.slug).toBe('biggest-blowout');
    expect(e.url).toBe('https://www.statwindow.app/q/biggest-blowout');
    expect(e.prompt).toBe(blowout.example.question.prompt);
    expect(e.preview).toEqual({
      title: `${blowout.example.question.prompt} · Stat Window`,
      description: expect.stringContaining('One NBA question'),
      image: 'https://www.statwindow.app/q/biggest-blowout/card.png?v=2',
      imageAlt: expect.stringContaining('Guess a range between 25 and 100 points'),
      width: 1200,
      height: 630,
    });
    expect(e.links.x).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=x&utm_campaign=finals-week');
    expect(Object.keys(e.links)).toEqual([...SOCIAL_CHANNELS]);
    expect(e.verification).toEqual({
      status: 'verified',
      on: blowout.example.question.verified!.on,
      by: blowout.example.question.verified!.by,
      sources: [{ name: blowout.example.question.source.name, url: blowout.example.question.source.url }],
    });
    expect(e.subjects).toEqual(['Memphis Grizzlies', 'Oklahoma City Thunder']);
    const json = JSON.stringify(e);
    expect(json).not.toContain(blowout.example.question.note);
    expect(json).not.toContain(blowout.example.question.source.quote);
    expect(json).not.toMatch(/\b73\b/);
  });

  it('passes through hook, topics, players, teams and a related slug, and resolves the related link', () => {
    const p: PromoQuestion = { ...blowout, hook: 'The biggest blowout ever.', topics: ['records'], players: [], teams: ['Memphis Grizzlies'], related: 'kobe-record-threes' };
    const e = studioEntry(p, { campaigns: [] });
    expect(e).toMatchObject({ hook: 'The biggest blowout ever.', topics: ['records'], players: [], teams: ['Memphis Grizzlies'] });
    expect(e.related).toEqual({ slug: 'kobe-record-threes', url: 'https://www.statwindow.app/q/kobe-record-threes' });
    expect(e.warnings).toEqual([]);
    expect(e.links.x).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=x');
  });

  it('defaults missing metadata and warns about a related slug that is not live or is itself', () => {
    const e = studioEntry({ slug: blowout.slug, example: blowout.example, related: 'gone-question' }, { campaigns: [] });
    expect(e).toMatchObject({ hook: null, topics: [], players: [], teams: [], related: null });
    expect(e.warnings).toEqual(['related slug "gone-question" is not a live question']);
    expect(studioEntry({ ...blowout, related: 'biggest-blowout' }, { campaigns: [] }).warnings).toEqual(['related slug "biggest-blowout" points at itself']);
  });

  it('marks a question without a verification record as unverified', () => {
    const { verified: _verified, ...q } = blowout.example.question;
    // The teaching type requires a record today; the export still says so plainly if one is ever missing.
    const e = studioEntry({ ...blowout, example: { ...blowout.example, question: q } } as unknown as PromoQuestion, { campaigns: [] });
    expect(e.verification.status).toBe('unverified');
  });
});

describe('export', () => {
  it('lists every promotable question once, in display order, with a schema version', () => {
    const x = studioExport(PROMO_QUESTIONS, { campaigns: [], today: '2026-12-30' });
    expect(x.version).toBe(1);
    expect(x.origin).toBe('https://www.statwindow.app');
    expect(x.channels).toEqual([...SOCIAL_CHANNELS]);
    expect(x.questions.map((q) => q.slug)).toEqual(PROMO_QUESTIONS.map((p) => p.slug));
  });

  it('leaves out questions held from promotion and says until when', () => {
    const x = studioExport(PROMO_QUESTIONS, { campaigns: [], today: '2026-12-05' });
    expect(x.questions.map((q) => q.slug)).not.toContain('dirk-perfect-free-throws');
    expect(x.questions.map((q) => q.slug)).not.toContain('lebron-kyrie-game-5');
    expect(x.held).toEqual([{ slug: 'lebron-kyrie-game-5', until: '2026-12-29' }, { slug: 'dirk-perfect-free-throws', until: '2026-12-09' }]);
    const e = studioEntry(PROMO_QUESTIONS.find((p) => p.slug === 'dirk-perfect-free-throws')!, { campaigns: [], today: '2026-12-05' });
    expect(e.heldUntil).toBe('2026-12-09');
    expect(e.warnings.join(' ')).toMatch(/held from promotion until 2026-12-09/);
    expect(studioExport(PROMO_QUESTIONS, { campaigns: [], today: '2026-12-09' }).held).toEqual([{ slug: 'lebron-kyrie-game-5', until: '2026-12-29' }]);
  });

  it('adds local preview files when cards are rendered', () => {
    const x = studioExport(PROMO_QUESTIONS, { campaigns: [], cardsDir: '/tmp/cards' });
    expect(x.questions[0]!.previewFile).toBe(`/tmp/cards/${PROMO_QUESTIONS[0]!.slug}.png`);
    expect(studioExport(PROMO_QUESTIONS, { campaigns: [] }).questions[0]!.previewFile).toBeNull();
  });
});

describe('arguments', () => {
  it('reads a command, positionals and --flag value pairs', () => {
    expect(parseArgs(['links', 'biggest-blowout', '--channel', 'x', '--campaign', 'finals-week'])).toEqual({ command: 'links', positional: ['biggest-blowout'], flags: { channel: 'x', campaign: 'finals-week' } });
    expect(parseArgs(['export', '--json', '--out', 'a.json'])).toEqual({ command: 'export', positional: [], flags: { json: true, out: 'a.json' } });
    expect(parseArgs(['cards', '--out=dir'])).toEqual({ command: 'cards', positional: [], flags: { out: 'dir' } });
    expect(parseArgs([])).toEqual({ command: 'help', positional: [], flags: {} });
  });
});

describe('placements', () => {
  it('maps every fixed placement id to one social channel and an allow-listed campaign', () => {
    expect(Object.keys(PLACEMENTS)).toEqual(['ig-bio', 'ig-story', 'tt-bio', 'yt-short', 'x-post', 'x-reply', 'threads-post', 'bsky-post', 'reddit-post', 'reddit-comment', 'dm']);
    for (const [id, channel] of Object.entries(PLACEMENTS)) {
      expect(SOCIAL_CHANNELS).toContain(channel);
      expect(CAMPAIGNS.map((c) => c.id)).toContain(id);
    }
    expect(PLACEMENTS['ig-bio']).toBe('video');
    expect(PLACEMENTS.dm).toBe('groupchat');
  });

  it('builds a link whose utm_source and utm_campaign agree, and refuses unknown ids', () => {
    expect(placementLink('biggest-blowout', 'ig-bio', CAMPAIGNS)).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=video&utm_campaign=ig-bio');
    expect(placementLink('biggest-blowout', 'reddit-comment', CAMPAIGNS)).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=reddit&utm_campaign=reddit-comment');
    expect(() => placementLink('biggest-blowout', 'ig-reel', CAMPAIGNS)).toThrow(/Unknown placement "ig-reel"/);
    expect(() => placementLink('biggest-blowout', 'seo-finals', CAMPAIGNS)).toThrow(/Unknown placement/);
    expect(() => placementLink('biggest-blowout', 'ig-bio', [])).toThrow(/not in CAMPAIGNS/);
  });

  it('adds a link per placement to every entry, without changing the channel links', () => {
    const e = studioEntry(blowout, { campaigns: [] });
    expect(Object.keys(e.placements)).toEqual(Object.keys(PLACEMENTS));
    expect(e.placements['x-reply']).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=x&utm_campaign=x-reply');
    expect(e.links.x).toBe('https://www.statwindow.app/q/biggest-blowout?utm_source=x');
  });
});
