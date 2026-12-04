import { CORE_INTRO, type TeachingExample } from './teaching';

/**
 * The home page's warm-up question, kept apart from the question-link inventory
 * (src/content/promo.ts) so the home never downloads it: App.tsx loads that inventory
 * only for a /q/<slug> arrival. It is the first published question link, and
 * home-warmup.test.ts holds the two to the same question.
 */
export const HOME_WARMUP: TeachingExample = CORE_INTRO;
