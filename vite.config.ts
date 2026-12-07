import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { scoresApi } from './server/dev-plugin.ts';
import { activationIssue, assertLaunchEnv, LAUNCH_DAY, NOVEMBER_LAUNCH_ADVANCE } from './src/engine/launch-config.ts';
import { puzzleDay } from './src/engine/daily.ts';
import { LOGARITHMIC_SCORING_DAY, scoringDeploymentIssue } from './src/engine/scoring-config.ts';

// The launch day is committed; a leftover dashboard variable that disagrees fails the deploy.
assertLaunchEnv(process.env);

/** The rollout dates production serves, from its /launch.json; undefined when unreadable. */
async function deployedLaunchManifest(): Promise<{ launchDay: string | null; scoringDay: string | null } | undefined> {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'stat-window.vercel.app';
  try {
    const res = await fetch(`https://${host}/launch.json`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return undefined;
    const { launchDay, scoringDay = null } = (await res.json()) as { launchDay?: unknown; scoringDay?: unknown };
    if ((launchDay !== null && typeof launchDay !== 'string') || (scoringDay !== null && typeof scoringDay !== 'string')) return undefined;
    return { launchDay, scoringDay };
  } catch {
    return undefined;
  }
}

/**
 * /launch.json: the deployed launch day, so a tab that was opened before the deploy that
 * scheduled the season can notice at the midnight rollover and reload (src/App.tsx).
 */
const launchManifest = (): Plugin => ({
  name: 'stat-window-launch-manifest',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'launch.json', source: JSON.stringify({ launchDay: LAUNCH_DAY, scoringDay: LOGARITHMIC_SCORING_DAY }) });
  },
});

/** Change affected lazy chunk filenames so pre-cutover bundles trigger their existing reload fallback. */
const scoringChunkIdentity = (): Plugin => ({
  name: 'stat-window-scoring-chunk-identity',
  enforce: 'pre',
  apply: 'build',
  transform(source, id) {
    const day = /\/content\/days\/(\d{4}-\d{2}-\d{2})\.json$/.exec(id)?.[1];
    if (!day || LOGARITHMIC_SCORING_DAY === null || day < LOGARITHMIC_SCORING_DAY) return;
    return JSON.stringify({ ...JSON.parse(source), _scoringDay: LOGARITHMIC_SCORING_DAY });
  },
});

export default defineConfig(async ({ command }) => {
  // Vercel deploys main without waiting for CI, so the production build guards the
  // launch boundary itself (docs/LAUNCH.md): never switch the season on mid-day, and
  // never ship the launch preview switch.
  if (command === 'build' && process.env.VERCEL_ENV === 'production') {
    if (process.env.VITE_LAUNCH_PREVIEW) throw new Error('VITE_LAUNCH_PREVIEW is set in a production build; the launch preview is for non-production builds only.');
    const checkLaunch = LAUNCH_DAY !== null
      && (LAUNCH_DAY === NOVEMBER_LAUNCH_ADVANCE.to || LAUNCH_DAY <= puzzleDay(new Date()));
    if (process.env.LAUNCH_GUARD_ACK) console.warn(`LAUNCH_GUARD_ACK=${process.env.LAUNCH_GUARD_ACK} is set: delete it from the Vercel environment after this one deploy (docs/LAUNCH.md).`);
    if (checkLaunch || LOGARITHMIC_SCORING_DAY !== null) {
      const deployed = await deployedLaunchManifest();
      const now = new Date();
      const today = puzzleDay(now);
      const launchIssue = checkLaunch
        ? activationIssue({ launchDay: LAUNCH_DAY, deployed: deployed?.launchDay, today, now: now.getTime(), ack: process.env.LAUNCH_GUARD_ACK })
        : null;
      const issue = launchIssue ?? scoringDeploymentIssue(LOGARITHMIC_SCORING_DAY, deployed?.scoringDay, today);
      if (issue) throw new Error(issue);
    }
  }
  return {
    plugins: [react(), scoresApi(), launchManifest(), scoringChunkIdentity()],
    build: { target: 'es2022', sourcemap: false },
  };
});
