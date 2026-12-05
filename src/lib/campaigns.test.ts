import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_ID, CAMPAIGN_STEPS, CAMPAIGNS, campaignOf, campaignPaths, clearCampaignSession, initCampaignSession, MAX_CAMPAIGNS, readCampaignSession,
} from './campaigns';

describe('campaign ids', () => {
  it('seeds a few generic, well-formed, unique ids and no handles', () => {
    const ids = CAMPAIGNS.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['x-launch', 'reddit-nba', 'tiktok-1', 'instagram-1', 'creator-1', 'discord-1', 'directory-1']));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(CAMPAIGN_ID);
      expect(id.length).toBeLessThanOrEqual(40);
      expect(id).not.toBe('other');
      expect(id).not.toMatch(/@/);
    }
  });
  it('seeds fixed platform-by-placement ids and SEO page ids once, so a post needs no code edit', () => {
    const ids = CAMPAIGNS.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([
      'ig-bio', 'ig-story', 'tt-bio', 'yt-short', 'x-post', 'x-reply', 'threads-post', 'bsky-post', 'reddit-post', 'reddit-comment', 'dm',
      'seo-nba-trivia', 'seo-finals', 'seo-history', 'seo-stats', 'seo-how-to-play',
    ]));
    for (const id of ['ig-bio', 'tt-bio', 'x-post', 'dm', 'seo-finals']) expect(campaignOf(`?utm_campaign=${id}`)).toBe(id);
    expect(campaignOf('?utm_campaign=ig-reel-kobe-81')).toBe('other');
  });
  it('keeps the allow-list, and so the analytics path count, bounded', () => {
    expect(MAX_CAMPAIGNS).toBe(32);
    expect(CAMPAIGNS.length).toBeLessThanOrEqual(MAX_CAMPAIGNS);
    // At most (32 + other) x 3 = 99 campaign paths per cohort prefix.
    expect(campaignPaths().length).toBeLessThanOrEqual(99);
    // Every id plus `other`, times landing/start/complete, per cohort prefix.
    expect(campaignPaths()).toHaveLength((CAMPAIGNS.length + 1) * CAMPAIGN_STEPS.length);
    expect(campaignPaths()).toContain('/e/campaign/other/landing');
  });
  it('reads an allow-listed id, buckets unknown or malformed tags as other, and ignores a missing or blank tag', () => {
    expect(campaignOf('?utm_campaign=x-launch')).toBe('x-launch');
    expect(campaignOf('?utm_source=x&utm_campaign=%20X-Launch%20')).toBe('x-launch');
    expect(campaignOf('?utm_campaign=spring-sale')).toBe('other');
    for (const bad of ['user@example.com', '__proto__', 'constructor', '%3Cscript%3E', 'a'.repeat(80), 'x launch', '../x']) {
      expect(campaignOf('?utm_campaign=' + bad)).toBe('other');
    }
    expect(campaignOf('?utm_source=reddit')).toBeNull();
    expect(campaignOf('')).toBeNull();
    expect(campaignOf('?utm_campaign=')).toBeNull();
    expect(campaignOf('?utm_campaign=%20')).toBeNull();
  });
});

describe('tab-scoped campaign continuity (same rules as referral)', () => {
  const origin = 'https://www.statwindow.app';
  const day = '2026-12-04';
  const tomorrow = '2026-12-05';
  const makeStore = () => {
    const data = new Map<string, string>();
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  };
  it('lands once, then survives an untagged internal navigation and the /q hop target', () => {
    const store = makeStore();
    expect(initCampaignSession('s1', '?utm_source=x&utm_campaign=x-launch', '', origin, store, day)).toEqual({ campaign: 'x-launch', landing: true });
    expect([...store.data.values()]).toEqual([day + ':x-launch']);
    expect(initCampaignSession('s1', '', origin + '/how-to-play.html', origin, store, day)).toEqual({ campaign: 'x-launch', landing: false });
    expect(readCampaignSession('s1', day, store)).toBe('x-launch');
    expect(readCampaignSession('qa', day, store)).toBeNull();
    clearCampaignSession(store);
    expect(store.data.size).toBe(0);
    expect(readCampaignSession('s1', day, store)).toBeNull();
  });
  it('a new tagged arrival replaces the campaign; a new source without a campaign, or an external arrival, clears it', () => {
    const store = makeStore();
    const seed = () => initCampaignSession('s1', '?utm_campaign=x-launch', '', origin, store, day);
    seed();
    expect(initCampaignSession('s1', '?utm_campaign=reddit-nba', '', origin, store, day)).toEqual({ campaign: 'reddit-nba', landing: true });
    seed();
    expect(initCampaignSession('s1', '?utm_campaign=whatever', '', origin, store, day)).toEqual({ campaign: 'other', landing: true });
    seed();
    expect(initCampaignSession('s1', '?utm_source=reddit', '', origin, store, day).campaign).toBeNull();
    seed();
    expect(initCampaignSession('s1', '', 'https://unknown.example/', origin, store, day).campaign).toBeNull();
    seed();
    expect(initCampaignSession('qa', '', '', origin, store, day).campaign).toBeNull();
    expect(store.data.size).toBe(0);
  });
  it('does not count a tagged reload as a new landing, and never carries into the next Eastern day', () => {
    const store = makeStore();
    const tag = '?utm_campaign=tiktok-1';
    expect(initCampaignSession('s1', tag, '', origin, store, day)).toEqual({ campaign: 'tiktok-1', landing: true });
    expect(initCampaignSession('s1', tag, '', origin, store, day, true)).toEqual({ campaign: 'tiktok-1', landing: false });
    expect(readCampaignSession('s1', tomorrow, store)).toBeNull();
    expect(initCampaignSession('s1', tag, '', origin, store, tomorrow, true)).toEqual({ campaign: null, landing: false });
    expect(initCampaignSession('s1', tag, '', origin, store, tomorrow)).toEqual({ campaign: 'tiktok-1', landing: true });
  });
  it('rejects tampered or undated storage and works without storage', () => {
    const store = makeStore();
    for (const bad of [day + ':private-user-id', 'x-launch', '2026-12-03:x-launch']) {
      store.setItem('stat-window:campaign:s1', bad);
      expect(initCampaignSession('s1', '', '', origin, store, day).campaign).toBeNull();
    }
    expect(initCampaignSession('s1', '?utm_campaign=x-launch', '', origin, null, day)).toEqual({ campaign: 'x-launch', landing: true });
    expect(initCampaignSession('s1', '', '', origin, null, day).campaign).toBeNull();
  });
});
