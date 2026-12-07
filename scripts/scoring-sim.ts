/** Exact synthetic scenario enumeration. No player data, random seeds or external services. */
import { LOGARITHMIC_STRENGTH, potentialPoints } from '../src/engine/scoring.ts';

type Curve = { name: string; score: (steps: number, width: number) => number };
const rounded = (curve: (precision: number) => number) => (steps: number, width: number) =>
  width === 1 ? 100 : Math.min(99, Math.round(100 * curve((steps - width) / (steps - 1))));

const curves: Curve[] = [
  { name: 'quadratic', score: (max, width) => potentialPoints({ min: 0, max, step: 1 }, { lo: 0, hi: width }) },
  { name: 'linear', score: rounded((f) => f) },
  ...[1, 2, 3, 5].map((k) => ({ name: `log k=${k}`, score: rounded((f) => Math.log1p(k * f) / Math.log1p(k)) })),
  { name: 'square root', score: rounded(Math.sqrt) },
];

const skills = [
  { name: 'uninformed', error: null },
  { name: 'conservative', error: null, width: 0.75 },
  { name: 'casual', error: 0.14 },
  { name: 'strong', error: 0.07 },
  { name: 'expert', error: 0.025 },
];

/** The estimated answer is at the center. Only interior, legal answers receive probability. */
function answerWeights(steps: number, error: number | null): readonly number[] {
  const weights = Array.from({ length: steps - 1 }, (_, i) =>
    error === null ? 1 : Math.exp(-0.5 * ((i + 1 - steps / 2) / (steps * error)) ** 2));
  const total = weights.reduce((a, w) => a + w, 0);
  return weights.map((w) => w / total);
}

function strategy(curve: Curve, steps: number, weights: readonly number[], width: number) {
  const lo = Math.floor((steps - width) / 2);
  const hit = weights.reduce((p, w, i) => p + (i + 1 >= lo && i + 1 <= lo + width ? w : 0), 0);
  const points = curve.score(steps, width);
  return { width, hit, points, mean: hit * points };
}

type Strategy = ReturnType<typeof strategy>;

function chooseStrategy(curve: Curve, steps: number, error: number | null, width?: number): Strategy {
  const weights = answerWeights(steps, error);
  if (width !== undefined) return strategy(curve, steps, weights, Math.max(1, Math.round(width * steps)));
  const candidates = Array.from({ length: steps }, (_, i) => strategy(curve, steps, weights, i + 1));
  return candidates.reduce((best, option) => option.mean > best.mean ? option : best);
}

/** The five outcomes are independent in the model. Convolution gives exact score-band odds. */
function dailyDistribution(rounds: readonly Strategy[]) {
  const distribution = rounds.reduce((before, round) => {
    const after = Array<number>(before.length + round.points).fill(0);
    before.forEach((probability, score) => {
      after[score]! += probability * (1 - round.hit);
      after[score + round.points]! += probability * round.hit;
    });
    return after;
  }, [1]);
  const atLeast = (points: number) => distribution.slice(points).reduce((a, p) => a + p, 0);
  return {
    mean: Math.round(rounds.reduce((a, r) => a + r.mean, 0)),
    atLeast450: (100 * atLeast(450)).toFixed(1),
    atLeast475: (100 * atLeast(475)).toFixed(1),
  };
}

console.log('Synthetic central estimates. An error of 0.14 means the prior has a standard deviation of 14% of the scale before truncation.');
console.log('Uninformed estimates are uniform over all interior steps. Conservative estimates commit to 75% width. Others maximize modeled expected points.');
console.log('100-step rule rewards and rational width by knowledge scenario (% of scale / expected daily points / % chance of 450+).');
console.table(curves.map((curve) => ({
  curve: curve.name,
  ...Object.fromEntries([5, 10, 25, 50, 75, 90, 100].map((width) => [`${width}%`, curve.score(100, width)])),
  ...Object.fromEntries(skills.map(({ name, error, width }) => {
    const round = chooseStrategy(curve, 100, error, width);
    const daily = dailyDistribution(Array<Strategy>(5).fill(round));
    return [name, `${round.width}% / ${daily.mean} / ${daily.atLeast450}%`];
  })),
})));

const candidate = curves.find(({ name }) => name === `log k=${LOGARITHMIC_STRENGTH}`)!;
console.log('Scale sensitivity: optimal width / reward if hit / hit probability / expected daily points / % chance of 475+.');
console.table([5, 12, 25, 100, 400].flatMap((steps) => [curves[0]!, candidate].map((curve) => ({
  steps, curve: curve.name,
  ...Object.fromEntries(skills.filter(({ width }) => width === undefined).map(({ name, error }) => {
    const round = chooseStrategy(curve, steps, error);
    const daily = dailyDistribution(Array<Strategy>(5).fill(round));
    return [name, `${round.width} / ${round.points} / ${(round.hit * 100).toFixed(0)}% / ${daily.mean} / ${daily.atLeast475}%`];
  })),
}))));

console.log('Mixed knowledge: forced widths 10%, 25%, 50%, 20%, 15% and error priors 2.5%, 14%, uniform, 7%, 14%.');
console.table(curves.map((curve) => ({
  curve: curve.name,
  ...dailyDistribution([
    chooseStrategy(curve, 100, 0.025, 0.10), chooseStrategy(curve, 100, 0.14, 0.25),
    chooseStrategy(curve, 100, null, 0.50), chooseStrategy(curve, 100, 0.07, 0.20),
    chooseStrategy(curve, 100, 0.14, 0.15),
  ]),
})));
