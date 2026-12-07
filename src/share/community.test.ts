import { describe, expect, it } from 'vitest';
import { parseChallenge } from '../engine/challenge';
import { campaignOf } from '../lib/campaigns';
import { referralChannel } from '../lib/referral';
import { dailyInvite, weeklyInvite } from './community';

describe('community invitations', () => {
  it('names one daily game and keeps opening that same date without a score claim', () => {
    const day = '2026-12-14';
    const invite = dailyInvite({ day, label: 'Game 17', theme: 'Playoff scoring' });
    const { search } = new URL(invite.url);
    expect(invite.text).toContain('Stat Window Game 17 · Playoff scoring');
    expect(invite.text).toContain('Five NBA questions, 500 points');
    expect(invite.text.endsWith(invite.url)).toBe(true);
    expect(parseChallenge(search, day, [day])).toEqual({ kind: 'day', day, vs: null, vsTime: null });
    expect(parseChallenge(search, '2026-12-15', [day])).toEqual({ kind: 'day', day, vs: null, vsTime: null });
    expect(parseChallenge(search, '2026-12-13', [day])).toEqual({ kind: 'future' });
    expect(referralChannel(search, '')).toBe('groupchat');
    expect(campaignOf(search)).toBe('groupchat-1');
  });

  it('leaves an unthemed daily readable and gives creators their existing attributed link', () => {
    const invite = dailyInvite({ day: '2026-12-06', label: 'Game 9' }, { channel: 'creator', campaign: 'creator-1' });
    expect(invite.text.split('\n')[0]).toBe('Stat Window Game 9');
    const { search } = new URL(invite.url);
    expect(referralChannel(search, '')).toBe('creator');
    expect(campaignOf(search)).toBe('creator-1');
  });

  it('uses one stable play link across weekly rollovers', () => {
    const invite = weeklyInvite();
    const { search, pathname, searchParams } = new URL(invite.url);
    expect(pathname).toBe('/');
    expect([...searchParams.keys()]).toEqual(['utm_source', 'utm_campaign']);
    expect(parseChallenge(search, '2026-12-14', ['2026-12-14'])).toEqual({ kind: 'none' });
    expect(invite.text).toContain('Compare scores from the same dates');
    expect(invite.text).toContain('Monday (Eastern)');
  });
});
