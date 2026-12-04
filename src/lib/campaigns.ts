/**
 * Campaign attribution (Growth & Distribution V2, workstream E owns this file).
 *
 * Shared interface, fixed before concurrent work: a campaign is an allow-listed, bounded id
 * carried in `utm_campaign` (lowercase letters, digits and hyphens, at most 40 characters).
 * Only ids in CAMPAIGNS are ever sent to analytics; anything else counts as `other`, so a
 * hand-typed or hostile tag can never create a new analytics path. Never put personal data,
 * handles of private people, or free text in an id.
 */
export type Campaign = {
  /** Public, permanent id used in `utm_campaign`. */
  readonly id: string;
  /** Short internal note (never sent anywhere). */
  readonly note: string;
};

export const CAMPAIGN_ID = /^[a-z0-9]+(?:-[a-z0-9]+){0,6}$/;

export const CAMPAIGNS: readonly Campaign[] = [];

/** The allow-listed campaign id in a query string, `other` for an unknown well-formed or malformed tag, or null when there is none. */
export function campaignOf(search: string): string | null {
  const raw = new URLSearchParams(search).get('utm_campaign');
  if (raw === null) return null;
  const id = raw.trim().toLowerCase();
  return CAMPAIGNS.some((c) => c.id === id) ? id : 'other';
}
