/**
 * Lets `node --experimental-strip-types` run the app's TypeScript sources, whose imports leave
 * out the `.ts` extension (Vite resolves them; Node does not). Loaded with `--import`.
 */
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if ((specifier.startsWith('.') || specifier.startsWith('/')) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
        for (const ext of ['.ts', '.tsx', '/index.ts']) {
          try { return next(specifier + ext, context); } catch { /* try the next */ }
        }
      }
      throw err;
    }
  },
});
