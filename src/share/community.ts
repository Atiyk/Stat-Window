import { challengeUrl } from '../engine/challenge';
import { MAX_TOTAL } from '../engine/summary';
import type { ReferralChannel } from '../lib/referral';
import { CANONICAL_ORIGIN, CANONICAL_URL } from '../lib/site';

type Audience = { channel: ReferralChannel; campaign?: string | undefined };
type Daily = { day: string; label: string; theme?: string | undefined };
const GROUP_CHAT: Audience = { channel: 'groupchat', campaign: 'groupchat-1' };

function tagged(url: string, audience: Audience): string {
  const link = new URL(url);
  link.searchParams.set('utm_source', audience.channel);
  if (audience.campaign) link.searchParams.set('utm_campaign', audience.campaign);
  return link.href;
}

/** A copy about one game always opens that same game, even after midnight Eastern. */
export function dailyInvite({ day, label, theme }: Daily, audience = GROUP_CHAT) {
  const url = tagged(challengeUrl(CANONICAL_ORIGIN, day), audience);
  const title = `Stat Window ${label}${theme ? ` · ${theme}` : ''}`;
  const action = audience.channel === 'groupchat' ? 'drop your score in the chat' : 'share your score';
  return { url, text: `${title}\nFive NBA questions, ${MAX_TOTAL} points. Play the daily and ${action}.\n${url}` };
}

/** One link stays useful every week. Compare the same dates using the week cards. */
export function weeklyInvite(audience = GROUP_CHAT) {
  const url = tagged(CANONICAL_URL, audience);
  return {
    url,
    text: `Who knows ball this week? Play Stat Window each day, then share your Weekly Scoreboard after Sunday’s game. Compare scores from the same dates. A new week starts Monday (Eastern).\n${url}`,
  };
}
