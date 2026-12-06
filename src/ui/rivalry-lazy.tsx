/**
 * Lazy seams for the rivalry UI (RivalryRecord.tsx pulls rivalry.ts and its schema). Nothing here
 * loads that code unless this browser has a rivalry record or a rematch link arrived.
 */
import { lazy, Suspense, type ComponentProps } from 'react';
import { hasRivalBook } from '../engine/rematch-link';

const loadRivalry = () => import('./RivalryRecord');
// Start fetching at boot when there is a record to show, so the home line rarely mounts late.
if (hasRivalBook()) void loadRivalry();

const LazyRivalryHome = lazy(() => loadRivalry().then((m) => ({ default: m.RivalryHome })));

/** Home's head-to-head lines; renders nothing (and loads nothing) without a stored record. */
export function RivalryHome(props: ComponentProps<typeof LazyRivalryHome>) {
  if (!hasRivalBook()) return null;
  return <Suspense fallback={null}><LazyRivalryHome {...props} /></Suspense>;
}

/** A rematch link arrived: file the friend's claimed score once the rivalry code loads. */
export function fileRematchArrival(search: string, link: { day: string; vs: number | null; vsTime: number | null }, today: string): void {
  void loadRivalry().then((m) => m.noteRematchArrival(search, link, today)).catch(() => { /* offline: the link still plays */ });
}
