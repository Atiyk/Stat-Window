import { access } from "node:fs/promises";
import path from "node:path";
import { GlobalFonts, Path2D as Path2D$1, createCanvas } from "@napi-rs/canvas";
// src/engine/daily.ts
/**
* Daily policy: the official puzzle day changes at 12:00 AM America/New_York.
* Everyone in the world plays the same slate at the same moment, and a new
* one opens at midnight Eastern (DST-aware). Puzzle No. 1 is EPOCH_DAY.
*/
var EPOCH_DAY = "2026-11-15";
var easternParts = new Intl.DateTimeFormat("en-US", {
	timeZone: "America/New_York",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
});
function puzzleDay(now) {
	const parts = easternParts.formatToParts(now);
	const value = (type) => parts.find((part) => part.type === type)?.value;
	return `${value("year")}-${value("month")}-${value("day")}`;
}
// src/engine/launch-config.ts
/**
* The official season's launch day, the single source of truth for the client label,
* the score API's season and the CI release gates (docs/LAUNCH.md).
*
* `null` keeps the public beta. Setting a date schedules the restarted official season:
* that canonical Eastern day becomes "No. 1" at 12:00 AM Eastern. It is changed only by a
* reviewed commit, and `scripts/season-check.ts` refuses a change unless the new day is
* still in the future (Eastern), is on or after VARIETY_FROM and has enough validated
* official slates. The old VITE_LAUNCH_DAY / LAUNCH_DAY environment variables are no
* longer read; a build fails if either is set to a different value, so a stale
* dashboard setting can never split the client and server seasons.
*/
var LAUNCH_DAY = "2026-11-28";
var CANONICAL_ORIGIN = `https://www.statwindow.app`;
// src/engine/court.ts
var COURT = {
	length: 47,
	width: 50,
	line: 2 / 12,
	centerCircleRadius: 6,
	laneWidth: 16,
	freeThrowFromBaseline: 19,
	freeThrowCircleRadius: 6,
	threePointRadius: 23.75,
	cornerThreeFromSideline: 3,
	restrictedRadius: 4,
	backboardFromBaseline: 4,
	backboardWidth: 6,
	rimInnerRadius: .75,
	rimFromBackboard: .5
};
var MID_Y = COURT.width / 2;
var HALF_LINE = COURT.line / 2;
var BACKBOARD_X = COURT.length - COURT.backboardFromBaseline;
var HOOP = {
	x: BACKBOARD_X - COURT.rimFromBackboard - COURT.rimInnerRadius,
	y: MID_Y
};
var FREE_THROW_X = COURT.length - COURT.freeThrowFromBaseline;
/** Where the arc meets the straight corner lines, measured at the outside edge. */
var CORNER_THREE_DISTANCE = MID_Y - COURT.cornerThreeFromSideline;
HOOP.x - Math.sqrt(COURT.threePointRadius ** 2 - CORNER_THREE_DISTANCE ** 2);
MID_Y - COURT.laneWidth / 2, COURT.freeThrowFromBaseline, COURT.laneWidth;
var r = (n) => Math.round(n * 1e3) / 1e3;
function courtLines() {
	const L = COURT.length;
	const W = COURT.width;
	const top = -HALF_LINE;
	const bottom = W + HALF_LINE;
	const base = L + HALF_LINE;
	const center = COURT.centerCircleRadius - HALF_LINE;
	const laneTop = MID_Y - COURT.laneWidth / 2 + HALF_LINE;
	const laneBottom = MID_Y + COURT.laneWidth / 2 - HALF_LINE;
	const ft = FREE_THROW_X + HALF_LINE;
	const ftR = COURT.freeThrowCircleRadius - HALF_LINE;
	const cornerTop = COURT.cornerThreeFromSideline + HALF_LINE;
	const cornerBottom = W - cornerTop;
	const arcR = COURT.threePointRadius - HALF_LINE;
	const breakX = HOOP.x - Math.sqrt(arcR ** 2 - (MID_Y - cornerTop) ** 2);
	const ra = COURT.restrictedRadius + HALF_LINE;
	const rim = COURT.rimInnerRadius + HALF_LINE;
	return [
		{
			kind: "boundary",
			d: `M0 ${r(top)}H${r(base)}V${r(bottom)}H0`
		},
		{
			kind: "boundary",
			d: `M0 ${r(top)}V${r(bottom)}`
		},
		{
			kind: "line",
			d: `M0 ${r(MID_Y - center)}A${r(center)} ${r(center)} 0 0 1 0 ${r(MID_Y + center)}`
		},
		{
			kind: "line",
			d: `M${L} ${r(laneTop)}H${r(ft)}V${r(laneBottom)}H${L}`
		},
		{
			kind: "line",
			d: `M${r(ft)} ${r(MID_Y - ftR)}A${r(ftR)} ${r(ftR)} 0 0 0 ${r(ft)} ${r(MID_Y + ftR)}`
		},
		{
			kind: "dashed",
			d: `M${r(ft)} ${r(MID_Y - ftR)}A${r(ftR)} ${r(ftR)} 0 0 1 ${r(ft)} ${r(MID_Y + ftR)}`
		},
		{
			kind: "line",
			d: `M${L} ${r(cornerTop)}H${r(breakX)}A${r(arcR)} ${r(arcR)} 0 0 0 ${r(breakX)} ${r(cornerBottom)}H${L}`
		},
		{
			kind: "line",
			d: `M${r(BACKBOARD_X)} ${r(MID_Y - ra)}H${r(HOOP.x)}A${r(ra)} ${r(ra)} 0 0 0 ${r(HOOP.x)} ${r(MID_Y + ra)}H${r(BACKBOARD_X)}`
		},
		{
			kind: "board",
			d: `M${r(BACKBOARD_X)} ${r(MID_Y - COURT.backboardWidth / 2)}V${r(MID_Y + COURT.backboardWidth / 2)}`
		},
		{
			kind: "rim",
			d: `M${r(BACKBOARD_X)} ${MID_Y}H${r(HOOP.x + rim)}`
		},
		{
			kind: "rim",
			d: `M${r(HOOP.x + rim)} ${MID_Y}A${r(rim)} ${r(rim)} 0 1 0 ${r(HOOP.x - rim)} ${MID_Y}A${r(rim)} ${r(rim)} 0 1 0 ${r(HOOP.x + rim)} ${MID_Y}`
		}
	];
}
courtLines();
COURT.length + 1.2, COURT.width + 1.2;
var SCALE = 1.08;
var TOP = 8;
var LINE = 6;
var LANE = 5;
var BALL = 6.4;
var GAP = 4;
var round = (n) => Math.round(n * 100) / 100;
var X = (ft) => round(32 - COURT.width / 2 * SCALE + ft * SCALE);
var Y = (ft) => round(TOP + ft * SCALE);
var hoopFromBaseline = COURT.backboardFromBaseline + COURT.rimFromBackboard + COURT.rimInnerRadius;
var cornerLength = hoopFromBaseline + Math.sqrt(COURT.threePointRadius ** 2 - (COURT.width / 2 - COURT.cornerThreeFromSideline) ** 2);
var arcR = round(COURT.threePointRadius * SCALE);
var left = X(COURT.cornerThreeFromSideline);
var right = X(COURT.width - COURT.cornerThreeFromSideline);
var laneL = X((COURT.width - COURT.laneWidth) / 2);
var laneR = X((COURT.width + COURT.laneWidth) / 2);
var arcBottom = TOP + (hoopFromBaseline + COURT.threePointRadius) * SCALE;
var SYMBOL = {
	baseline: {
		d: `M${X(0) + 1} ${Y(0)}H${X(COURT.width) - 1}`,
		width: LINE
	},
	arc: {
		d: `M${left} ${Y(0)}V${Y(cornerLength)}A${arcR} ${arcR} 0 0 0 ${right} ${Y(cornerLength)}V${Y(0)}`,
		width: LINE
	},
	lane: {
		d: `M${laneL} ${Y(0)}V${Y(COURT.freeThrowFromBaseline)}H${laneR}V${Y(0)}`,
		width: LANE
	},
	ball: {
		cx: 32,
		cy: round(arcBottom + LINE / 2 + GAP + BALL),
		r: BALL
	}
};
/** Draws the symbol on a canvas at (x, y) with the given size in px. */
function drawSymbol(ctx, x, y, size, colors) {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(size / 64, size / 64);
	ctx.strokeStyle = colors.line;
	ctx.lineJoin = "round";
	for (const part of [
		SYMBOL.baseline,
		SYMBOL.lane,
		SYMBOL.arc
	]) {
		ctx.lineWidth = part.width;
		ctx.lineCap = part === SYMBOL.baseline ? "round" : "butt";
		ctx.stroke(new Path2D(part.d));
	}
	ctx.fillStyle = colors.ball;
	ctx.beginPath();
	ctx.arc(SYMBOL.ball.cx, SYMBOL.ball.cy, SYMBOL.ball.r, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}
/** The canonical slate date decides the rule, independent of play date or mode. */
function scoringRuleForDay(day) {
	return day >= "2026-12-14" ? "logarithmic" : "quadratic";
}
/** Number of decimals implied by a step (0.01 -> 2). */
function stepDecimals(step) {
	const s = String(step);
	const dot = s.indexOf(".");
	return dot === -1 ? 0 : s.length - dot - 1;
}
/** Precision corresponding to a rounded reward, for spoiler-free diagrams and tier marks. */
function precisionFromPoints(points, scoring = "quadratic") {
	const share = Math.max(0, Math.min(100, points)) / 100;
	return scoring === "quadratic" ? Math.sqrt(share) : Math.expm1(share * Math.log1p(2)) / 2;
}
// src/engine/summary.ts
function formatAnswerTime(ms) {
	const seconds = Math.ceil(ms / 1e3);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
var MAX_OWN = 40;
var ROUND = /^(0|[1-9]\d?|100)$/;
/** Five dot-separated whole numbers from 0 to 100, or null. */
function parseRounds(raw) {
	const parts = raw.split(".");
	if (parts.length !== 5 || !parts.every((p) => ROUND.test(p))) return null;
	return parts.map(Number);
}
var DAY = /^\d{4}-\d{2}-\d{2}$/;
function isRealDay(s) {
	if (!DAY.test(s)) return false;
	const d = /* @__PURE__ */ new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function parseScore(raw) {
	if (raw === null || !/^\d{1,3}$/.test(raw)) return null;
	const n = Number(raw);
	return n <= 500 ? n : null;
}
function parseChallenge(search, today, published) {
	let params;
	try {
		params = new URLSearchParams(search);
	} catch {
		return { kind: "invalid" };
	}
	const days = params.getAll("day");
	if (days.length === 0) return { kind: "none" };
	if (days.length > 1) return { kind: "invalid" };
	const day = days[0];
	if (!isRealDay(day)) return { kind: "invalid" };
	if (day > today) return { kind: "future" };
	if (!published.includes(day)) return { kind: "invalid" };
	const plain = {
		kind: "day",
		day,
		vs: null,
		vsTime: null
	};
	if ([
		"vs",
		"time",
		"v",
		"r"
	].reduce((n, k) => n + params.getAll(k).join("").length, 0) > MAX_OWN) return plain;
	if ([
		"vs",
		"time",
		"v",
		"r"
	].some((k) => params.getAll(k).length > 1)) return plain;
	const time = params.get("time");
	const vsTime = time && /^\d{1,6}$/.test(time) && Number(time) <= 12e4 ? Number(time) : null;
	const vs = parseScore(params.get("vs"));
	const v = params.get("v");
	const r = params.get("r");
	if (v === null && r === null) return {
		kind: "day",
		day,
		vs,
		vsTime
	};
	if (v !== "2" || r === null || vs === null) return plain;
	const rounds = parseRounds(r);
	if (!rounds || rounds.reduce((a, b) => a + b, 0) !== vs) return plain;
	return {
		kind: "day",
		day,
		vs,
		vsTime,
		rounds
	};
}
/**
* How a personalized link left the sender's screen: Copy result (`copy`), the native Share
* sheet (`share`), the X composer (`x`) or Copy link (`link`). One short, fixed tag (`&m=copy`)
* so arrivals can be split by share method. It never changes what a link opens: parseChallenge
* ignores it, and the server leaves it out of the preview image's canonical query.
*/
var SHARE_LINK_METHODS = [
	"copy",
	"share",
	"x",
	"link"
];
// src/share/outcome.ts
/**
* The spoiler-free shape of a finished game, shared by the results screen, the share
* images (browser and server) and the challenge link.
*
* Each round is reduced to what a stranger may see:
* - `points`: the round score (already public in every share since launch).
* - `kind`: whether the answer landed inside the window, just outside it, well outside, or the clock ran out.
* - `tight`: how tight the window was, as the 0-100 points it was worth (`potentialPoints`).
*   For a hit this equals `points`; for a miss it is the confidence the player showed.
*
* Never the answer, the window's position, its bounds or the question. A window's
* tightness says how sure the player was, not where the answer is: the same 20%-wide
* window could have sat anywhere on a scale the recipient has never seen.
*/
function withScoring(rounds, scoring) {
	return scoring === "quadratic" ? rounds : rounds.map((r) => ({
		...r,
		scoring
	}));
}
var GRADES = /^[HT0-9a-j]{5}$/;
/**
* Rebuilds the rounds from a link's `r` (five scores, already validated) and optional `g`.
* A `g` that is malformed or contradicts the scores is dropped: the rounds fall back to scores only.
*/
function decodeRounds(points, grades, scoring = "quadratic") {
	const fallback = () => withScoring(points.map((p) => p > 0 ? {
		points: p,
		kind: "hit",
		tight: p
	} : {
		points: 0,
		kind: "unknown",
		tight: null
	}), scoring);
	if (points.length !== 5) return fallback();
	if (grades === null || !GRADES.test(grades)) return fallback();
	const out = [];
	for (let i = 0; i < 5; i++) {
		const c = grades[i];
		const p = points[i];
		if (c === "H") {
			out.push({
				points: p,
				kind: "hit",
				tight: p
			});
			continue;
		}
		if (p !== 0) return fallback();
		if (c === "T") out.push({
			points: 0,
			kind: "timeout",
			tight: 0
		});
		else if (c >= "a" && c <= "j") out.push({
			points: 0,
			kind: "near",
			tight: (c.charCodeAt(0) - 97) * 10 + 5
		});
		else out.push({
			points: 0,
			kind: "miss",
			tight: Number(c) * 10 + 5
		});
	}
	return withScoring(out, scoring);
}
var correctCount = (rounds) => rounds.some((r) => r.kind === "unknown") ? null : rounds.filter((r) => r.kind === "hit").length;
/**
* Approximate window width from its rounded reward. Half a step and rounding noise are immaterial at drawing scale.
*/
function widthShare(tight, scoring) {
	return Math.max(.006, 1 - precisionFromPoints(tight, scoring));
}
/** FNV-1a, 32-bit. Stable across browsers and Node. */
function seedOf(text) {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return h >>> 0;
}
function facts(input) {
	const { rounds } = input;
	const total = rounds.reduce((s, r) => s + r.points, 0);
	const hits = correctCount(rounds);
	const hitRounds = rounds.filter((r) => r.kind === "hit");
	const known = hits !== null;
	return {
		total,
		hits,
		near: rounds.filter((r) => r.kind === "near").length,
		misses: known ? rounds.filter((r) => r.kind !== "hit").length : 0,
		timeouts: rounds.filter((r) => r.kind === "timeout").length,
		bestHit: Math.max(0, ...hitRounds.map((r) => r.points)),
		hitAverage: hitRounds.length ? hitRounds.reduce((s, r) => s + r.points, 0) / hitRounds.length : 0,
		tightMisses: rounds.filter((r) => (r.kind === "miss" || r.kind === "near") && (r.tight ?? 0) >= 60).length,
		fast: !input.untimed && input.timeMs !== null && input.timeMs <= 39e3
	};
}
var n = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
/** In priority order: the first rule that fits wins, then the seed picks one of its lines. */
var RULES = [
	{
		reason: "perfect",
		when: (f) => f.total === 500,
		lines: () => ["Five perfect windows. Frame it.", "A perfect game. Every window tight."]
	},
	{
		reason: "elite-fast",
		when: (f) => f.total >= 400 && f.fast,
		lines: (f) => [`${f.total} in under 40 seconds.`, "Quick release. All net."]
	},
	{
		reason: "elite",
		when: (f) => f.total >= 400,
		lines: () => [
			"A walking box score.",
			"I know ball. This is the receipt.",
			"Tight windows. All net."
		]
	},
	{
		reason: "all-correct-low",
		when: (f) => f.hits === 5 && f.total < 300,
		lines: (f) => [
			`5/5 correct and somehow only ${f.total}/500.`,
			"Five for five. Windows the size of a gym.",
			"Right every time. Played it too safe."
		]
	},
	{
		reason: "shot-clock",
		when: (f) => f.timeouts >= 3,
		lines: (f) => ["The shot clock won this one.", `${f.timeouts} shot-clock violations.`]
	},
	{
		reason: "rimmed-out",
		when: (f) => f.total === 0 && f.near >= 2,
		lines: (f) => ["So close it hurts.", `Rimmed out ${n(f.near, "time")}.`]
	},
	{
		reason: "zero",
		when: (f) => f.total === 0,
		lines: () => [
			"This game humbled me.",
			"Zero. Not a typo.",
			"I might need to stop talking about basketball."
		]
	},
	{
		reason: "strong-fast",
		when: (f) => f.total >= 300 && f.fast,
		lines: () => ["Quick release, still cash.", "Fast and right. Beat that."]
	},
	{
		reason: "confident-misses",
		when: (f) => f.tightMisses >= 2 && f.hits !== null && f.hits >= 1,
		lines: () => ["Confidence wasn’t the problem.", "Lived by the tight window. Died by it too."]
	},
	{
		reason: "near-misses",
		when: (f) => f.near >= 2,
		lines: (f) => [`${f.near} near misses. Rimmed out.`, `Just outside, ${n(f.near, "time")}.`]
	},
	{
		reason: "strong",
		when: (f) => f.total >= 300,
		lines: () => [
			"I know ball.",
			"That’s a bucket.",
			"Cooking tonight."
		]
	},
	{
		reason: "high-risk",
		when: (f) => f.misses >= 2 && f.bestHit >= 70,
		lines: () => ["Swung big. Some went in.", "Went for the tight ones. Paid for some."]
	},
	{
		reason: "too-safe",
		when: (f) => f.hits !== null && f.hits >= 4 && f.hitAverage < 45,
		lines: () => ["Played it too safe.", "Right answers, wide windows."]
	},
	{
		reason: "solid",
		when: (f) => f.total >= 200,
		lines: () => [
			"Respectable. Not legendary.",
			"A good game, not a great one.",
			"I know a little ball."
		]
	},
	{
		reason: "some",
		when: (f) => f.total >= 100,
		lines: () => [
			"Some buckets, some bricks.",
			"I know a little ball.",
			"Rough shooting night."
		]
	},
	{
		reason: "low",
		when: () => true,
		lines: () => [
			"This game humbled me.",
			"I might need to stop talking about basketball.",
			"Rough shooting night."
		]
	}
];
function shareCopy(input) {
	const f = facts(input);
	const rule = RULES.find((r) => r.when(f));
	const lines = rule.lines(f);
	return {
		headline: lines[seedOf(`${input.day}|${input.rounds.map((r) => `${r.kind[0]}${r.points}`).join(".")}`) % lines.length],
		closer: f.total > 0 && !input.untimed ? "Beat my score." : "Your turn.",
		reason: rule.reason
	};
}
// src/share/performance.ts
/**
* Lowest tier first. Catch thresholds are on the window's precision (points, 0-100).
* Widths are the share of the scale a centred window covers at that boundary
* (`1 - sqrt(points / 100)`): 40 ≈ 37%, 75 ≈ 13%, 90 ≈ 5%.
*/
var TIERS = [
	{
		id: "brick",
		emoji: "🧱",
		name: "Brick",
		meaning: "Missed the answer or ran out of time",
		min: null,
		max: null
	},
	{
		id: "bucket",
		emoji: "🏀",
		name: "Bucket",
		meaning: "Caught it with a wide window (0–39 points)",
		min: 0,
		max: 39
	},
	{
		id: "good-look",
		emoji: "👌",
		name: "Good Look",
		meaning: "Caught it with a solid window (40–74 points)",
		min: 40,
		max: 74
	},
	{
		id: "sniper",
		emoji: "🎯",
		name: "Sniper",
		meaning: "Caught it with a tight window (75–89 points)",
		min: 75,
		max: 89
	},
	{
		id: "on-fire",
		emoji: "🔥",
		name: "On Fire",
		meaning: "Caught it with a near-perfect window (90–100 points)",
		min: 90,
		max: 100
	}
];
var LOGARITHMIC_TIERS = [
	TIERS[0],
	{
		...TIERS[1],
		meaning: "Caught it with a wide window (0–73 points)",
		min: 0,
		max: 73
	},
	{
		...TIERS[2],
		meaning: "Caught it with a solid window (74–90 points)",
		min: 74,
		max: 90
	},
	{
		...TIERS[3],
		meaning: "Caught it with a tight window (91–96 points)",
		min: 91,
		max: 96
	},
	{
		...TIERS[4],
		meaning: "Caught it with a near-perfect window (97–100 points)",
		min: 97,
		max: 100
	}
];
var tiersFor = (scoring) => scoring === "logarithmic" ? LOGARITHMIC_TIERS : TIERS;
var BY_ID = new Map(TIERS.map((t) => [t.id, t]));
var tierById = (id) => BY_ID.get(id);
/** The tier for a catch worth `precision` points (an integer 0-100), or null when that is not a valid value. */
function catchTier(precision, scoring) {
	if (!Number.isInteger(precision) || precision < 0 || precision > 100) return null;
	return tiersFor(scoring).find((t) => t.min !== null && t.max !== null && precision >= t.min && precision <= t.max) ?? null;
}
/**
* One question's tier. Deterministic: the same round always gets the same tier.
* Returns null only when the round's outcome is unknown; it is never guessed.
*/
function questionTier(r) {
	if (r.kind === "miss" || r.kind === "near" || r.kind === "timeout") return tierById("brick");
	if (r.kind === "hit") return catchTier(r.tight ?? r.points, r.scoring);
	return r.points > 0 ? catchTier(r.points, r.scoring) : null;
}
/** The question-by-question emoji sequence, in play order, one mark per completed question. */
function signature(rounds) {
	return rounds.map((r) => questionTier(r)?.emoji ?? "▫️").join("");
}
/**
* Overall game identity from the final score alone, so an identical game always earns the
* same title, whenever it was played (never a live percentile, which moves during the day).
* Bounds are on the five-question total; read as an average per question they line up with
* the question tiers: Starter averages a Good Look (40+), MVP averages 70+ (a strong Good Look,
* close to Sniper), Hall of Famer averages 85+ (a Sniper on every question).
*/
var ARCHETYPES = [
	{
		id: "benchwarmer",
		emoji: "🪑",
		name: "Benchwarmer",
		from: 0
	},
	{
		id: "role-player",
		emoji: "👟",
		name: "Role Player",
		from: 100
	},
	{
		id: "starter",
		emoji: "⭐",
		name: "Starter",
		from: 200
	},
	{
		id: "all-star",
		emoji: "🌟",
		name: "All-Star",
		from: 275
	},
	{
		id: "mvp",
		emoji: "🏆",
		name: "MVP",
		from: 350
	},
	{
		id: "hall-of-famer",
		emoji: "🐐",
		name: "Hall of Famer",
		from: 425
	}
];
var LOGARITHMIC_ARCHETYPES = [
	0,
	150,
	250,
	325,
	400,
	475
].map((from, i) => ({
	...ARCHETYPES[i],
	from
}));
var archetypesFor = (scoring) => scoring === "logarithmic" ? LOGARITHMIC_ARCHETYPES : ARCHETYPES;
/** Points available per question (scoring.ts MAX_POINTS_PER_ROUND; a test keeps them equal). */
var PER_QUESTION = 100;
var STANDARD_QUESTIONS = 5;
/**
* The archetype for a game's total. A game with another number of questions is scaled to
* the five-question bounds (never padded or truncated). Returns null for an impossible total.
*/
function archetypeOf(total, questions = STANDARD_QUESTIONS, scoring) {
	if (!Number.isInteger(questions) || questions < 1) return null;
	if (!Number.isInteger(total) || total < 0 || total > questions * PER_QUESTION) return null;
	const scaled = total * STANDARD_QUESTIONS / questions;
	const archetypes = archetypesFor(scoring);
	let found = archetypes[0];
	for (const a of archetypes) if (scaled >= a.from) found = a;
	return found;
}
// src/share/model.ts
/**
* One share model feeds every format: the on-screen scorecard, the portrait and Story
* images, the server's Open Graph image, the share text and the X post. Build it once
* per finished game; it holds nothing a recipient should not see.
*/
function buildShareModel(input) {
	const untimed = input.untimed ?? false;
	const timeMs = untimed ? null : input.timeMs;
	const copy = shareCopy({
		day: input.day,
		rounds: input.rounds,
		timeMs,
		untimed
	});
	const total = input.rounds.reduce((s, r) => s + r.points, 0);
	return {
		day: input.day,
		label: input.label,
		dateLabel: input.dateLabel,
		total,
		rounds: input.rounds,
		correct: correctCount(input.rounds),
		timeMs,
		untimed,
		practice: untimed || (input.practice ?? false),
		context: input.context ?? null,
		headline: copy.headline,
		closer: copy.closer,
		signature: signature(input.rounds),
		archetype: archetypeOf(total, input.rounds.length, scoringRuleForDay(input.day)),
		top: input.top ?? null
	};
}
/** "4/5 correct · 0:58" (either half drops out when unknown). */
function statLine(m) {
	return [m.correct !== null ? `${m.correct}/5 correct` : null, m.untimed ? "Untimed practice" : m.timeMs !== null ? formatAnswerTime(m.timeMs) : null].filter(Boolean).join(" · ");
}
/** Link-preview title and description (server metadata and the in-app recipient gate). */
function previewTitle(m) {
	return m.total > 0 && !m.untimed ? `Beat my Stat Window score of ${m.total}/500` : `Play Stat Window ${m.label}`;
}
var PREVIEW_DESCRIPTION = "Five NBA questions. Same challenge. Your turn.";
// src/share/render.ts
/**
* The Stat Window scorecard, drawn with the 2D canvas API only, so the very same code
* paints the player's portrait and Story images in the browser and the link-preview
* image in the Vercel function (@napi-rs/canvas). One design, three frames.
*
* The signature element is the range ledger: one row per question, the window drawn at
* its true share of the scale (tighter = more confident), centred so its position says
* nothing, with the ball inside when the answer landed in it. It reads as "five guesses,
* how sure, how right" to someone who has never played, and leaks no answer.
*/
var FORMAT_SIZE = {
	og: {
		width: 1200,
		height: 630
	},
	portrait: {
		width: 1080,
		height: 1350
	},
	story: {
		width: 1080,
		height: 1920
	}
};
/** Garden Classic tokens (docs/BRAND.md), mirrored from src/styles.css. */
var SHARE_COLORS = {
	paper: "#F7F4EE",
	ink: "#132A47",
	soft: "#4E5F73",
	navy: "#17365D",
	copper: "#B94B21",
	band: "#C9D2DD",
	track: "#B7C0CB"
};
var C = SHARE_COLORS;
var SHARE_FONT = "'DM Sans Variable', 'DM Sans', system-ui, sans-serif";
var SHARE_HOST = "statwindow.app";
function font(ctx, weight, size, family) {
	ctx.font = `${weight} ${size}px ${family}`;
}
/** Splits text into at most `maxLines` lines that fit `width`, shrinking the size until it does. */
function fitLines(ctx, text, opts) {
	for (let size = opts.size; size >= opts.min; size -= 2) {
		font(ctx, opts.weight, size, opts.family);
		const words = text.split(/\s+/);
		const lines = [];
		let line = "";
		let ok = true;
		for (const word of words) {
			const next = line ? `${line} ${word}` : word;
			if (ctx.measureText(next).width <= opts.width) {
				line = next;
				continue;
			}
			if (!line) {
				ok = false;
				break;
			}
			lines.push(line);
			line = word;
			if (lines.length >= opts.maxLines) {
				ok = false;
				break;
			}
		}
		if (ok && line) lines.push(line);
		if (ok && lines.length === 2) {
			let best = lines;
			let bestW = Infinity;
			for (let i = 1; i < words.length; i++) {
				const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
				const w = Math.max(...pair.map((l) => ctx.measureText(l).width));
				if (w <= opts.width && w < bestW) {
					best = pair;
					bestW = w;
				}
			}
			return {
				lines: best,
				size
			};
		}
		if (ok && lines.length <= opts.maxLines) return {
			lines,
			size
		};
	}
	font(ctx, opts.weight, opts.min, opts.family);
	return {
		lines: [text],
		size: opts.min
	};
}
function roundedRect$1(ctx, x, y, w, h, r) {
	const rr = Math.min(r, h / 2, w / 2);
	ctx.beginPath();
	ctx.moveTo(x + rr, y);
	ctx.lineTo(x + w - rr, y);
	ctx.arcTo(x + w, y, x + w, y + rr, rr);
	ctx.lineTo(x + w, y + h - rr);
	ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
	ctx.lineTo(x + rr, y + h);
	ctx.arcTo(x, y + h, x, y + h - rr, rr);
	ctx.lineTo(x, y + rr);
	ctx.arcTo(x, y, x + rr, y, rr);
	ctx.closePath();
}
/**
* One question's row: label, the scale as a hairline with end ticks, the window and the points.
* `h` is the window's height; the row needs about 1.6 × h of vertical room.
*/
function drawRangeRow(ctx, r, index, x, cy, width, h, family) {
	const labelW = h * 1.45;
	const pointsW = h * 2.1;
	const trackX = x + labelW;
	const trackW = width - labelW - pointsW;
	const mid = trackX + trackW / 2;
	font(ctx, 700, Math.round(h * .56), family);
	ctx.fillStyle = C.soft;
	ctx.textBaseline = "middle";
	ctx.textAlign = "left";
	ctx.fillText(`Q${index + 1}`, x, cy);
	const hair = Math.max(2, h * .06);
	ctx.fillStyle = C.track;
	ctx.fillRect(trackX, cy - hair / 2, trackW, hair);
	ctx.fillRect(trackX, cy - h * .28, hair, h * .56);
	ctx.fillRect(trackX + trackW - hair, cy - h * .28, hair, h * .56);
	const ball = h * .26;
	if (r.kind === "timeout") {
		ctx.save();
		ctx.strokeStyle = C.soft;
		ctx.lineWidth = Math.max(3, h * .08);
		ctx.setLineDash([h * .14, h * .14]);
		ctx.beginPath();
		ctx.moveTo(trackX + h * .3, cy);
		ctx.lineTo(trackX + trackW - h * .3, cy);
		ctx.stroke();
		ctx.restore();
		font(ctx, 650, Math.round(h * .5), family);
		const text = "Shot clock";
		const tw = ctx.measureText(text).width + h * .5;
		ctx.fillStyle = C.paper;
		ctx.fillRect(mid - tw / 2, cy - h * .38, tw, h * .76);
		ctx.fillStyle = C.soft;
		ctx.textAlign = "center";
		ctx.fillText(text, mid, cy + 1);
	} else if (r.tight !== null || r.kind === "hit") {
		const w = Math.max(Math.max(4, h * .1), trackW * widthShare(r.tight ?? r.points, r.scoring));
		const left = mid - w / 2;
		const radius = Math.min(h * .22, w / 2);
		const lw = Math.max(3, h * .08);
		if (r.kind === "hit" && r.points > 0) {
			ctx.fillStyle = C.navy;
			roundedRect$1(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
		} else if (r.kind === "hit") {
			ctx.fillStyle = C.paper;
			roundedRect$1(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
			ctx.strokeStyle = C.navy;
			ctx.lineWidth = lw * .7;
			roundedRect$1(ctx, left + lw * .35, cy - h / 2 + lw * .35, w - lw * .7, h - lw * .7, radius);
			ctx.stroke();
		} else {
			ctx.fillStyle = C.paper;
			roundedRect$1(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
			ctx.save();
			ctx.setLineDash([h * .2, h * .14]);
			ctx.lineWidth = lw;
			ctx.strokeStyle = C.soft;
			roundedRect$1(ctx, left + lw / 2, cy - h / 2 + lw / 2, Math.max(lw, w - lw), h - lw, radius);
			ctx.stroke();
			ctx.restore();
			if (r.kind === "near") {
				ctx.strokeStyle = C.copper;
				ctx.lineWidth = Math.max(3, h * .09);
				ctx.beginPath();
				ctx.arc(left + w + ball + lw * 2.2, cy, ball * .9, 0, Math.PI * 2);
				ctx.stroke();
			}
		}
		if (r.kind === "hit") {
			ctx.fillStyle = C.copper;
			ctx.beginPath();
			ctx.arc(mid, cy, ball, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = C.paper;
			ctx.lineWidth = Math.max(2, h * .06);
			ctx.stroke();
		}
	}
	font(ctx, 760, Math.round(h * .82), family);
	ctx.textAlign = "right";
	ctx.fillStyle = r.points > 0 ? C.ink : C.soft;
	ctx.fillText(String(r.points), x + width, cy + h * .04);
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
}
function drawBrand(ctx, m, x, y, right, size, family) {
	drawSymbol(ctx, x - size * .08, y, size, {
		line: C.navy,
		ball: C.copper
	});
	font(ctx, 820, Math.round(size * .62), family);
	ctx.fillStyle = C.ink;
	ctx.textBaseline = "middle";
	ctx.textAlign = "left";
	ctx.fillText("Stat Window", x + size * 1.04, y + size * .5);
	font(ctx, 600, Math.round(size * .44), family);
	ctx.fillStyle = C.soft;
	ctx.textAlign = "right";
	const tag = [m.context, `${m.label} · ${m.dateLabel}`].filter(Boolean).join(" · ");
	ctx.fillText(tag, right, y + size * .5);
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
}
/** "327" with a smaller "/500" sharing its baseline. Returns the score's right edge. */
function drawScore(ctx, total, x, baseline, size, family) {
	font(ctx, 800, size, family);
	ctx.fillStyle = C.navy;
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "left";
	const text = String(total);
	ctx.fillText(text, x - size * .04, baseline);
	const w = ctx.measureText(text).width;
	font(ctx, 650, Math.round(size * .3), family);
	ctx.fillStyle = C.soft;
	ctx.fillText(`/500`, x + w - size * .01, baseline);
}
/** A hairline rule, then the challenge on the left and the address on the right. */
function drawFooter(ctx, m, x, y, w, h, size, family) {
	ctx.fillStyle = C.navy;
	ctx.fillRect(x, y, w, Math.max(3, size * .07));
	ctx.textBaseline = "middle";
	font(ctx, 650, Math.round(size * .74), family);
	const room = w - ctx.measureText(SHARE_HOST).width - size * .8;
	let closerSize = size;
	font(ctx, 800, closerSize, family);
	while (closerSize > size * .6 && ctx.measureText(m.closer).width > room) {
		closerSize = Math.floor(closerSize * .94);
		font(ctx, 800, closerSize, family);
	}
	ctx.fillStyle = C.navy;
	ctx.textAlign = "left";
	ctx.fillText(m.closer, x, y + h / 2 + size * .1);
	font(ctx, 650, Math.round(size * .74), family);
	ctx.fillStyle = C.ink;
	ctx.textAlign = "right";
	ctx.fillText(SHARE_HOST, x + w, y + h / 2 + size * .1);
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
}
/** The masthead rule under the brand row. */
function drawRule(ctx, x, y, w) {
	ctx.fillStyle = "rgba(19, 42, 71, 0.18)";
	ctx.fillRect(x, y, w, 2);
}
function drawLedger(ctx, m, x, top, width, rowH, family) {
	const h = rowH / 1.7;
	m.rounds.forEach((r, i) => drawRangeRow(ctx, r, i, x, top + rowH * i + rowH / 2, width, h, family));
	return top + rowH * m.rounds.length;
}
function drawKey(ctx, x, y, size, family) {
	font(ctx, 500, size, family);
	ctx.fillStyle = C.soft;
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "left";
	ctx.fillText("Tighter window, more points. Ball inside = correct.", x, y);
}
/** System colour-emoji faces; canvas falls back through them for the tier marks. */
var EMOJI_FONT$1 = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
/**
* The performance signature (one tier emoji per question, performance.ts) where the key line
* sat. Spoiler-free: the marks say how precise each catch was, never where the answer was.
*/
/** The archetype ("⭐ Starter"), right-aligned on the signature's baseline: the screen's identity line, on the card. */
function drawArchetype(ctx, m, right, y, size, family) {
	if (!m.archetype) return;
	ctx.save();
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "right";
	font(ctx, 760, size, family);
	ctx.fillStyle = C.ink;
	ctx.fillText(m.archetype.name, right, y);
	const nameW = ctx.measureText(m.archetype.name).width;
	ctx.font = `${size}px ${EMOJI_FONT$1}`;
	ctx.fillText(m.archetype.emoji, right - nameW - size * .4, y);
	ctx.restore();
}
function drawSignature(ctx, m, x, y, size) {
	ctx.save();
	ctx.font = `${size}px ${EMOJI_FONT$1}`;
	ctx.textBaseline = "alphabetic";
	ctx.textAlign = "left";
	ctx.fillStyle = C.ink;
	Array.from(m.signature.matchAll(/\p{Extended_Pictographic}\uFE0F?|\S/gu), (a) => a[0]).forEach((mark, i) => ctx.fillText(mark, x + i * size * 1.34, y));
	ctx.restore();
}
/** The stat line plus the published percentile, when the browser has one ("today" only for today's daily). */
function statsWithTop(m) {
	const top = m.top !== null ? `Top ${m.top}%${m.context === null ? " today" : ""}` : null;
	return [statLine(m), top].filter(Boolean).join(" · ");
}
/** Paints the card for `format` onto a context already sized to FORMAT_SIZE[format]. */
function paintShareCard(ctx, m, format, family = SHARE_FONT, options = {}) {
	const sig = options.signature === true && m.signature.length > 0;
	const { width: W, height: H } = FORMAT_SIZE[format];
	ctx.save();
	ctx.fillStyle = C.paper;
	ctx.fillRect(0, 0, W, H);
	if (format === "og") {
		const pad = 64;
		drawBrand(ctx, m, pad, 44, W - pad, 58, family);
		drawRule(ctx, pad, 128, W - 128);
		const head = fitLines(ctx, m.headline, {
			width: 500,
			size: 52,
			min: 38,
			weight: 800,
			maxLines: 2,
			family
		});
		font(ctx, 800, head.size, family);
		ctx.fillStyle = C.ink;
		head.lines.forEach((line, i) => ctx.fillText(line, pad, 200 + i * head.size * 1.1));
		drawScore(ctx, m.total, pad, 432, 196, family);
		const stats = statLine(m);
		if (stats) {
			font(ctx, 650, 34, family);
			ctx.fillStyle = C.soft;
			ctx.fillText(stats, pad, 484);
		}
		drawLedger(ctx, m, 616, 156, W - 616 - pad, 70, family);
		drawFooter(ctx, m, pad, 528, W - 128, 80, 40, family);
	} else if (format === "portrait") {
		const pad = 84;
		const inner = W - 168;
		drawBrand(ctx, m, pad, 72, W - pad, 76, family);
		drawRule(ctx, pad, 186, inner);
		const head = fitLines(ctx, m.headline, {
			width: inner,
			size: 76,
			min: 52,
			weight: 800,
			maxLines: 2,
			family
		});
		font(ctx, 800, head.size, family);
		ctx.fillStyle = C.ink;
		const headTop = 286;
		head.lines.forEach((line, i) => ctx.fillText(line, pad, headTop + i * head.size * 1.1));
		const scoreBase = headTop + (head.lines.length - 1) * head.size * 1.1 + 276;
		drawScore(ctx, m.total, pad, scoreBase, 264, family);
		const stats = sig ? statsWithTop(m) : statLine(m);
		if (stats) {
			font(ctx, 650, 42, family);
			ctx.fillStyle = C.soft;
			ctx.fillText(stats, pad, scoreBase + 66);
		}
		const ledgerTop = scoreBase + 100;
		const footerTop = H - 150;
		const end = drawLedger(ctx, m, pad, ledgerTop, inner, Math.min(94, (footerTop - (sig ? 104 : 80) - ledgerTop) / 5), family);
		if (sig) {
			drawSignature(ctx, m, pad, end + 62, 54);
			drawArchetype(ctx, m, W - pad, end + 58, 42, family);
		} else drawKey(ctx, pad, end + 34, 30, family);
		drawFooter(ctx, m, pad, footerTop, inner, 96, 46, family);
	} else {
		const pad = 92;
		const inner = W - 184;
		const head = fitLines(ctx, m.headline, {
			width: inner,
			size: 88,
			min: 60,
			weight: 800,
			maxLines: 2,
			family
		});
		const headH = head.lines.length * head.size * 1.1;
		const rowH = 116;
		const blockH = 162 + headH + 320 + 90 + 580 + 70 + 120;
		const top = 250 + Math.max(0, (1330 - blockH) / 2);
		drawBrand(ctx, m, pad, top, W - pad, 84, family);
		drawRule(ctx, pad, top + 122, inner);
		font(ctx, 800, head.size, family);
		ctx.fillStyle = C.ink;
		const headTop = top + 122 + 40 + head.size;
		head.lines.forEach((line, i) => ctx.fillText(line, pad, headTop + i * head.size * 1.1));
		const scoreBase = headTop + (head.lines.length - 1) * head.size * 1.1 + 320;
		drawScore(ctx, m.total, pad, scoreBase, 312, family);
		const stats = sig ? statsWithTop(m) : statLine(m);
		if (stats) {
			font(ctx, 650, 50, family);
			ctx.fillStyle = C.soft;
			ctx.fillText(stats, pad, scoreBase + 80);
		}
		const footerTop = Math.min(1476, top + blockH - 104);
		const ledgerTop = scoreBase + 120;
		const end = drawLedger(ctx, m, pad, ledgerTop, inner, Math.min(rowH, (footerTop - (sig ? 112 : 84) - ledgerTop) / 5), family);
		if (sig) {
			drawSignature(ctx, m, pad, end + 72, 62);
			drawArchetype(ctx, m, W - pad, end + 68, 48, family);
		} else drawKey(ctx, pad, end + 38, 33, family);
		drawFooter(ctx, m, pad, footerTop, inner, 104, 52, family);
	}
	ctx.restore();
}
// src/engine/season.ts
/**
* Public numbering and seasons. Runbook: docs/LAUNCH.md.
*
* Three ideas are kept apart:
* - the canonical puzzle day: the UTC date a slate lives at (content/days/<day>.json).
*   It never changes, so saved runs, published locks and ?day= links stay valid;
* - the season: `beta` (everything today) or the formal launch season `s1`;
* - the public number shown to players. In beta it is the day count from EPOCH_DAY
*   (unchanged from before this module). Once a launch day is configured, that day is
*   "No. 1", the next "No. 2", and every earlier day becomes "Beta No. N".
*
* The launch day is committed in src/engine/launch-config.ts (one value for the client and
* the score API). Null means beta: the live game behaves exactly as before. Non-production builds can preview a launch with
* `?launch-preview=YYYY-MM-DD` when VITE_LAUNCH_PREVIEW=1 (never in production).
*/
var DAY_MS = 864e5;
function dayIndex(day, from) {
	return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
/** The season a canonical day belongs to under `config`. */
function seasonOf(day, config) {
	return config.launchDay !== null && day >= config.launchDay ? "s1" : "beta";
}
/**
* "No. 7" or "Beta No. 12". In beta mode every day keeps the number it has always
* had. Once the launch has begun (`today` on or after the launch day), beta days are
* labelled as such so they can't be mistaken for official puzzles. Before that, a
* scheduled launch changes no label: the merged build looks exactly like beta.
*/
function publicNumber(day, config, today) {
	const season = seasonOf(day, config);
	if (season === "s1") {
		const number = dayIndex(day, config.launchDay) + 1;
		return {
			season,
			number,
			label: `No. ${number}`,
			display: `Game ${number}`
		};
	}
	const number = dayIndex(day, EPOCH_DAY) + 1;
	const begun = config.launchDay !== null && (today === void 0 || today >= config.launchDay);
	return {
		season,
		number,
		label: begun ? `Beta No. ${number}` : `No. ${number}`,
		display: begun ? `Beta Game ${number}` : `Game ${number}`
	};
}
/** Publicly playable days. A formal launch retires the beta catalog from discovery and links,
* without deleting saved runs or changing their historical season classification. */
function playableDays(days, today, config) {
	return config.launchDay === null || today < config.launchDay ? [...days] : days.filter((day) => day >= config.launchDay);
}
// src/lib/format.ts
function formatValue(value, step) {
	const d = stepDecimals(step);
	return value.toLocaleString("en-US", {
		minimumFractionDigits: d,
		maximumFractionDigits: d
	});
}
function formatDay(day) {
	return (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		timeZone: "UTC"
	});
}
function jsonStringifyReplacer(_, value) {
	if (typeof value === "bigint") return value.toString();
	return value;
}
var Cached = class {
	constructor(getter) {
		this._getter = getter;
		this._value = void 0;
	}
	get value() {
		const getter = this._getter;
		if (getter !== void 0) {
			this._value = getter();
			this._getter = void 0;
		}
		return this._value;
	}
};
function cached(getter) {
	return new Cached(getter);
}
function nullish(input) {
	return input === null || input === void 0;
}
function cleanRegex(source) {
	const start = source.startsWith("^") ? 1 : 0;
	const end = source.endsWith("$") ? source.length - 1 : source.length;
	return source.slice(start, end);
}
function assignProp(target, prop, value) {
	Object.defineProperty(target, prop, {
		value,
		writable: true,
		enumerable: true,
		configurable: true
	});
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}
function clone(inst, def, params) {
	const cl = new inst._zod.constr(def ?? inst._zod.def);
	if (!def || params?.parent) cl._zod.parent = inst;
	return cl;
}
function normalizeParams(_params) {
	const params = _params;
	if (!params) return {};
	if (typeof params === "string") return { error: () => params };
	if (params?.message !== void 0) {
		if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
		params.error = params.message;
	}
	delete params.message;
	if (typeof params.error === "string") return {
		...params,
		error: () => params.error
	};
	return params;
}
function optionalKeys(shape) {
	return Object.keys(shape).filter((k) => {
		return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
	});
}
function aborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
	return false;
}
function explicitlyAborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
	return false;
}
function prefixIssues(path, issues) {
	return issues.map((iss) => {
		var _a;
		(_a = iss).path ?? (_a.path = []);
		iss.path.unshift(path);
		return iss;
	});
}
function unwrapMessage(message) {
	return typeof message === "string" ? message : message?.message;
}
/** The leading size checks of `defChecks` that set an upper bound, each paired with it. */
function sizeCaps(defChecks) {
	const caps = [];
	for (const ch of defChecks ?? []) {
		const d = ch._zod.def;
		if (!/_(length|size)$|_equals$/.test(d.check)) break;
		const max = d.maximum ?? d.length ?? d.size;
		if (max >= 0) caps.push([max, ch]);
	}
	return caps;
}
function attachSchema(issues, start, inst) {
	var _a;
	for (let i = start; i < issues.length; i++) (_a = issues[i]).schema ?? (_a.schema = inst);
}
function finalizeIssue(iss, ctx, config) {
	var _a;
	const traits = iss.inst?._zod?.traits;
	if (traits?.has("$ZodType")) {
		if (traits.has("$ZodCheck")) (_a = iss).schema ?? (_a.schema = iss.inst);
		else iss.schema = iss.inst;
	}
	const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
	const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
	const full = {};
	for (const k of Object.keys(iss)) {
		if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__") continue;
		full[k] = iss[k];
	}
	full.path ?? (full.path = []);
	full.message = message;
	if (ctx?.reportInput) full.input = iss.input;
	return full;
}
var highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
	const units = str.length;
	if (!highSurrogate.test(str)) return units;
	let count = units;
	for (let i = 0; i < units - 1; i++) if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
		count--;
		i++;
	}
	return count;
}
function getLengthableOrigin(input) {
	if (Array.isArray(input)) return "array";
	if (typeof input === "string") return "string";
	return "unknown";
}
/**
* Installs a trait's members on its prototype. Each value builds that member for the instance on first read; the built value shadows the accessor as an own property, so a detached `const { parse } = schema` keeps working.
*
* Call this from a `proto` initializer, which runs once per prototype — never per instance.
*/
function members(proto, table) {
	for (const key in table) {
		const desc = Object.getOwnPropertyDescriptor(table, key);
		if (desc.get) Object.defineProperty(proto, key, {
			...desc,
			enumerable: false
		});
		else defineBound(proto, key, desc.value);
	}
}
/** Shadows a prototype member with an own value, so a getter that builds from the instance runs once. */
function own$1(inst, key, value, enumerable = true) {
	Object.defineProperty(inst, key, {
		configurable: true,
		writable: true,
		enumerable,
		value
	});
	return value;
}
/** Like {@link own}, for a member that was never an own data property and has to stay out of `Object.keys`. */
function hide(inst, key, value) {
	return own$1(inst, key, value, false);
}
function defineBound(proto, key, fn) {
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			return this == null ? fn : own$1(this, key, fn.bind(this));
		},
		set(value) {
			own$1(this, key, value);
		}
	});
}
/** Returns the prototype to install on, or `undefined` if this group is already installed on it. */
function claim(inst, sentinel) {
	const proto = Object.getPrototypeOf(inst);
	return sentinel in proto ? void 0 : proto;
}
var installing;
var broke = false;
var breaker = {
	configurable: true,
	get() {
		broke = true;
	}
};
/**
* Installs a lazily-derived internal on the `_zod` prototype of `inst`'s
* constructor, computed from the internals object itself and cached there on
* first read. One accessor per constructor rather than one per instance.
*/
function defineLazyInternal(inst, key, compute) {
	const proto = Object.getPrototypeOf(inst._zod);
	if (key in proto && installing !== inst._zod) {
		installing = void 0;
		return;
	}
	installing = inst._zod;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			Object.defineProperty(this, key, breaker);
			const outer = broke;
			broke = false;
			try {
				const value = compute(this);
				if (broke) delete this[key];
				else Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					value
				});
				broke = broke || outer;
				return value;
			} catch (err) {
				delete this[key];
				broke = broke || outer;
				throw err;
			}
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				value
			});
		}
	});
}
/**
* Installs `key` on `inst`'s prototype, computed by `make` on first read and cached there as an own
* data property. One accessor per constructor rather than one per instance, because an own accessor
* puts every instance after the first into v8 dictionary mode. The key doubles as the sentinel.
*/
function installLazyProp(inst, key, make, enumerable) {
	const proto = claim(inst, key);
	if (!proto) return;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			const desc = {
				configurable: true,
				writable: true,
				enumerable,
				value: void 0
			};
			Object.defineProperty(this, key, desc);
			desc.value = make(this);
			Object.defineProperty(this, key, desc);
			return desc.value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				enumerable,
				value
			});
		}
	});
}
// node_modules/zod/v4/core/core.js
var _a;
var _zodDesc = {
	value: void 0,
	enumerable: false
};
var _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
	const E = _E;
	if (E) {
		const saved = E.stackTraceLimit;
		if (typeof saved === "number") {
			try {
				E.stackTraceLimit = 0;
			} catch {
				_E = null;
				return new Definition();
			}
			try {
				return new Definition();
			} finally {
				E.stackTraceLimit = saved;
			}
		}
	}
	return new Definition();
}
/* @__NO_SIDE_EFFECTS__ */
function $constructor(name, initializer, proto, params) {
	const zodProto = {};
	function Internals(def) {
		this.def = def;
		this.constr = _;
		this.traits = /* @__PURE__ */ new Set();
	}
	Internals.prototype = zodProto;
	const protoMembers = proto;
	const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
	function init(inst, def) {
		if (!inst._zod) {
			_zodDesc.value = new Internals(def);
			try {
				Object.defineProperty(inst, "_zod", _zodDesc);
			} finally {
				_zodDesc.value = void 0;
			}
		} else if (inst._zod.traits.has(name)) return;
		inst._zod.traits.add(name);
		initializer(inst, def);
		if (initialized) {
			const own = Object.getPrototypeOf(inst);
			const ctorProto = inst._zod.constr.prototype;
			let up = own;
			while (up && up !== ctorProto) up = Object.getPrototypeOf(up);
			const target = up ?? own;
			if (!initialized.has(target)) {
				initialized.add(target);
				members(target, protoMembers);
			}
		}
		const proto = _.prototype;
		for (const k in proto) {
			if (!Object.prototype.hasOwnProperty.call(proto, k)) continue;
			if (!(k in inst)) inst[k] = proto[k].bind(inst);
		}
	}
	const Parent = params?.Parent ?? Object;
	class Definition extends Parent {}
	Object.defineProperty(Definition, "name", { value: name });
	function _(def) {
		const inst = params?.Parent ? newError(Definition) : this;
		init(inst, def);
		const deferred = inst._zod.deferred;
		if (deferred) {
			for (const fn of deferred) fn();
			inst._zod.deferred = void 0;
		}
		const pp = globalThis.__zod_globalConfig?.postProcessor;
		if (pp) pp(inst);
		return inst;
	}
	Object.defineProperty(_, "init", { value: init });
	Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
		if (params?.Parent && inst instanceof params.Parent) return true;
		return inst?._zod?.traits?.has(name);
	} });
	Object.defineProperty(_, "name", { value: name });
	return _;
}
var $ZodAsyncError = class extends Error {
	constructor() {
		super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
	}
};
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
	if (newConfig) Object.assign(globalConfig, newConfig);
	return globalConfig;
}
// node_modules/zod/v4/core/errors.js
function _getMessage() {
	const internals = this._zod;
	internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
	return internals.message;
}
function _setMessage(value) {
	this._zod.message = value;
}
var _messageDesc = {
	get: _getMessage,
	set: _setMessage,
	enumerable: true,
	configurable: true
};
var _issuesDesc = {
	value: void 0,
	enumerable: false
};
var _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
var initializer = (inst, def) => {
	inst.name = "$ZodError";
	_issuesDesc.value = def;
	Object.defineProperty(inst, "issues", _issuesDesc);
	_issuesDesc.value = void 0;
	Object.defineProperty(inst, "message", _messageDesc);
	const proto = Object.getPrototypeOf(inst);
	if (!_installedToString.has(proto)) {
		_installedToString.add(proto);
		Object.defineProperty(proto, "toString", {
			configurable: true,
			enumerable: false,
			get() {
				const value = () => this.message;
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
				return value;
			},
			set(value) {
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
			}
		});
	}
};
var $ZodRealError = /* @__PURE__ */ $constructor("$ZodError", initializer, void 0, { Parent: Error });
// node_modules/zod/v4/core/parse.js
var _parse = (_Err) => {
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: false
		} : { async: false };
		const result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) throw new $ZodAsyncError();
		if (result.issues.length) {
			const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, _params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
var parse = /* @__PURE__*/ _parse($ZodRealError);
var _parseAsync = (_Err) => {
	const fn = async (schema, value, _ctx, params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: true
		} : { async: true };
		let result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) result = await result;
		if (result.issues.length) {
			const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
var parseAsync = /* @__PURE__*/ _parseAsync($ZodRealError);
var _safeParse = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
var safeParse = /* @__PURE__*/ _safeParse($ZodRealError);
function failure(Err, issues, ctx) {
	let error;
	return {
		success: false,
		get error() {
			if (!error) {
				error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
				issues = void 0;
				ctx = void 0;
			}
			return error;
		},
		set error(e) {
			error = e;
			issues = void 0;
			ctx = void 0;
		}
	};
}
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
var safeParseAsync = /* @__PURE__*/ _safeParseAsync($ZodRealError);
// node_modules/zod/v4/core/regexes.js
var anyString = /^[\s\S]{0,}$/;
var number$1 = /^-?\d+(?:\.\d+)?$/;
// node_modules/zod/v4/core/checks.js
var $ZodCheck = /*@__PURE__*/ $constructor("$ZodCheck", (inst, def) => {
	var _a;
	inst._zod ?? (inst._zod = {});
	inst._zod.def = def;
	(_a = inst._zod).onattach ?? (_a.onattach = []);
});
/** Default `when` for length-based checks: run only on non-nullish values with a `length`. */
var _whenHasLength = (payload) => {
	const val = payload.value;
	return !nullish(val) && val.length !== void 0;
};
var $ZodCheckMaxLength = /*@__PURE__*/ $constructor("$ZodCheckMaxLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckMinLength = /*@__PURE__*/ $constructor("$ZodCheckMinLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckStringFormat = /*@__PURE__*/ $constructor("$ZodCheckStringFormat", (inst, def) => {
	var _a, _b;
	$ZodCheck.init(inst, def);
	if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			...def.pattern ? { pattern: def.pattern.toString() } : {},
			inst,
			continue: !def.abort
		});
	});
	else (_b = inst._zod).check ?? (_b.check = () => {});
});
var $ZodCheckRegex = /*@__PURE__*/ $constructor("$ZodCheckRegex", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "regex",
			input: payload.value,
			pattern: def.pattern.toString(),
			inst,
			continue: !def.abort
		});
	};
});
// node_modules/zod/v4/core/versions.js
var version = {
	major: 4,
	minor: 6,
	patch: 7
};
// node_modules/zod/v4/core/schemas.js
var $ZodType = /*@__PURE__*/ $constructor("$ZodType", (inst, def) => {
	var _a;
	inst ?? (inst = {});
	inst._zod.def = def;
	inst._zod.bag = inst._zod.bag || {};
	inst._zod.version = version;
	const defChecks = inst._zod.def.checks;
	const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
	for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
	if (checks.length === 0) {
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred?.push(() => {
			inst._zod.run = inst._zod.parse;
		});
	} else {
		const runChecks = (payload, checks, ctx) => {
			if (payload.memo) return payload;
			let isAborted = aborted(payload);
			let asyncResult;
			for (const ch of checks) {
				if (ch._zod.def.when) {
					if (explicitlyAborted(payload)) continue;
					if (!ch._zod.def.when(payload)) continue;
				} else if (isAborted) continue;
				const currLen = payload.issues.length;
				const _ = ch._zod.check(payload);
				if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
				if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
					await _;
					if (payload.issues.length === currLen) return;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				});
				else {
					if (payload.issues.length === currLen) continue;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				}
			}
			if (asyncResult) return asyncResult.then(() => {
				return payload;
			});
			return payload;
		};
		const handleCanaryResult = (canary, payload, ctx) => {
			if (aborted(canary)) {
				canary.aborted = true;
				return canary;
			}
			const checkResult = runChecks(payload, checks, ctx);
			if (checkResult instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
			}
			return inst._zod.parse(checkResult, ctx);
		};
		inst._zod.run = (payload, ctx) => {
			if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
			if (ctx.direction === "backward") {
				const canary = inst._zod.parse({
					value: payload.value,
					issues: []
				}, {
					...ctx,
					skipChecks: true
				});
				if (canary instanceof Promise) return canary.then((canary) => {
					return handleCanaryResult(canary, payload, ctx);
				});
				return handleCanaryResult(canary, payload, ctx);
			}
			const result = inst._zod.parse(payload, ctx);
			if (result instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return result.then((result) => runChecks(result, checks, ctx));
			}
			return runChecks(result, checks, ctx);
		};
	}
}, {
	get "~standard"() {
		return hide(this, "~standard", standardProps(this));
	},
	set "~standard"(value) {
		own$1(this, "~standard", value);
	}
});
/** The Standard Schema surface for `inst`. Shared so wrappers can extend it without forcing it. */
var toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync(inst, value) {
	const ctx = { async: true };
	return toStandardResult(await inst._zod.run({
		value,
		issues: []
	}, ctx), ctx);
}
function standardProps(inst) {
	return {
		validate: (value) => {
			const ctx = { async: false };
			try {
				const r = inst._zod.run({
					value,
					issues: []
				}, ctx);
				if (!(r instanceof Promise)) return toStandardResult(r, ctx);
			} catch (_) {}
			return validateAsync(inst, value);
		},
		vendor: "zod",
		version: 1
	};
}
var $ZodString = /*@__PURE__*/ $constructor("$ZodString", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = def.pattern ?? anyString;
	inst._zod.parse = (payload, _) => {
		if (def.coerce) try {
			payload.value = String(payload.value);
		} catch (_) {}
		if (typeof payload.value === "string") return payload;
		payload.issues.push({
			expected: "string",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
var $ZodNumber = /*@__PURE__*/ $constructor("$ZodNumber", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = number$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Number(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
		const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
		payload.issues.push({
			expected: "number",
			code: "invalid_type",
			input,
			inst,
			...received ? { received } : {}
		});
		return payload;
	};
});
function capSize(inst, size) {
	const caps = sizeCaps(inst._zod.def.checks);
	if (!caps.length) return;
	const cap = Math.min(...caps.map((c) => c[0]));
	const parse = inst._zod.parse;
	inst._zod.parse = (payload, ctx) => {
		const n = size(payload.value);
		if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
			for (const [max, ch] of sizeCaps(inst._zod.def.checks)) if (n > max && ch._zod.def.when(payload)) {
				const start = payload.issues.length;
				ch._zod.check(payload);
				payload.issues[start].continue = false;
				attachSchema(payload.issues, start, inst);
				return payload;
			}
		}
		return parse(payload, ctx);
	};
}
var arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
var $ZodArray = /*@__PURE__*/ $constructor("$ZodArray", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				expected: "array",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
		const proms = [];
		const abortEarly = ctx?.abortEarly;
		for (let i = 0; i < input.length; i++) {
			const item = input[i];
			const result = def.element._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
			else {
				handleArrayResult(result, payload, i);
				if (abortEarly && result.issues.length !== 0 && aborted(result)) break;
			}
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
	capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key, input, optin, optout) {
	const isPresent = key in input;
	const isOptionalOut = optout === "optional";
	if (!isPresent && isOptionalOut && optin === "optional") return;
	if (result.issues.length) {
		if (optin !== void 0 && isOptionalOut && !isPresent) return;
		final.issues.push(...prefixIssues(key, result.issues));
	}
	if (!isPresent && optin === void 0) {
		if (!result.issues.length) final.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: void 0,
			path: [key]
		});
		return;
	}
	if (result.value === void 0) {
		if (isPresent || optin === "defaulted" && !isOptionalOut) final.value[key] = void 0;
	} else final.value[key] = result.value;
}
var NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
	const keys = Object.keys(def.shape);
	const ownSymbols = Object.getOwnPropertySymbols(def.shape);
	const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
	const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
	for (const k of allKeys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
	const okeys = optionalKeys(def.shape);
	return {
		...def,
		allKeys,
		symbolKeys,
		keySet: new Set(keys),
		numKeys: keys.length,
		optionalKeys: new Set(okeys)
	};
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
	const unrecognized = [];
	const keySet = def.keySet;
	const _catchall = def.catchall._zod;
	const t = _catchall.def.type;
	const optin = _catchall.optin;
	const optout = _catchall.optout;
	let seen = 0;
	for (const key in input) {
		if (abortEarly && payload.issues.length !== seen) {
			if (aborted(payload, seen)) break;
			seen = payload.issues.length;
		}
		if (keySet.has(key)) continue;
		if (key === "__proto__") {
			if (t === "never") unrecognized.push(key);
			continue;
		}
		if (t === "never") {
			unrecognized.push(key);
			continue;
		}
		const r = _catchall.run({
			value: input[key],
			issues: []
		}, ctx);
		if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
		else handlePropertyResult(r, payload, key, input, optin, optout);
	}
	if (unrecognized.length) payload.issues.push({
		code: "unrecognized_keys",
		keys: unrecognized,
		input,
		inst,
		continue: true
	});
	if (!proms.length) return payload;
	return Promise.all(proms).then(() => {
		return payload;
	});
}
var $ZodObject = /*@__PURE__*/ $constructor("$ZodObject", (inst, def) => {
	$ZodType.init(inst, def);
	const desc = Object.getOwnPropertyDescriptor(def, "shape");
	const sh = desc?.get ? desc.get.raw : def.shape ?? {};
	if (sh) {
		const get = () => {
			const newSh = { ...sh };
			Object.defineProperty(def, "shape", { value: newSh });
			get.raw = newSh;
			return newSh;
		};
		get.raw = sh;
		Object.defineProperty(def, "shape", { get });
	}
	const _normalized = cached(() => normalizeDef(def));
	defineLazyInternal(inst, "propValues", (zod) => {
		const shape = zod.def.shape;
		const propValues = {};
		for (const key in shape) {
			const field = shape[key]._zod;
			if (field.values) {
				if (!Object.prototype.hasOwnProperty.call(propValues, key)) assignProp(propValues, key, /* @__PURE__ */ new Set());
				for (const v of field.values) propValues[key].add(v);
				if (field.optin !== void 0) propValues[key].add(void 0);
			}
		}
		return propValues;
	});
	const isObject$1 = isObject;
	const catchall = def.catchall;
	let value;
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$1(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
		const proms = [];
		const shape = value.shape;
		const abortEarly = ctx?.abortEarly;
		let seen = payload.issues.length;
		for (const key of value.allKeys) {
			if (abortEarly && payload.issues.length !== seen) {
				if (aborted(payload, seen)) break;
				seen = payload.issues.length;
			}
			if (key === "__proto__") continue;
			const el = shape[key];
			const optin = el._zod.optin;
			const optout = el._zod.optout;
			const r = el._zod.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
			else handlePropertyResult(r, payload, key, input, optin, optout);
		}
		if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
		return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
	};
});
var $ZodNullable = /*@__PURE__*/ $constructor("$ZodNullable", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
	});
	defineLazyInternal(inst, "values", (zod) => {
		return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === null) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
// node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
	if (def.checks) def.checks = [...def.checks];
	return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
	return new Class(snapshotChecks({
		type: "string",
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
	return new Class(snapshotChecks({
		type: "number",
		checks: [],
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
	return new $ZodCheckMaxLength({
		check: "max_length",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
	return new $ZodCheckMinLength({
		check: "min_length",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
	return new $ZodCheckRegex({
		check: "string_format",
		format: "regex",
		...normalizeParams(params),
		pattern
	});
}
// node_modules/zod/v4/mini/schemas.js
var ZodMiniType = /*@__PURE__*/ $constructor("ZodMiniType", (inst, def) => {
	if (!inst._zod) throw new Error("Uninitialized schema in ZodMiniType.");
	$ZodType.init(inst, def);
	inst.def = def;
	inst.type = def.type;
}, {
	get with() {
		return this.check;
	},
	set with(value) {
		own$1(this, "with", value);
	},
	parse(data, params) {
		return parse(this, data, params, { callee: this.parse });
	},
	parseAsync(data, params) {
		return parseAsync(this, data, params, { callee: this.parseAsync });
	},
	safeParse(data, params) {
		return safeParse(this, data, params);
	},
	safeParseAsync(data, params) {
		return safeParseAsync(this, data, params);
	},
	check(...checks) {
		const def = this.def;
		return this.clone({
			...def,
			checks: [...def.checks ?? [], ...checks.map((ch) => typeof ch === "function" ? { _zod: {
				check: ch,
				def: { check: "custom" },
				onattach: []
			} } : ch)]
		}, { parent: true });
	},
	clone(_def, params) {
		return clone(this, _def, params);
	},
	brand() {
		return this;
	},
	register(reg, meta) {
		reg.add(this, meta);
		return this;
	},
	apply(fn, ...args) {
		return args.length === 0 ? fn(this) : fn(this, ...args);
	}
});
var ZodMiniString = /*@__PURE__*/ $constructor("ZodMiniString", (inst, def) => {
	$ZodString.init(inst, def);
	ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function string(params) {
	return /* @__PURE__ */ _string(ZodMiniString, params);
}
var ZodMiniNumber = /*@__PURE__*/ $constructor("ZodMiniNumber", (inst, def) => {
	$ZodNumber.init(inst, def);
	ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function number(params) {
	return /* @__PURE__ */ _number(ZodMiniNumber, params);
}
var ZodMiniArray = /*@__PURE__*/ $constructor("ZodMiniArray", (inst, def) => {
	$ZodArray.init(inst, def);
	ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function array(element, params) {
	return new ZodMiniArray({
		type: "array",
		element,
		...normalizeParams(params)
	});
}
var ZodMiniObject = /*@__PURE__*/ $constructor("ZodMiniObject", (inst, def) => {
	$ZodObject.init(inst, def);
	ZodMiniType.init(inst, def);
	installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
});
// @__NO_SIDE_EFFECTS__
function object(shape, params) {
	return new ZodMiniObject({
		type: "object",
		shape: shape ?? {},
		...normalizeParams(params)
	});
}
var ZodMiniNullable = /*@__PURE__*/ $constructor("ZodMiniNullable", (inst, def) => {
	$ZodNullable.init(inst, def);
	ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function nullable(innerType) {
	return new ZodMiniNullable({
		type: "nullable",
		innerType
	});
}
// src/content/formats.ts
/**
* Question formats. Every format is answered with the same brackets, scored by the
* same formula, on the same 24-second clock: a format only changes what the player is
* shown before the lock and how the reveal explains the answer.
*
* Taxonomy v2 (V5.2) has three player-facing formats (`PLAYER_FORMATS`):
* - `recall`: a clear numerical question on its own. The answer may still be computed
*   from verified figures (a gap, a share, a rank); that is the underlying statistic,
*   not a separate format.
* - `reference`: the prompt gives a related verified figure that genuinely helps the
*   player reason toward the answer.
* - `missing-point`: a small chart of related verified observations with one gap; the
*   gap is the answer and fills in on reveal.
*
* `FORMATS` is the storage schema and still lists V5/V5.1's four retired formats
* (`RETIRED_FORMATS`), because published beta day files, saved runs and Survival's
* reserve keep the label they were played with. Official slates never use them.
*/
var PLAYER_FORMATS = [
	"recall",
	"reference",
	"missing-point"
];
var RETIRED_FORMATS = [
	"difference",
	"ratio",
	"ranking",
	"trajectory"
];
[...PLAYER_FORMATS, ...RETIRED_FORMATS];
var text = (min, max) => (/* @__PURE__ */ string()).check(/* @__PURE__ */ _minLength(min), /* @__PURE__ */ _maxLength(max));
/** One bar of a missing-point chart. `value` is null for the hidden observation only. */
var ChartPointSchema = /* @__PURE__ */ object({
	label: text(1, 14),
	value: /* @__PURE__ */ nullable(/* @__PURE__ */ number())
});
text(3, 48), text(1, 16), (/* @__PURE__ */ array(ChartPointSchema)).check(/* @__PURE__ */ _minLength(3), /* @__PURE__ */ _maxLength(7));
text(2, 40), text(4, 12), (/* @__PURE__ */ array(text(2, 60))).check(/* @__PURE__ */ _maxLength(4)), (/* @__PURE__ */ array((/* @__PURE__ */ string()).check(/* @__PURE__ */ _regex(/^[a-z0-9-]+$/)))).check(/* @__PURE__ */ _maxLength(7));
// src/content/teaching.ts
var WIKI$1 = "Wikipedia contributors (CC BY-SA 4.0)";
var VERIFIED$1 = {
	on: "2026-11-26",
	by: "Stat Window teaching inventory, from verified facts"
};
/**
* The single source of truth for format help, keyed by the player formats. `satisfies`
* makes a new player format fail to compile until it has help text and an example.
*/
var FORMAT_GUIDE = {
	recall: {
		label: "Straight recall",
		tip: "Check the units. A season total and a per-game average can be far apart.",
		example: {
			id: "teach-recall-kobe-12-threes",
			basis: { fact: "nba-kobe03-threes" },
			why: "Use a single-game scale for this one. You’re estimating Kobe’s made threes against Seattle.",
			question: {
				id: "teach-recall-kobe-12-threes",
				sport: "NBA",
				prompt: "On January 7, 2003, Kobe Bryant set the NBA record for threes in a game. How many did he make?",
				context: "Los Angeles Lakers · 2002–03 regular season",
				answer: 12,
				unit: {
					singular: "three-pointer",
					plural: "three-pointers"
				},
				min: 7,
				max: 26,
				step: 1,
				note: "12, a record at the time.",
				source: {
					name: WIKI$1,
					url: "https://en.wikipedia.org/wiki/Kobe_Bryant",
					quote: "He broke an NBA record for three-pointers on January 7, 2003, when he made 12 against the Seattle SuperSonics."
				},
				verified: VERIFIED$1,
				meta: {
					format: "recall",
					family: "threes-game",
					era: "2000s",
					subjects: ["Kobe Bryant", "Los Angeles Lakers"],
					supports: []
				}
			}
		}
	},
	reference: {
		label: "Reference figure",
		tip: "Start with the number in the prompt. How much higher or lower would you put the answer?",
		example: {
			id: "teach-reference-dirk-wilt-free-throws",
			basis: {
				fact: "nba-dirk11-24-ft",
				references: ["nba-wilt-100-ftm"]
			},
			why: "Wilt made 28. Dirk finished four short of that mark without missing a free throw.",
			question: {
				id: "teach-reference-dirk-wilt-free-throws",
				sport: "NBA",
				prompt: "Wilt Chamberlain made 28 free throws in his 100-point game. In the 2011 West finals, how many did Dirk Nowitzki make without a miss?",
				context: "2011 West finals · Game 1 · vs Oklahoma City",
				answer: 24,
				unit: {
					singular: "free throw",
					plural: "free throws"
				},
				min: 14,
				max: 44,
				step: 1,
				note: "24 of 24, a playoff record.",
				source: {
					name: WIKI$1,
					url: "https://en.wikipedia.org/wiki/2010%E2%80%9311_Dallas_Mavericks_season",
					quote: "set a playoff record for most free throws made without a miss with 24, previously held by"
				},
				verified: VERIFIED$1,
				meta: {
					format: "reference",
					family: "free-throws",
					era: "cross-era",
					subjects: ["Dirk Nowitzki", "Dallas Mavericks"],
					supports: ["nba-wilt-100-ftm"]
				}
			}
		}
	},
	"missing-point": {
		label: "Missing data point",
		tip: "The bars share a scale. Use the labeled bars to place your window on the dashed one.",
		example: {
			id: "teach-missing-best-records",
			basis: {
				fact: "nba-celtics24-wins",
				chart: [
					{
						label: "Lakers ’87",
						fact: "nba-lakers87-wins"
					},
					{
						label: "Suns ’93",
						fact: "nba-suns93-regular-wins"
					},
					{
						label: "Kings ’02",
						fact: "nba-kings02-regular-wins"
					},
					{
						label: "Bucks ’19",
						fact: "nba-bucks19-season-wins"
					},
					{
						label: "Celtics ’24",
						fact: "nba-celtics24-wins"
					}
				]
			},
			why: "The four known league-best teams won 60 to 65 games. That cluster is your guide for the hidden bar; the Celtics landed inside it.",
			question: {
				id: "teach-missing-best-records",
				sport: "NBA",
				prompt: "Each bar is a team with the NBA’s best regular-season record. How many games did the 2023–24 Celtics win?",
				context: "League-best records · seasons labelled by the year they ended",
				answer: 64,
				unit: {
					singular: "win",
					plural: "wins"
				},
				min: 50,
				max: 82,
				step: 1,
				note: "64–18, the NBA’s best.",
				source: {
					name: WIKI$1,
					url: "https://en.wikipedia.org/wiki/2023%E2%80%9324_Boston_Celtics_season",
					quote: "The Celtics had the best record (64–18) in the NBA"
				},
				verified: VERIFIED$1,
				chart: {
					title: "Wins by the league’s best regular-season team",
					unit: "wins",
					points: [
						{
							label: "Lakers ’87",
							value: 65
						},
						{
							label: "Suns ’93",
							value: 62
						},
						{
							label: "Kings ’02",
							value: 61
						},
						{
							label: "Bucks ’19",
							value: 60
						},
						{
							label: "Celtics ’24",
							value: null
						}
					]
				},
				meta: {
					format: "missing-point",
					family: "wins-season",
					era: "cross-era",
					subjects: ["Boston Celtics"],
					supports: [
						"nba-lakers87-wins",
						"nba-suns93-regular-wins",
						"nba-kings02-regular-wins",
						"nba-bucks19-season-wins"
					]
				}
			}
		}
	}
};
PLAYER_FORMATS.map((f) => FORMAT_GUIDE[f].example);
/**
* The first-play walkthrough: the easy, real Warriors 73-win question kept from the
* beta onboarding (it predates this inventory and is not in data/nba/facts.json). The
* 73–9 record is printed in a verified source quote in the fact database; the test
* checks that, and that no scheduled question asks for it.
*/
var CORE_INTRO = {
	id: "teach-intro-warriors-73",
	basis: {},
	why: "The Warriors finished 73–9, setting the NBA record for regular-season wins.",
	question: {
		id: "teach-intro-warriors-73",
		sport: "NBA",
		prompt: "How many regular-season games did the 2015–16 Golden State Warriors win?",
		context: "Golden State Warriors · 2015–16 · 82 games",
		answer: 73,
		unit: {
			singular: "win",
			plural: "wins"
		},
		min: 0,
		max: 82,
		step: 1,
		note: "The Warriors finished 73–9, setting the NBA record for regular-season wins.",
		source: {
			name: WIKI$1,
			url: "https://en.wikipedia.org/wiki/2015%E2%80%9316_Golden_State_Warriors_season",
			quote: "finishing with a record of 73–9"
		},
		verified: VERIFIED$1,
		meta: {
			format: "recall",
			family: "wins-season",
			era: "2010s",
			subjects: ["Golden State Warriors"],
			supports: []
		}
	}
};
// src/content/promo.ts
var WIKI = "Wikipedia contributors (CC BY-SA 4.0)";
var VERIFIED = {
	on: "2026-12-03",
	by: "Stat Window promo inventory, from verified facts"
};
var VERIFIED_V2 = {
	on: "2026-12-04",
	by: "Stat Window promo inventory, from verified facts"
};
/** Beta dailies re-used verbatim from data/nba/facts.json (prompt, range, source and reveal). */
var GRIZZLIES_MARGIN = {
	id: "teach-promo-grizzlies-margin",
	basis: { fact: "nba-grizzlies21-margin" },
	why: "73, winning 152–79.",
	question: {
		id: "teach-promo-grizzlies-margin",
		sport: "NBA",
		prompt: "Memphis beat Oklahoma City on December 2, 2021 by the largest margin in NBA history. How many points?",
		context: "Grizzlies vs Thunder · 2021–22",
		answer: 73,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 25,
		max: 100,
		step: 1,
		note: "73, winning 152–79.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/List_of_NBA_regular_season_records",
			quote: "152–79 on December 2, 2021",
			derivation: "152 − 79 = 73"
		},
		verified: VERIFIED,
		meta: {
			format: "recall",
			family: "margin",
			era: "2020s",
			subjects: ["Memphis Grizzlies", "Oklahoma City Thunder"],
			supports: []
		}
	}
};
var LEBRON_KYRIE_G5 = {
	id: "teach-promo-lebron-kyrie-game-5",
	basis: { fact: "nba-lebron-kyrie16-g5-combined-82" },
	why: "82 combined. They became the first Finals teammates to each reach 40.",
	question: {
		id: "teach-promo-lebron-kyrie-game-5",
		sport: "NBA",
		prompt: "Down 3–1 in the 2016 Finals, how many points did LeBron and Kyrie combine for in Game 5?",
		context: "LeBron James + Kyrie Irving · Cleveland · Finals 2016",
		answer: 82,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 30,
		max: 110,
		step: 1,
		note: "82 combined. They became the first Finals teammates to each reach 40.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2016_NBA_Finals",
			quote: "James and Irving each scored 41 points to become the first teammates in Finals history to score 40 or more in the same game.",
			derivation: "LeBron 41 + Kyrie 41 = 82 points combined, both figures in the cited sentence."
		},
		verified: VERIFIED,
		story: {
			kind: "significance",
			text: "LeBron James was later named the unanimous Finals MVP.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/2016_NBA_Finals",
				quote: "LeBron James was named the unanimous Finals MVP"
			}
		},
		meta: {
			format: "recall",
			family: "points-combined",
			era: "2010s",
			subjects: [
				"LeBron James",
				"Kyrie Irving",
				"Cleveland Cavaliers"
			],
			supports: []
		}
	}
};
var MAGIC_ROOKIE_G6 = {
	id: "teach-promo-magic-rookie-game-6",
	basis: { fact: "nba-magic80-g6-points" },
	why: "42, and he made all 14 of his free throws.",
	question: {
		id: "teach-promo-magic-rookie-game-6",
		sport: "NBA",
		prompt: "As a rookie in the title-clinching Game 6 of the 1980 Finals, how many points did Magic Johnson score?",
		context: "1980 NBA Finals · Game 6 · Lakers vs 76ers",
		answer: 42,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 0,
		max: 50,
		step: 1,
		note: "42, and he made all 14 of his free throws.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/1980_NBA_Finals",
			quote: "Magic Johnson scored 42 points, including all 14 of his free-throw attempts."
		},
		verified: VERIFIED,
		story: {
			kind: "context",
			text: "He was only 20 years old, and had left college after two seasons.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/1980_NBA_Finals",
				quote: "he was an NBA rookie—and, indeed, one who had left college after only two years, and was only 20 years old."
			}
		},
		meta: {
			format: "recall",
			family: "points-game",
			era: "1980s",
			subjects: ["Magic Johnson", "Los Angeles Lakers"],
			supports: []
		}
	}
};
/**
* A link-only example from a played daily, in that daily's own words. The reveal doubles as the
* worked explanation, as in the three examples above.
*/
function promoExample(e) {
	return {
		id: e.id,
		basis: e.basis,
		why: e.question.note,
		question: {
			id: e.id,
			sport: "NBA",
			...e.question,
			verified: VERIFIED_V2
		}
	};
}
var WILT_AVERAGE = promoExample({
	id: "teach-promo-wilt-1962-scoring-average",
	basis: { fact: "nba-wilt62-ppg" },
	question: {
		prompt: "What was Wilt Chamberlain's scoring average over the 1961–62 regular season?",
		context: "Philadelphia Warriors · 1961–62 · 80 games",
		answer: 50.4,
		unit: {
			singular: "point per game",
			plural: "points per game"
		},
		min: 38,
		max: 70,
		step: .1,
		note: "50.4 points per game, a single-season record.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game",
			quote: "Chamberlain averaged a single-season record 50.4 points per game"
		},
		story: {
			kind: "context",
			text: "In his first NBA season he had been named both Rookie of the Year and MVP.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain",
				quote: "he was named both Rookie of the Year and MVP that season."
			}
		},
		meta: {
			format: "recall",
			family: "scoring-average",
			era: "1960s",
			subjects: ["Wilt Chamberlain", "Philadelphia Warriors"],
			supports: []
		}
	}
});
var WILT_CROWD = promoExample({
	id: "teach-promo-wilt-big-night-crowd",
	basis: { fact: "nba-wilt-100-crowd" },
	question: {
		prompt: "How many paying spectators watched Wilt Chamberlain's 100-point game?",
		context: "Philadelphia vs New York · March 2, 1962",
		answer: 4124,
		unit: {
			singular: "spectator",
			plural: "spectators"
		},
		min: 2e3,
		max: 17e3,
		step: 100,
		note: "Only 4,124 paid to get in.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game",
			quote: "only 4,124 spectators paid to see the game"
		},
		story: {
			kind: "context",
			text: "The game was played at Hershey Sports Arena, an old, drafty gym built for ice hockey.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/Wilt_Chamberlain%27s_100-point_game",
				quote: "The game was played at Hershey Sports Arena, an old, drafty gym originally built for ice hockey."
			}
		},
		meta: {
			format: "recall",
			family: "attendance",
			era: "1960s",
			subjects: [
				"Wilt Chamberlain",
				"Philadelphia Warriors",
				"New York Knicks"
			],
			supports: []
		}
	}
});
var BAYLOR_RECORD = promoExample({
	id: "teach-promo-elgin-baylor-scoring-record",
	basis: { fact: "nba-baylor60-71" },
	question: {
		prompt: "Elgin Baylor set the NBA single-game scoring record on November 15, 1960. How many points did he score?",
		context: "Los Angeles Lakers · 1960–61",
		answer: 71,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 45,
		max: 110,
		step: 1,
		note: "71, a record until Wilt passed it the next season.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/Elgin_Baylor",
			quote: "On November 15 of the 1960–61 season, Baylor set an NBA scoring record when he scored 71 points in a victory"
		},
		story: {
			kind: "significance",
			text: "He is often listed as the greatest NBA player never to win a championship.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/Elgin_Baylor",
				quote: "He is often listed as the greatest NBA player never to win a championship"
			}
		},
		meta: {
			format: "recall",
			family: "points-game",
			era: "1960s",
			subjects: ["Elgin Baylor", "Los Angeles Lakers"],
			supports: []
		}
	}
});
var CELTICS_STREAK = promoExample({
	id: "teach-promo-celtics-title-streak",
	basis: { fact: "nba-celtics-eight-straight" },
	question: {
		prompt: "Starting in 1959, how many NBA titles in a row did Boston win?",
		context: "Boston Celtics · from 1958–59",
		answer: 8,
		unit: {
			singular: "title",
			plural: "titles"
		},
		min: 2,
		max: 16,
		step: 1,
		note: "Eight straight.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/1993_NBA_Finals",
			quote: "Boston Celtics won eight in a row from 1959 to 1966."
		},
		story: {
			kind: "relationship",
			text: "No team won even three straight titles again until Chicago completed its first three-peat in 1993.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/1993_NBA_Finals",
				quote: "No team had won a third consecutive NBA title since the Boston Celtics won eight in a row from 1959 to 1966."
			}
		},
		meta: {
			format: "recall",
			family: "titles",
			era: "1960s",
			subjects: ["Boston Celtics"],
			supports: []
		}
	}
});
var WEST_1969 = promoExample({
	id: "teach-promo-jerry-west-1969-finals",
	basis: { fact: "nba-west69-g1" },
	question: {
		prompt: "In Game 1 of the 1969 Finals, how many points did Jerry West score against Boston?",
		context: "1969 NBA Finals · Game 1 · vs Celtics",
		answer: 53,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 35,
		max: 85,
		step: 1,
		note: "53, in a Lakers win.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/1969_NBA_Finals",
			quote: "He used this freedom to score 53 points on opposing guards"
		},
		story: {
			kind: "record",
			text: "West was named Finals MVP, still the only time it has gone to a player on the losing team.",
			source: {
				name: WIKI,
				url: "https://en.wikipedia.org/wiki/1969_NBA_Finals",
				quote: "it remains the only time in NBA Finals history that the MVP was awarded to a player on the losing team."
			}
		},
		meta: {
			format: "recall",
			family: "points-game",
			era: "1960s",
			subjects: [
				"Jerry West",
				"Los Angeles Lakers",
				"Boston Celtics"
			],
			supports: []
		}
	}
});
var MAGIC_ASSISTS = promoExample({
	id: "teach-promo-magic-finals-assists-record",
	basis: { fact: "nba-magic84-assists" },
	question: {
		prompt: "Magic Johnson set the NBA Finals record for assists in a game in 1984. How many did he dish out?",
		context: "1984 NBA Finals · Game 3 · vs Boston",
		answer: 21,
		unit: {
			singular: "assist",
			plural: "assists"
		},
		min: 12,
		max: 38,
		step: 1,
		note: "21 assists in Game 3.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/1984_NBA_Finals",
			quote: "Magic Johnson dished out 21 assists, an NBA Finals record."
		},
		meta: {
			format: "recall",
			family: "assists-game",
			era: "1980s",
			subjects: [
				"Magic Johnson",
				"Los Angeles Lakers",
				"Boston Celtics"
			],
			supports: []
		}
	}
});
var STOCKTON_ASSISTS = promoExample({
	id: "teach-promo-stockton-assists-record",
	basis: { fact: "nba-stockton90-apg" },
	question: {
		prompt: "In 1989–90 John Stockton set the NBA record for assists per game in a season. What was it?",
		context: "Utah Jazz · 1989–90",
		answer: 14.5,
		unit: {
			singular: "assist per game",
			plural: "assists per game"
		},
		min: 9,
		max: 22,
		step: .1,
		note: "14.5 a game.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/John_Stockton",
			quote: "As of 2019, Stockton also held the record for assists-per-game average over one season (14.5 in 1990)."
		},
		meta: {
			format: "recall",
			family: "assists-average",
			era: "1980s",
			subjects: ["John Stockton", "Utah Jazz"],
			supports: []
		}
	}
});
var STOCKTON_MISSED = promoExample({
	id: "teach-promo-stockton-games-missed",
	basis: { fact: "nba-stockton-missed" },
	question: {
		prompt: "Over 19 seasons, how many games did John Stockton miss?",
		context: "Utah Jazz · 1984–2003",
		answer: 22,
		unit: {
			singular: "game",
			plural: "games"
		},
		min: 0,
		max: 120,
		step: 1,
		note: "22 in 19 seasons; he retired as the NBA's career leader in both assists and steals.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/John_Stockton",
			quote: "missing only 22 games in his 19-season career and playing every game of 17 seasons"
		},
		meta: {
			format: "recall",
			family: "games-missed",
			era: "2000s",
			subjects: ["John Stockton", "Utah Jazz"],
			supports: []
		}
	}
});
var JAZZ_COMEBACK = promoExample({
	id: "teach-promo-jazz-record-comeback",
	basis: { fact: "nba-jazz96-comeback" },
	question: {
		prompt: "Utah set the record for the largest comeback in NBA history against Denver in 1996. How many points did the Jazz trail by?",
		context: "Jazz vs Nuggets · November 27, 1996",
		answer: 36,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 10,
		max: 52,
		step: 1,
		note: "36, down 70–34 late in the first half.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/List_of_NBA_regular_season_records",
			quote: "Utah trailed 70–34 with 20 seconds left in the 1st half, but outscored Denver 73–33",
			derivation: "70 − 34 = 36"
		},
		meta: {
			format: "recall",
			family: "comeback",
			era: "1990s",
			subjects: ["Utah Jazz", "Denver Nuggets"],
			supports: []
		}
	}
});
var ANDERSON_FREE_THROWS = promoExample({
	id: "teach-promo-nick-anderson-free-throws",
	basis: { fact: "nba-anderson95-ft" },
	question: {
		prompt: "Late in Game 1 of the 1995 Finals, Nick Anderson missed how many free throws in a row?",
		context: "1995 NBA Finals · Game 1 · vs Houston",
		answer: 4,
		unit: {
			singular: "free throw",
			plural: "free throws"
		},
		min: 0,
		max: 8,
		step: 1,
		note: "Four, and Houston won in overtime.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/1995_NBA_Finals",
			quote: "Nick Anderson missed four consecutive free throws in the closing seconds of the game"
		},
		meta: {
			format: "recall",
			family: "free-throws",
			era: "1990s",
			subjects: [
				"Nick Anderson",
				"Orlando Magic",
				"Houston Rockets"
			],
			supports: []
		}
	}
});
var LAKERS_BLAZERS_G7 = promoExample({
	id: "teach-promo-lakers-blazers-2000-game-7",
	basis: { fact: "nba-lakers00-portland-g7-comeback" },
	question: {
		prompt: "In Game 7 of the 2000 West finals, how many points did Kobe and Shaq's Lakers trail Portland by before their comeback?",
		context: "Lakers vs Trail Blazers · 2000 West finals",
		answer: 16,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 2,
		max: 52,
		step: 1,
		note: "Portland led 71–55 with a Finals trip at stake; Kobe's alley-oop to Shaq capped the Lakers' rally.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2000_NBA_playoffs",
			quote: "In Game 7, the Lakers overcame a 16-point deficit (71–55) and sealed the victory with Kobe Bryant delivering an alley-oop to Shaquille O'Neal."
		},
		meta: {
			format: "recall",
			family: "comeback",
			era: "1990s",
			subjects: [
				"Kobe Bryant",
				"Shaquille O'Neal",
				"Los Angeles Lakers",
				"Portland Trail Blazers"
			],
			supports: []
		}
	}
});
var SHAQ_2000_FINALS = promoExample({
	id: "teach-promo-shaq-2000-finals",
	basis: {
		fact: "nba-shaq00-finals-ppg",
		references: ["nba-brown24-finals-ppg"]
	},
	question: {
		prompt: "Jaylen Brown averaged 20.8 points in his Finals MVP series. What did Shaq average in his 2000 Finals MVP series?",
		context: "2000 NBA Finals · six games vs Indiana",
		answer: 38,
		unit: {
			singular: "point per game",
			plural: "points per game"
		},
		min: 26,
		max: 54,
		step: .1,
		note: "Shaq averaged 38.0 points and 16.7 boards against Indiana. It was the first of his three straight Finals MVPs.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2000_NBA_Finals",
			quote: "putting up 38.0 points, 16.7 rebounds, and 2.7 blocks per game"
		},
		meta: {
			format: "reference",
			family: "scoring-average",
			era: "cross-era",
			subjects: ["Shaquille O'Neal", "Los Angeles Lakers"],
			supports: ["nba-brown24-finals-ppg"]
		}
	}
});
var IVERSON_GAME_1 = promoExample({
	id: "teach-promo-iverson-2001-finals-game-1",
	basis: { fact: "nba-iverson01-g1" },
	question: {
		prompt: "Allen Iverson handed the 2001 Lakers their only playoff loss in Finals Game 1. How many points did he score?",
		context: "2001 NBA Finals · Game 1 · at Los Angeles",
		answer: 48,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 32,
		max: 72,
		step: 1,
		note: "48, with five steals.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2000%E2%80%9301_Los_Angeles_Lakers_season",
			quote: "Iverson scored 48 points along with 5 steals"
		},
		meta: {
			format: "recall",
			family: "points-game",
			era: "2000s",
			subjects: [
				"Allen Iverson",
				"Philadelphia 76ers",
				"Los Angeles Lakers"
			],
			supports: []
		}
	}
});
var WADE_FREE_THROWS = promoExample({
	id: "teach-promo-wade-2006-free-throws",
	basis: { fact: "nba-wade06-g5-ft-scoring-share" },
	question: {
		prompt: "In Wade's controversial 2006 Finals Game 5, about what percent of his scoring came at the free-throw line?",
		context: "Dwyane Wade · Heat vs Mavericks · 2006 Finals",
		answer: 49,
		unit: {
			singular: "percent",
			plural: "percent"
		},
		min: 10,
		max: 65,
		step: 1,
		note: "49%: Wade made 21 free throws while scoring 43, almost half his points.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2006_NBA_Finals",
			quote: "Wade finished the game with 43 points while setting an NBA Finals record for most made free throws in a game with 21.",
			derivation: "21 / 43 × 100 = 48.837%, rounded to 49%."
		},
		meta: {
			format: "recall",
			family: "shooting-pct",
			era: "2000s",
			subjects: [
				"Dwyane Wade",
				"Miami Heat",
				"Dallas Mavericks"
			],
			supports: []
		}
	}
});
var CELTICS_2008_WINS = promoExample({
	id: "teach-promo-celtics-2008-wins",
	basis: { fact: "nba-celtics08-wins" },
	question: {
		prompt: "After adding Kevin Garnett and Ray Allen, how many games did the 2007–08 Celtics win?",
		context: "Boston Celtics · 2007–08 · 82 games",
		answer: 66,
		unit: {
			singular: "win",
			plural: "wins"
		},
		min: 24,
		max: 82,
		step: 1,
		note: "66–16.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2007%E2%80%9308_Boston_Celtics_season",
			quote: "the trade enabled the Celtics to finish the season with a record of 66–16"
		},
		meta: {
			format: "recall",
			family: "wins-season",
			era: "2000s",
			subjects: [
				"Kevin Garnett",
				"Ray Allen",
				"Boston Celtics"
			],
			supports: []
		}
	}
});
var CELTICS_2008_CLINCHER = promoExample({
	id: "teach-promo-celtics-2008-clincher",
	basis: { fact: "nba-celtics08-allen-kg-g6-combined" },
	question: {
		prompt: "In Boston's 2008 title-clinching rout of Kobe's Lakers, how many points did Ray Allen and Kevin Garnett score together?",
		context: "Allen + Garnett · Celtics vs Lakers · 2008 Finals",
		answer: 52,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 20,
		max: 110,
		step: 1,
		note: "Exactly 26 apiece in the title-clinching rout of the Lakers.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2008_NBA_Finals",
			quote: "Pts: Allen, Garnett 26 each",
			derivation: "Ray Allen 26 + Kevin Garnett 26 = 52 combined points."
		},
		meta: {
			format: "recall",
			family: "points-combined",
			era: "2000s",
			subjects: [
				"Ray Allen",
				"Kevin Garnett",
				"Boston Celtics",
				"Los Angeles Lakers"
			],
			supports: []
		}
	}
});
var LAKERS_CELTICS_G7 = promoExample({
	id: "teach-promo-lakers-celtics-2010-game-7",
	basis: { fact: "nba-kobe10-celtics-g7-combined" },
	question: {
		prompt: "In Kobe's bruising 2010 Finals Game 7 against Boston, how many points did both teams score combined?",
		context: "Lakers vs. Celtics · 2010 Finals · deciding Game 7",
		answer: 162,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 80,
		max: 200,
		step: 1,
		note: "162 combined. Los Angeles prevailed 83–79 in a defensive battle.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2010_NBA_Finals",
			quote: "Boston Celtics 79, Los Angeles Lakers 83",
			derivation: "2010 Finals Game 7: Boston 79 + Los Angeles 83 = 162 combined points."
		},
		meta: {
			format: "recall",
			family: "points-combined",
			era: "2000s",
			subjects: [
				"Kobe Bryant",
				"Los Angeles Lakers",
				"Boston Celtics"
			],
			supports: []
		}
	}
});
var RAY_ALLEN_THREES = promoExample({
	id: "teach-promo-ray-allen-2010-finals-threes",
	basis: {
		fact: "nba-allen10-g2-threes",
		references: ["nba-battier13-g7-threes"]
	},
	question: {
		prompt: "Shane Battier hit 6 threes in Game 7 of the 2013 Finals. How many did Ray Allen make in Game 2 of the 2010 Finals?",
		context: "2010 NBA Finals · Game 2 · at Los Angeles",
		answer: 8,
		unit: {
			singular: "three-pointer",
			plural: "three-pointers"
		},
		min: 0,
		max: 12,
		step: 1,
		note: "Eight, on 11 attempts, a Finals record at the time.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2010_NBA_Finals",
			quote: "Allen hit eight of 11 three-pointers, breaking a Finals record"
		},
		meta: {
			format: "reference",
			family: "threes-game",
			era: "cross-era",
			subjects: ["Ray Allen", "Boston Celtics"],
			supports: ["nba-battier13-g7-threes"]
		}
	}
});
var WARRIORS_TEAM_THREES = promoExample({
	id: "teach-promo-warriors-2016-team-threes",
	basis: {
		fact: "nba-gsw16-threes",
		references: ["nba-splash16-duo-threes-678"]
	},
	question: {
		prompt: "Curry and Thompson made 678 threes in 2015–16. How many did the whole Warriors team make?",
		context: "Golden State Warriors · 2015–16 regular season",
		answer: 1077,
		unit: {
			singular: "three-pointer",
			plural: "three-pointers"
		},
		min: 750,
		max: 1300,
		step: 10,
		note: "1,077, the first team past 1,000.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2016_NBA_Finals",
			quote: "They also became the first team to make over 1,000 three-pointers in the regular-season with 1,077,"
		},
		meta: {
			format: "reference",
			family: "threes-season",
			era: "2010s",
			subjects: [
				"Stephen Curry",
				"Klay Thompson",
				"Golden State Warriors"
			],
			supports: ["nba-splash16-duo-threes-678"]
		}
	}
});
var KORVER_THREES = promoExample({
	id: "teach-promo-korver-2015-three-point-percentage",
	basis: {
		fact: "nba-korver15-three-pct",
		references: ["nba-middleton19-playoff-three-pct"]
	},
	question: {
		prompt: "Khris Middleton made 43.5% of his threes in the 2019 playoffs. What did Kyle Korver shoot from three over the 2014–15 regular season?",
		context: "Atlanta Hawks · regular season · one decimal place",
		answer: 49.2,
		unit: {
			singular: "percent",
			plural: "percent"
		},
		min: 28,
		max: 65,
		step: .1,
		note: "49.2% for a Hawks side that sent four starters, Korver included, to the 2015 All-Star Game.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2014%E2%80%9315_Atlanta_Hawks_season",
			quote: "Kyle Korver | 75 | 75 | 32.2 | .487 | .492 | .900 | 4.1 | 2.6",
			derivation: "Wikipedia lists .492 three-point percentage; multiply by 100 to express it as 49.2 percent."
		},
		meta: {
			format: "reference",
			family: "shooting-pct",
			era: "2010s",
			subjects: ["Kyle Korver", "Atlanta Hawks"],
			supports: ["nba-middleton19-playoff-three-pct"]
		}
	}
});
var LILLARD_WINNER = promoExample({
	id: "teach-promo-lillard-thunder-buzzer-beater",
	basis: { fact: "nba-lillard19-okc-winner-distance" },
	question: {
		prompt: "How far, in feet, was Damian Lillard's famous 2019 playoff series-winning buzzer-beater over Paul George?",
		context: "Lillard · Blazers vs Thunder · 2019 playoffs",
		answer: 37,
		unit: {
			singular: "foot",
			plural: "feet"
		},
		min: 15,
		max: 85,
		step: 1,
		note: "It broke a 115–115 tie at the buzzer and finished off Oklahoma City in five games.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2019_NBA_playoffs",
			quote: "Damian Lillard scored 50 points in Game 5 and finished off the series by hitting a 37-foot three at the buzzer to break a 115–115 tie"
		},
		meta: {
			format: "recall",
			family: "distance",
			era: "2010s",
			subjects: [
				"Damian Lillard",
				"Portland Trail Blazers",
				"Oklahoma City Thunder"
			],
			supports: []
		}
	}
});
var GIANNIS_BLOCKS = promoExample({
	id: "teach-promo-giannis-2021-clincher-blocks",
	basis: { fact: "nba-giannis21-finals-g6-blocks" },
	question: {
		prompt: "In Milwaukee's 2021 title clincher, how many shots did Giannis block?",
		context: "Milwaukee Bucks · 2021 Finals Game 6",
		answer: 5,
		unit: {
			singular: "block",
			plural: "blocks"
		},
		min: 0,
		max: 12,
		step: 1,
		note: "Five blocks helped deliver Milwaukee's first title in half a century.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2021_NBA_Finals",
			quote: "14 rebounds and five blocks"
		},
		meta: {
			format: "recall",
			family: "blocks-game",
			era: "2020s",
			subjects: ["Giannis Antetokounmpo", "Milwaukee Bucks"],
			supports: []
		}
	}
});
var LUKA_REBOUNDS = promoExample({
	id: "teach-promo-luka-knicks-triple-double",
	basis: { fact: "nba-luka22-knicks-triple-rebounds" },
	question: {
		prompt: "In Luka's historic 60-point triple-double against the Knicks, how many rebounds did he pull down?",
		context: "Dallas Mavericks · December 2022",
		answer: 21,
		unit: {
			singular: "rebound",
			plural: "rebounds"
		},
		min: 0,
		max: 32,
		step: 1,
		note: "21, alongside 60 points and 10 assists: the first 60-point, 20-rebound triple-double in NBA history.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/Luka_Don%C4%8Di%C4%87",
			quote: "points (60) and rebounds (21)"
		},
		meta: {
			format: "recall",
			family: "rebounds-game",
			era: "2020s",
			subjects: [
				"Luka Dončić",
				"Dallas Mavericks",
				"New York Knicks"
			],
			supports: []
		}
	}
});
var BUTLER_GAME_4 = promoExample({
	id: "teach-promo-jimmy-butler-bucks-game-4",
	basis: { fact: "nba-butler23-56-bucks-upset" },
	question: {
		prompt: "As eighth-seeded Miami stunned Milwaukee in the 2023 playoffs, how many points did Jimmy Butler score in Game 4?",
		context: "Jimmy Butler · Heat vs. Bucks · April 2023",
		answer: 56,
		unit: {
			singular: "point",
			plural: "points"
		},
		min: 15,
		max: 80,
		step: 1,
		note: "56. Butler scored 21 in the fourth quarter as Miami pushed the top seed toward elimination.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2023_NBA_playoffs",
			quote: "Jimmy Butler scored a career-high 56 points, which included 21 in the fourth quarter"
		},
		meta: {
			format: "recall",
			family: "points-game",
			era: "2020s",
			subjects: [
				"Jimmy Butler",
				"Miami Heat",
				"Milwaukee Bucks"
			],
			supports: []
		}
	}
});
var JOKIC_REBOUNDS = promoExample({
	id: "teach-promo-jokic-murray-finals-game-3",
	basis: { fact: "nba-jokic23-finals-g3-rebounds" },
	question: {
		prompt: "When Jokić and Murray made triple-double history in the 2023 Finals, how many rebounds did Jokić grab?",
		context: "Denver Nuggets · Finals Game 3 vs Miami",
		answer: 21,
		unit: {
			singular: "rebound",
			plural: "rebounds"
		},
		min: 8,
		max: 38,
		step: 1,
		note: "21 rebounds in a 32-point triple-double as Denver took back the series lead.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2023_NBA_Finals",
			quote: "32 points, 21 rebounds, and 10 assists"
		},
		meta: {
			format: "recall",
			family: "rebounds-game",
			era: "2020s",
			subjects: [
				"Nikola Jokić",
				"Jamal Murray",
				"Denver Nuggets"
			],
			supports: []
		}
	}
});
var GIANNIS_CUP = promoExample({
	id: "teach-promo-giannis-nba-cup-final",
	basis: { fact: "nba-giannis24-cup-final-rebounds-v5" },
	question: {
		prompt: "Giannis posted a triple-double to beat Oklahoma City in the 2024 NBA Cup final. How many rebounds did he grab?",
		context: "Milwaukee Bucks · 2024 NBA Cup final · vs Thunder",
		answer: 19,
		unit: {
			singular: "rebound",
			plural: "rebounds"
		},
		min: 4,
		max: 30,
		step: 1,
		note: "19 rebounds, with 26 points and 10 assists, as Milwaukee won the Cup.",
		source: {
			name: WIKI,
			url: "https://en.wikipedia.org/wiki/2024_NBA_Cup",
			quote: "Giannis Antetokounmpo recorded a triple-double while leading the Bucks in points (26), rebounds (19), and assists (10)."
		},
		meta: {
			format: "recall",
			family: "rebounds-game",
			era: "2020s",
			subjects: [
				"Giannis Antetokounmpo",
				"Milwaukee Bucks",
				"Oklahoma City Thunder"
			],
			supports: []
		}
	}
});
/**
* The published links. The first entry is the home page's warm-up. Order is display order only;
* a slug, once published, stays. The first seven predate the metadata and keep their order.
* The date after each later entry is the official daily its question was played on.
*/
var PROMO_QUESTIONS = [
	{
		slug: "warriors-2016-wins",
		example: CORE_INTRO,
		hook: "The 2015–16 Warriors set the record for regular-season wins. How many did they get?",
		topics: [
			"teams",
			"records",
			"modern"
		],
		players: [],
		teams: ["Golden State Warriors"],
		related: "warriors-2016-team-threes"
	},
	{
		slug: "kobe-record-threes",
		example: FORMAT_GUIDE.recall.example,
		hook: "Kobe against Seattle in January 2003. How many threes did he make?",
		topics: ["records", "shooting"],
		players: ["Kobe Bryant"],
		teams: ["Los Angeles Lakers"],
		related: "ray-allen-2010-finals-threes"
	},
	{
		slug: "biggest-blowout",
		example: GRIZZLIES_MARGIN,
		hook: "Memphis beat Oklahoma City by a record margin in December 2021. How many points?",
		topics: [
			"records",
			"teams",
			"modern"
		],
		players: [],
		teams: ["Memphis Grizzlies", "Oklahoma City Thunder"],
		related: "jazz-record-comeback"
	},
	{
		slug: "lebron-kyrie-game-5",
		example: LEBRON_KYRIE_G5,
		hook: "Cleveland trailed 3–1 in the 2016 Finals. What did LeBron and Kyrie score in Game 5?",
		topics: [
			"finals",
			"scoring",
			"comebacks",
			"modern"
		],
		players: ["LeBron James", "Kyrie Irving"],
		teams: ["Cleveland Cavaliers"],
		related: "warriors-2016-wins"
	},
	{
		slug: "magic-rookie-finals",
		example: MAGIC_ROOKIE_G6,
		hook: "Kareem missed Game 6 of the 1980 Finals. How many points did rookie Magic score?",
		topics: [
			"finals",
			"rookies",
			"scoring",
			"mvp",
			"classic"
		],
		players: ["Magic Johnson"],
		teams: ["Los Angeles Lakers"],
		related: "magic-finals-assists-record"
	},
	{
		slug: "dirk-perfect-free-throws",
		example: FORMAT_GUIDE.reference.example,
		hook: "Dirk didn’t miss a free throw in Game 1 of the 2011 West finals. How many did he make?",
		topics: [
			"playoffs",
			"records",
			"shooting"
		],
		players: ["Dirk Nowitzki"],
		teams: ["Dallas Mavericks"],
		related: "wade-2006-free-throws"
	},
	{
		slug: "celtics-2024-wins",
		example: FORMAT_GUIDE["missing-point"].example,
		hook: "The 2023–24 Celtics had the best record in the league. How many games did they win?",
		topics: ["teams"],
		players: [],
		teams: ["Boston Celtics"],
		related: "celtics-2008-wins"
	},
	{
		slug: "wilt-1962-scoring-average",
		example: WILT_AVERAGE,
		hook: "Nobody has topped Wilt’s 1961–62 scoring season. What did he average?",
		topics: [
			"records",
			"scoring",
			"classic"
		],
		players: ["Wilt Chamberlain"],
		teams: ["Philadelphia Warriors"],
		related: "wilt-big-night-crowd"
	},
	{
		slug: "wilt-big-night-crowd",
		example: WILT_CROWD,
		hook: "Wilt’s most famous game had a small crowd. How many people paid to get in?",
		topics: ["oddities", "classic"],
		players: ["Wilt Chamberlain"],
		teams: ["Philadelphia Warriors", "New York Knicks"],
		related: "wilt-1962-scoring-average"
	},
	{
		slug: "elgin-baylor-scoring-record",
		example: BAYLOR_RECORD,
		hook: "Before Wilt’s big nights, Elgin Baylor held the single-game scoring record. What was it?",
		topics: [
			"records",
			"scoring",
			"classic"
		],
		players: ["Elgin Baylor"],
		teams: ["Los Angeles Lakers"],
		related: "wilt-1962-scoring-average"
	},
	{
		slug: "celtics-title-streak",
		example: CELTICS_STREAK,
		hook: "Boston’s dynasty kept winning titles from 1959 on. How many in a row?",
		topics: [
			"finals",
			"teams",
			"records",
			"classic"
		],
		players: [],
		teams: ["Boston Celtics"],
		related: "jerry-west-1969-finals"
	},
	{
		slug: "jerry-west-1969-finals",
		example: WEST_1969,
		hook: "Jerry West against the Celtics in Game 1 of the 1969 Finals. How many did he score?",
		topics: [
			"finals",
			"scoring",
			"rivalries",
			"classic"
		],
		players: ["Jerry West"],
		teams: ["Los Angeles Lakers", "Boston Celtics"],
		related: "celtics-title-streak"
	},
	{
		slug: "magic-finals-assists-record",
		example: MAGIC_ASSISTS,
		hook: "Magic against Bird’s Celtics in the 1984 Finals. How many assists in his record game?",
		topics: [
			"finals",
			"records",
			"passing",
			"rivalries",
			"classic"
		],
		players: ["Magic Johnson"],
		teams: ["Los Angeles Lakers", "Boston Celtics"],
		related: "magic-rookie-finals"
	},
	{
		slug: "stockton-assists-record",
		example: STOCKTON_ASSISTS,
		hook: "John Stockton set the assists-per-game record in 1989–90. What did he average?",
		topics: [
			"records",
			"passing",
			"classic"
		],
		players: ["John Stockton"],
		teams: ["Utah Jazz"],
		related: "stockton-games-missed"
	},
	{
		slug: "stockton-games-missed",
		example: STOCKTON_MISSED,
		hook: "John Stockton played 19 seasons for Utah. How many games did he miss?",
		topics: ["records", "oddities"],
		players: ["John Stockton"],
		teams: ["Utah Jazz"],
		related: "stockton-assists-record"
	},
	{
		slug: "jazz-record-comeback",
		example: JAZZ_COMEBACK,
		hook: "Utah came back to beat Denver in 1996, a league record. How far down were the Jazz?",
		topics: [
			"comebacks",
			"records",
			"teams"
		],
		players: [],
		teams: ["Utah Jazz", "Denver Nuggets"],
		related: "biggest-blowout"
	},
	{
		slug: "nick-anderson-free-throws",
		example: ANDERSON_FREE_THROWS,
		hook: "Game 1 of the 1995 Finals came down to Nick Anderson at the free-throw line.",
		topics: ["finals", "shooting"],
		players: ["Nick Anderson"],
		teams: ["Orlando Magic", "Houston Rockets"],
		related: "shaq-2000-finals"
	},
	{
		slug: "lakers-blazers-2000-game-7",
		example: LAKERS_BLAZERS_G7,
		hook: "Game 7 of the 2000 West finals, and Portland had the Lakers in trouble. How far down?",
		topics: [
			"playoffs",
			"comebacks",
			"rivalries"
		],
		players: ["Kobe Bryant", "Shaquille O'Neal"],
		teams: ["Los Angeles Lakers", "Portland Trail Blazers"],
		related: "shaq-2000-finals"
	},
	{
		slug: "shaq-2000-finals",
		example: SHAQ_2000_FINALS,
		hook: "Shaq against Indiana in the 2000 Finals. What did he average?",
		topics: [
			"finals",
			"scoring",
			"mvp"
		],
		players: ["Shaquille O'Neal"],
		teams: ["Los Angeles Lakers"],
		related: "lakers-blazers-2000-game-7"
	},
	{
		slug: "iverson-2001-finals-game-1",
		example: IVERSON_GAME_1,
		hook: "The 2001 Lakers lost one playoff game, to Allen Iverson. How many did he score?",
		topics: ["finals", "scoring"],
		players: ["Allen Iverson"],
		teams: ["Philadelphia 76ers", "Los Angeles Lakers"],
		related: "shaq-2000-finals"
	},
	{
		slug: "wade-2006-free-throws",
		example: WADE_FREE_THROWS,
		hook: "Wade in Game 5 of the 2006 Finals. How much of his scoring came at the line?",
		topics: ["finals", "shooting"],
		players: ["Dwyane Wade"],
		teams: ["Miami Heat", "Dallas Mavericks"],
		related: "nick-anderson-free-throws"
	},
	{
		slug: "celtics-2008-wins",
		example: CELTICS_2008_WINS,
		hook: "Boston traded for Kevin Garnett and Ray Allen in 2007. How many games did it win?",
		topics: ["teams"],
		players: ["Kevin Garnett", "Ray Allen"],
		teams: ["Boston Celtics"],
		related: "celtics-2008-clincher"
	},
	{
		slug: "celtics-2008-clincher",
		example: CELTICS_2008_CLINCHER,
		hook: "Boston closed out the Lakers in the 2008 Finals. What did Ray Allen and KG score together?",
		topics: [
			"finals",
			"scoring",
			"rivalries"
		],
		players: ["Ray Allen", "Kevin Garnett"],
		teams: ["Boston Celtics", "Los Angeles Lakers"],
		related: "lakers-celtics-2010-game-7"
	},
	{
		slug: "lakers-celtics-2010-game-7",
		example: LAKERS_CELTICS_G7,
		hook: "Lakers and Celtics, Game 7 of the 2010 Finals. How many points did both teams score?",
		topics: [
			"finals",
			"rivalries",
			"scoring"
		],
		players: ["Kobe Bryant"],
		teams: ["Los Angeles Lakers", "Boston Celtics"],
		related: "ray-allen-2010-finals-threes"
	},
	{
		slug: "ray-allen-2010-finals-threes",
		example: RAY_ALLEN_THREES,
		hook: "Ray Allen got hot in Game 2 of the 2010 Finals. How many threes did he make?",
		topics: [
			"finals",
			"shooting",
			"records"
		],
		players: ["Ray Allen"],
		teams: ["Boston Celtics"],
		related: "celtics-2008-clincher"
	},
	{
		slug: "warriors-2016-team-threes",
		example: WARRIORS_TEAM_THREES,
		hook: "The 2015–16 Warriors shot threes like no team before them. How many did they make?",
		topics: [
			"shooting",
			"records",
			"teams",
			"modern"
		],
		players: ["Stephen Curry", "Klay Thompson"],
		teams: ["Golden State Warriors"],
		related: "warriors-2016-wins"
	},
	{
		slug: "korver-2015-three-point-percentage",
		example: KORVER_THREES,
		hook: "Kyle Korver with the 2014–15 Hawks. What percentage of his threes went in?",
		topics: ["shooting", "modern"],
		players: ["Kyle Korver"],
		teams: ["Atlanta Hawks"],
		related: "warriors-2016-team-threes"
	},
	{
		slug: "lillard-thunder-buzzer-beater",
		example: LILLARD_WINNER,
		hook: "Damian Lillard ended the 2019 series with OKC at the buzzer. How far out was the shot?",
		topics: [
			"playoffs",
			"shooting",
			"modern"
		],
		players: ["Damian Lillard"],
		teams: ["Portland Trail Blazers", "Oklahoma City Thunder"],
		related: "jimmy-butler-bucks-game-4"
	},
	{
		slug: "giannis-2021-clincher-blocks",
		example: GIANNIS_BLOCKS,
		hook: "Milwaukee won the 2021 title in Game 6. How many shots did Giannis block that night?",
		topics: [
			"finals",
			"defense",
			"mvp",
			"modern"
		],
		players: ["Giannis Antetokounmpo"],
		teams: ["Milwaukee Bucks"],
		related: "giannis-nba-cup-final"
	},
	{
		slug: "luka-knicks-triple-double",
		example: LUKA_REBOUNDS,
		hook: "Luka dropped a 60-point triple-double on the Knicks. How many rebounds did he have?",
		topics: [
			"records",
			"rebounding",
			"modern"
		],
		players: ["Luka Dončić"],
		teams: ["Dallas Mavericks", "New York Knicks"],
		related: "giannis-nba-cup-final"
	},
	{
		slug: "jimmy-butler-bucks-game-4",
		example: BUTLER_GAME_4,
		hook: "Eighth-seeded Miami against top-seeded Milwaukee in 2023. What did Butler score in Game 4?",
		topics: [
			"playoffs",
			"scoring",
			"modern"
		],
		players: ["Jimmy Butler"],
		teams: ["Miami Heat", "Milwaukee Bucks"],
		related: "giannis-2021-clincher-blocks"
	},
	{
		slug: "jokic-murray-finals-game-3",
		example: JOKIC_REBOUNDS,
		hook: "Jokić and Murray both had triple-doubles in Game 3 of the 2023 Finals. Jokić’s rebounds?",
		topics: [
			"finals",
			"rebounding",
			"mvp",
			"modern"
		],
		players: ["Nikola Jokić", "Jamal Murray"],
		teams: ["Denver Nuggets"],
		related: "jimmy-butler-bucks-game-4"
	},
	{
		slug: "giannis-nba-cup-final",
		example: GIANNIS_CUP,
		hook: "Giannis had a triple-double to win the 2024 NBA Cup final. How many rebounds?",
		topics: ["rebounding", "modern"],
		players: ["Giannis Antetokounmpo"],
		teams: ["Milwaukee Bucks", "Oklahoma City Thunder"],
		related: "giannis-2021-clincher-blocks"
	}
];
/**
* Live links held from promotion (Studio export, preview card, search pages) until the date
* shown, because a figure they print is an upcoming official answer about the same subject.
* The links keep working (slugs are permanent; both were public before this hold), but nothing
* new points people at them. promo.test.ts finds every such clash and requires a hold here.
* Better: replace the clashing future question through the Question Factory, then drop the hold.
* - dirk-perfect-free-throws: its prompt prints Wilt's 28 free throws; 2026-12-08 Q2 answer is 28.
* - lebron-kyrie-game-5: its reveal prints 41 each; 2026-12-28 Q1 answer is 41.
*/
var PROMO_HELD = {
	"dirk-perfect-free-throws": "2026-12-09",
	"lebron-kyrie-game-5": "2026-12-29"
};
/** True while a slug is held from promotion on this Eastern puzzle day (YYYY-MM-DD). */
function promoHeld(slug, today) {
	const until = Object.prototype.hasOwnProperty.call(PROMO_HELD, slug) ? PROMO_HELD[slug] : void 0;
	return until !== void 0 && today < until;
}
PROMO_QUESTIONS[0].example;
/** The only slug shape a question link may carry (lowercase words and hyphens, at most 60 characters). */
var PROMO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;
/** The promo question for a slug, or null for anything malformed, unknown or retired. */
function promoBySlug(raw) {
	if (typeof raw !== "string" || raw.length > 60) return null;
	const slug = raw.trim().toLowerCase();
	if (!PROMO_SLUG.test(slug)) return null;
	return PROMO_QUESTIONS.find((p) => p.slug === slug) ?? null;
}
// src/lib/referral.ts
/** Fixed, coarse attribution. Never send a query value, host, path, ID or free text. */
var aliases = {
	x: "x",
	twitter: "x",
	threads: "threads",
	reddit: "reddit",
	playlin: "playlin",
	alldle: "alldle",
	listdle: "directory",
	directory: "directory",
	"daily-games-to-play": "directory",
	dlegames: "directory",
	email: "email",
	newsletter: "email",
	creator: "creator",
	groupchat: "groupchat",
	discord: "groupchat",
	whatsapp: "groupchat",
	embed: "embed",
	google: "search",
	bing: "search",
	search: "search",
	tiktok: "video",
	youtube: "video",
	instagram: "video",
	"how-to-play": "guide",
	producthunt: "launch",
	hackernews: "launch",
	facebook: "facebook",
	fb: "facebook",
	bluesky: "bluesky",
	foundplay: "foundplay",
	/** The calendar reminder's own link (`?from=calendar`) or an explicit tag. */
	calendar: "reminder",
	reminder: "reminder",
	/** Standalone question links shared as posts (`/q/<slug>?utm_source=question`). */
	question: "question",
	/** Channel names as tags: what the /q and /c server hops write into utm_source. */
	video: "video",
	guide: "guide",
	launch: "launch"
};
[...new Set(Object.values(aliases))];
var referrers = {
	"x.com": "x",
	"twitter.com": "x",
	"t.co": "x",
	"threads.com": "threads",
	"threads.net": "threads",
	"l.threads.com": "threads",
	"l.threads.net": "threads",
	"reddit.com": "reddit",
	"old.reddit.com": "reddit",
	"redd.it": "reddit",
	"playlin.io": "playlin",
	"alldle.net": "alldle",
	"listdle.com": "directory",
	"dailygamestoplay.com": "directory",
	"dlegames.gg": "directory",
	"dles.gg": "directory",
	"google.com": "search",
	"bing.com": "search",
	"duckduckgo.com": "search",
	"youtube.com": "video",
	"tiktok.com": "video",
	"instagram.com": "video",
	"discord.com": "groupchat",
	"producthunt.com": "launch",
	"news.ycombinator.com": "launch",
	"l.instagram.com": "video",
	"m.youtube.com": "video",
	"m.tiktok.com": "video",
	"facebook.com": "facebook",
	"m.facebook.com": "facebook",
	"l.facebook.com": "facebook",
	"lm.facebook.com": "facebook",
	"bsky.app": "bluesky",
	"foundplay.io": "foundplay"
};
/**
* In-app browsers often open links with no referrer at all. When there is neither a tag nor a
* referrer, a few unambiguous user-agent tokens still name the app. Only the fixed channel is
* kept; the user agent itself is never stored or sent. Tokens: Instagram (`Instagram `), TikTok
* (`musical_ly`, `BytedanceWebview`), Facebook (`FBAN/`, `FBAV/`, `FB_IAB/`).
*/
function inAppChannel(userAgent) {
	if (/\bInstagram\s/.test(userAgent) || /musical_ly|BytedanceWebview/.test(userAgent)) return "video";
	if (/FBAN\/|FBAV\/|FB_IAB\//.test(userAgent)) return "facebook";
	return null;
}
function own(o, key) {
	return Object.prototype.hasOwnProperty.call(o, key) ? o[key] : void 0;
}
function referralChannel(search, referrer, userAgent = "") {
	const params = new URLSearchParams(search);
	const source = params.get("utm_source");
	if (source !== null) return own(aliases, source.trim().toLowerCase()) ?? null;
	if (params.get("from") === "calendar") return "reminder";
	if (!referrer) return inAppChannel(userAgent);
	try {
		const u = new URL(referrer);
		if (u.protocol !== "https:" && u.protocol !== "http:") return null;
		return own(referrers, u.hostname.toLowerCase().replace(/^www\./, "")) ?? null;
	} catch {
		return null;
	}
}
new Set(Object.values(aliases));
/** A whole number 0-100, written without leading zeros or signs. */
var SCORE = /^(?:0|[1-9]\d?|100)$/;
/**
* The claimed score on a question link, or null when there is none or it is malformed (empty,
* out of range, a leading zero, a decimal, a repeated `s`). A bad method is dropped, not fatal.
*/
function parseQuestionClaim(search) {
	if (search.length > 300) return null;
	let params;
	try {
		params = new URLSearchParams(search);
	} catch {
		return null;
	}
	const scores = params.getAll("s");
	if (scores.length !== 1 || !SCORE.test(scores[0])) return null;
	const methods = params.getAll("m");
	const method = methods.length === 1 && SHARE_LINK_METHODS.includes(methods[0]) ? methods[0] : null;
	return {
		score: Number(scores[0]),
		method
	};
}
// src/share/question-result.ts
/** The tier for one question's own result: a miss is a Brick, a catch is graded by its points. */
function questionResultTier(r) {
	return r.hit ? catchTier(r.points) ?? tierById("bucket") : tierById("brick");
}
/**
* The tier a claimed score can honestly carry. Above 0 only a catch can score, so the tier follows.
* A 0 is either a Brick or a catch too wide to score, so it gets none rather than a guess.
*/
function claimTier(score) {
	return score > 0 ? catchTier(score) : null;
}
/** What the recipient reads on arrival, and the preview title the link unfurls with. */
function claimInvite(score) {
	if (score === 0) return "They scored 0/100. Can you do better?";
	if (score === 100) return "Can you match 100/100?";
	return `Can you beat ${score}/100?`;
}
/**
* A missing-point prompt opens by describing its chart ("Each bar is…"). The card draws no chart,
* so a leading sentence about bars or the chart is left out; the question itself stays verbatim.
*/
function questionPrompt(q) {
	if (!q.chart) return q.prompt;
	const sentences = q.prompt.match(/[^.?!]+[.?!]+(?:\s+|$)/g);
	if (!sentences || sentences.length < 2) return q.prompt;
	let i = 0;
	while (i < sentences.length - 1 && /\b(bars?|chart)\b/i.test(sentences[i])) i++;
	return sentences.slice(i).join("").trim();
}
// src/share/question-card.ts
var QUESTION_CARD_SIZE = {
	width: 1200,
	height: 630
};
/** What the question shows before a guess, and nothing else. */
function questionCardModel(q) {
	return {
		prompt: questionPrompt(q),
		context: q.context,
		low: formatValue(q.min, q.step),
		high: formatValue(q.max, q.step),
		unit: q.unit.plural
	};
}
/** The short challenge on the card itself (the score is right next to it). */
function cardInvite(points) {
	if (points === 100) return "Can you match it?";
	return points === 0 ? "Can you do better?" : `Can you beat ${points}?`;
}
/**
* The card for a question challenge. `hit` is what the sharer's own browser knows; the share
* function only has the claimed score, so it passes null and a 0 stays an unknown outcome.
*/
function questionResultCardModel(q, r) {
	const outcome = r.hit === null ? r.points > 0 ? "hit" : "unknown" : r.hit ? "hit" : "miss";
	const tier = outcome === "unknown" ? claimTier(r.points) : questionResultTier({
		hit: outcome === "hit",
		points: r.points
	});
	return {
		...questionCardModel(q),
		result: {
			points: r.points,
			outcome,
			tier: tier ? {
				emoji: tier.emoji,
				name: tier.name
			} : null,
			invite: cardInvite(r.points)
		}
	};
}
function questionCardAlt(m) {
	if (m.result) {
		const tier = m.result.tier ? `, ${m.result.tier.name}` : "";
		return `Stat Window question card: “${m.prompt}” A friend’s score: ${m.result.points} out of 100${tier}. ${m.result.invite}`;
	}
	return `Stat Window question card: “${m.prompt}” Guess a range between ${m.low} and ${m.high} ${m.unit}.`;
}
var setFont = (ctx, weight, size, family) => {
	ctx.font = `${weight} ${size}px ${family}`;
};
function roundedRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}
/** System colour-emoji faces (render.ts uses the same list for the tier marks). */
var EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
function drawMasthead(ctx, pad, W, inner, family) {
	const mark = 56;
	drawSymbol(ctx, pad - mark * .08, 40, mark, {
		line: SHARE_COLORS.navy,
		ball: SHARE_COLORS.copper
	});
	ctx.textBaseline = "middle";
	ctx.textAlign = "left";
	setFont(ctx, 820, 36, family);
	ctx.fillStyle = SHARE_COLORS.ink;
	ctx.fillText("Stat Window", pad + mark * 1.04, 68);
	setFont(ctx, 650, 28, family);
	ctx.fillStyle = SHARE_COLORS.soft;
	ctx.textAlign = "right";
	ctx.fillText(SHARE_HOST, W - pad, 68);
	ctx.fillStyle = "rgba(19, 42, 71, 0.18)";
	ctx.fillRect(pad, 124, inner, 2);
}
/** Paints the card onto a context already sized to QUESTION_CARD_SIZE. */
function paintQuestionCard(ctx, m, family = SHARE_FONT, options = {}) {
	const { width: W, height: H } = QUESTION_CARD_SIZE;
	const pad = 72;
	const inner = W - 144;
	ctx.save();
	ctx.fillStyle = SHARE_COLORS.paper;
	ctx.fillRect(0, 0, W, H);
	drawMasthead(ctx, pad, W, inner, family);
	if (m.result) {
		paintResult(ctx, m, m.result, pad, inner, family, options);
		ctx.restore();
		return;
	}
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	const bandTop = 140;
	const contextSize = 32;
	const blockHeight = (lines, size) => lines * size * 1.14 + 20 + contextSize;
	let head = fitLines(ctx, m.prompt, {
		width: inner,
		size: 60,
		min: 44,
		weight: 800,
		maxLines: 3,
		family
	});
	if (head.lines.length > 3 || blockHeight(head.lines.length, head.size) > 284 || ctx.measureText(head.lines[0] ?? "").width > inner) head = fitLines(ctx, m.prompt, {
		width: inner,
		size: 50,
		min: 38,
		weight: 800,
		maxLines: 4,
		family
	});
	const lineH = head.size * 1.14;
	const blockH = blockHeight(head.lines.length, head.size);
	const top = bandTop + Math.max(0, (284 - blockH) / 2);
	setFont(ctx, 800, head.size, family);
	ctx.fillStyle = SHARE_COLORS.ink;
	head.lines.forEach((line, i) => ctx.fillText(line, pad, top + head.size + i * lineH));
	const ctxLine = fitLines(ctx, m.context, {
		width: inner,
		size: contextSize,
		min: 24,
		weight: 650,
		maxLines: 1,
		family
	});
	setFont(ctx, 650, ctxLine.size, family);
	ctx.fillStyle = SHARE_COLORS.soft;
	ctx.fillText(ctxLine.lines[0] ?? m.context, pad, top + head.lines.length * lineH + 20 + contextSize * .8);
	const cy = 488;
	const hair = 4;
	ctx.fillStyle = SHARE_COLORS.track;
	ctx.fillRect(pad, cy - hair / 2, inner, hair);
	ctx.fillRect(pad, 470, hair, 36);
	ctx.fillRect(pad + inner - hair, 470, hair, 36);
	const winW = 220;
	const winH = 76;
	const left = pad + (inner - winW) / 2;
	ctx.fillStyle = SHARE_COLORS.paper;
	roundedRect(ctx, left, cy - winH / 2, winW, winH, 16);
	ctx.fill();
	ctx.strokeStyle = SHARE_COLORS.navy;
	ctx.lineWidth = 5;
	roundedRect(ctx, left + 2.5, 452.5, 215, 71, 14);
	ctx.stroke();
	setFont(ctx, 820, 52, family);
	ctx.fillStyle = SHARE_COLORS.copper;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText("?", pad + inner / 2, 490);
	ctx.textBaseline = "alphabetic";
	const labelY = 576;
	setFont(ctx, 760, 38, family);
	ctx.fillStyle = SHARE_COLORS.ink;
	ctx.textAlign = "left";
	ctx.fillText(m.low, pad, labelY);
	setFont(ctx, 650, 30, family);
	ctx.fillStyle = SHARE_COLORS.soft;
	ctx.textAlign = "right";
	const unitW = ctx.measureText(` ${m.unit}`).width;
	ctx.fillText(` ${m.unit}`, W - pad, labelY);
	setFont(ctx, 760, 38, family);
	ctx.fillStyle = SHARE_COLORS.ink;
	ctx.fillText(m.high, W - pad - unitW, labelY);
	const highLeft = W - pad - unitW - ctx.measureText(m.high).width;
	const lowRight = pad + ctx.measureText(m.low).width;
	setFont(ctx, 650, 30, family);
	const cue = "Guess the range";
	const half = ctx.measureText(cue).width / 2 + 24;
	if (lowRight < W / 2 - half && highLeft > W / 2 + half) {
		ctx.fillStyle = SHARE_COLORS.soft;
		ctx.textAlign = "center";
		ctx.fillText(cue, W / 2, labelY);
	}
	ctx.restore();
}
/**
* The challenge layout: the question, then the score and tier on the left with a symbolic window
* on the right, and the invitation over the address. The window is always centred on a bare
* hairline (no numbers), sized only by the points, exactly like the spoiler-safe daily cards.
*/
function paintResult(ctx, m, r, pad, inner, family, options) {
	const W = QUESTION_CARD_SIZE.width;
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
	const bandTop = 146;
	let head = fitLines(ctx, m.prompt, {
		width: inner,
		size: 46,
		min: 36,
		weight: 800,
		maxLines: 3,
		family
	});
	if (head.lines.length > 3 || head.lines.length * head.size * 1.14 > 172) head = fitLines(ctx, m.prompt, {
		width: inner,
		size: 36,
		min: 30,
		weight: 800,
		maxLines: 4,
		family
	});
	const lineH = head.size * 1.14;
	setFont(ctx, 800, head.size, family);
	ctx.fillStyle = SHARE_COLORS.ink;
	head.lines.forEach((line, i) => ctx.fillText(line, pad, bandTop + head.size + i * lineH));
	const base = 452;
	setFont(ctx, 800, 132, family);
	ctx.fillStyle = SHARE_COLORS.navy;
	const score = String(r.points);
	ctx.fillText(score, pad - 4, base);
	const sw = ctx.measureText(score).width;
	setFont(ctx, 650, 44, family);
	ctx.fillStyle = SHARE_COLORS.soft;
	ctx.fillText("/100", pad + sw + 2, base);
	if (r.tier) {
		let x = pad;
		if (options.emoji) {
			ctx.font = `38px ${EMOJI_FONT}`;
			ctx.fillStyle = SHARE_COLORS.ink;
			ctx.fillText(r.tier.emoji, x, 506);
			x += 54;
		}
		setFont(ctx, 760, 38, family);
		ctx.fillStyle = SHARE_COLORS.ink;
		ctx.fillText(r.tier.name, x, 506);
	}
	const trackX = 560;
	const trackW = W - pad - trackX;
	const cy = 418;
	const h = 76;
	const hair = 4;
	const mid = trackX + trackW / 2;
	ctx.fillStyle = SHARE_COLORS.track;
	ctx.fillRect(trackX, cy - hair / 2, trackW, hair);
	ctx.fillRect(trackX, 398, hair, 40);
	ctx.fillRect(trackX + trackW - hair, 398, hair, 40);
	if (r.outcome === "unknown") {
		const w = 180;
		ctx.fillStyle = SHARE_COLORS.paper;
		roundedRect(ctx, mid - w / 2, cy - h / 2, w, h, 16);
		ctx.fill();
		ctx.strokeStyle = SHARE_COLORS.navy;
		ctx.lineWidth = 5;
		roundedRect(ctx, mid - w / 2 + 2.5, 382.5, 175, 71, 14);
		ctx.stroke();
		setFont(ctx, 820, 48, family);
		ctx.fillStyle = SHARE_COLORS.copper;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("?", mid, 420);
		ctx.textAlign = "left";
		ctx.textBaseline = "alphabetic";
	} else {
		const w = r.outcome === "hit" ? Math.max(8, trackW * widthShare(r.points)) : trackW * .36;
		const left = mid - w / 2;
		const radius = Math.min(16, w / 2);
		if (r.outcome === "hit" && r.points > 0) {
			ctx.fillStyle = SHARE_COLORS.navy;
			roundedRect(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
		} else {
			ctx.fillStyle = SHARE_COLORS.paper;
			roundedRect(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
			ctx.save();
			if (r.outcome === "miss") ctx.setLineDash([16, 11]);
			ctx.strokeStyle = r.outcome === "miss" ? SHARE_COLORS.soft : SHARE_COLORS.navy;
			ctx.lineWidth = 5;
			roundedRect(ctx, left + 2.5, 382.5, w - 5, 71, radius);
			ctx.stroke();
			ctx.restore();
		}
		if (r.outcome === "hit") {
			ctx.fillStyle = SHARE_COLORS.copper;
			ctx.beginPath();
			ctx.arc(mid, cy, 20, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = SHARE_COLORS.paper;
			ctx.lineWidth = 4;
			ctx.stroke();
		}
	}
	const footer = 540;
	ctx.fillStyle = SHARE_COLORS.navy;
	ctx.fillRect(pad, footer, inner, 3);
	setFont(ctx, 800, 40, family);
	ctx.fillStyle = SHARE_COLORS.navy;
	ctx.textBaseline = "middle";
	ctx.fillText(r.invite, pad, 586);
	setFont(ctx, 650, 30, family);
	ctx.fillStyle = SHARE_COLORS.soft;
	ctx.textAlign = "right";
	ctx.fillText("One NBA question · No timer", W - pad, 586);
	ctx.textAlign = "left";
	ctx.textBaseline = "alphabetic";
}
// server/share.ts
/**
* Personalized challenge links (`/c?day=…&vs=…&r=…&g=…`) and their preview images
* (`/c/card.png?…`), served by one Vercel Function (api/share.js).
*
* - Link-preview crawlers (X, iMessage, WhatsApp, Discord, Slack, Facebook…) get a tiny HTML
*   document whose Open Graph and X card metadata name this exact score, with an absolute
*   image URL. They never need to run JavaScript.
* - People get the same document with an immediate refresh into the game at `/?day=…`, the
*   existing challenge link, so the app, its validation and its integrity rules are unchanged.
* - Every parameter is validated with the app's own parser. A malformed, future or unpublished
*   day gets the generic preview; people still go to the game with that day, which explains the
*   link can't be opened and shows today's. Nothing about an answer is read: the
*   function only checks that the day file exists; it never opens it.
* - Images are deterministic for their (canonical) query, so the CDN caches them for a year.
*   A non-canonical image query is redirected to its canonical form before any rendering,
*   and a small per-instance budget caps renders; over budget, crawlers get the static image.
*/
var CRAWLER = /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|discord|slack|linkedinbot|embedly|pinterestbot|vkshare|skypeuripreview|iframely|preview|metainspector|mastodon|bluesky|cardyb|snapchat-crawler|outbrain|quora|tumblr|google-inspectiontool|applebot/i;
var sortedQuery = (q) => {
	const p = new URLSearchParams(q);
	p.sort();
	return p.toString();
};
var isCrawler = (ua) => !!ua && CRAWLER.test(ua);
var escape = (s) => s.replace(/[&<>"']/g, (c) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[c]);
/** Validates a share query with the app's own challenge parser, then rebuilds the share model. */
async function parseShare(search, deps) {
	if (search.length > 300) return { ok: false };
	let params;
	try {
		params = new URLSearchParams(search);
	} catch {
		return { ok: false };
	}
	const day = params.get("day") ?? "";
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false };
	const today = deps.today();
	const published = playableDays([day], today, deps.season).length === 1 && await deps.dayExists(day) ? [day] : [];
	const secs = params.get("s");
	const search2 = new URLSearchParams(params);
	if (secs !== null && !params.has("time")) {
		if (/^\d{1,3}$/.test(secs) && Number(secs) <= 120) search2.set("time", String(Number(secs) * 1e3));
		search2.delete("s");
	}
	if (search2.has("r") && !search2.has("v")) search2.set("v", "2");
	const link = parseChallenge(search2.toString(), today, published);
	if (link.kind !== "day") return { ok: false };
	const pub = publicNumber(day, deps.season, today);
	let model = null;
	if (link.vs !== null && link.rounds) {
		const g = params.get("g");
		model = buildShareModel({
			day,
			label: pub.label,
			dateLabel: formatDay(day),
			rounds: decodeRounds(link.rounds, g !== null && g.length === 5 ? g : null, scoringRuleForDay(day)),
			timeMs: link.vsTime
		});
	}
	const query = new URLSearchParams();
	query.set("day", day);
	if (model) {
		query.set("vs", String(model.total));
		query.set("r", model.rounds.map((r) => r.points).join("."));
		const g = params.get("g");
		if (g && model.rounds.every((r) => r.kind !== "unknown")) query.set("g", g);
		if (model.timeMs !== null) query.set("s", String(Math.ceil(model.timeMs / 1e3)));
	}
	query.set("cv", "1");
	return {
		ok: true,
		day,
		vs: link.vs,
		timeMs: link.vsTime,
		model,
		query
	};
}
function gameHref(search) {
	const params = new URLSearchParams(search);
	params.delete("s");
	params.set("via", "card");
	const q = params.toString();
	return q ? `/?${q}` : "/";
}
function sharePage(opts) {
	const { origin } = opts;
	const meta = [
		["og:type", "website"],
		["og:site_name", "Stat Window"],
		["og:url", opts.url],
		["og:title", opts.title],
		["og:description", opts.description],
		["og:image", opts.image],
		["og:image:alt", opts.imageAlt],
		...opts.large ? [
			["og:image:width", "1200"],
			["og:image:height", "630"],
			["og:image:type", "image/png"]
		] : []
	];
	const tw = [
		["twitter:card", "summary_large_image"],
		["twitter:title", opts.title],
		["twitter:description", opts.description],
		["twitter:image", opts.image],
		["twitter:image:alt", opts.imageAlt]
	];
	return [
		"<!doctype html>",
		"<html lang=\"en\"><head><meta charset=\"utf-8\">",
		"<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
		`<title>${escape(opts.title)}</title>`,
		`<meta name="description" content="${escape(opts.description)}">`,
		"<meta name=\"robots\" content=\"noindex\">",
		"<meta name=\"theme-color\" content=\"#F7F4EE\">",
		`<link rel="canonical" href="${escape(opts.url)}">`,
		...meta.map(([k, v]) => `<meta property="${k}" content="${escape(v)}">`),
		...tw.map(([k, v]) => `<meta name="${k}" content="${escape(v)}">`),
		`<link rel="icon" href="${origin}/favicon.svg" type="image/svg+xml">`,
		opts.refresh ? `<meta http-equiv="refresh" content="0; url=${escape(opts.target)}">` : "",
		"<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F4EE;color:#132A47;font:600 18px/1.4 system-ui,sans-serif;text-align:center}a{color:#17365D}</style>",
		"</head><body>",
		`<main><p>${escape(opts.title)}</p><p><a href="${escape(opts.target)}">${escape(opts.linkText ?? "Play the same five questions")}</a></p></main>`,
		"</body></html>"
	].join("");
}
var GENERIC = {
	title: "Stat Window · Daily NBA trivia and stats game",
	description: "Five NBA stats every day. Set a range for each answer. A tighter hit scores more. Free to play, no account needed.",
	imageAlt: "Stat Window: five real NBA numbers. Bracket your best guess."
};
var QUESTION = {
	description: "One NBA question. Guess the range and see how close you get, then play today’s five. Free, no account.",
	challenge: "One NBA question, no timer. Beat the score, then play today’s five. Free, no account."
};
/** The card for a question, or for a challenge of it with a claimed score. Bounded: 101 scores per live slug. */
var questionCardPath = (slug, score = null) => `/q/${slug}/card.png?v=2${score === null ? "" : `&s=${score}`}`;
/**
* A question link's preview metadata, as crawlers see it (also exported by the Social Content Studio).
* With a claimed score (a question challenge, docs/V7-SPRINT.md 4.2) the title, image and alt are
* personalised from that bounded integer alone; no other parameter ever reaches the metadata.
*/
function questionPreview(promo, origin, score = null) {
	const card = score === null ? questionCardModel(promo.example.question) : questionResultCardModel(promo.example.question, {
		points: score,
		hit: null
	});
	return {
		url: `${origin}/q/${promo.slug}${score === null ? "" : `?s=${score}`}`,
		title: score === null ? `${card.prompt} · Stat Window` : `${claimInvite(score)} ${card.prompt}`,
		description: score === null ? QUESTION.description : QUESTION.challenge,
		image: `${origin}${questionCardPath(promo.slug, score)}`,
		imageAlt: questionCardAlt(card),
		width: QUESTION_CARD_SIZE.width,
		height: QUESTION_CARD_SIZE.height
	};
}
/**
* A question link's preview image, `/q/<slug>/card.png?v=<version>` (rewritten here as
* `?_k=qcard&slug=<slug>`). Only an allow-listed slug is ever rendered, from the spoiler-safe card
* model (prompt, context, scale ends; never the answer). The canonical URL is the only one rendered,
* so the CDN keeps one image per version and slug for a year; anything else is redirected to it
* first. Unknown or malformed slugs, an exhausted render budget or a render failure get /og.png.
*/
async function handleQuestionCard(request, url, deps) {
	const fallback = () => new Response(null, {
		status: 302,
		headers: {
			Location: `${deps.origin}/og.png`,
			"Cache-Control": "no-store"
		}
	});
	const raw = url.searchParams.get("slug");
	const promo = promoBySlug(raw);
	if (!promo || promoHeld(promo.slug, deps.today())) return fallback();
	const score = parseQuestionClaim(url.search)?.score ?? null;
	const keys = [...url.searchParams.keys()].filter((k) => k !== "_k").sort().join(",");
	if (raw !== promo.slug || url.searchParams.get("v") !== "2" || keys !== (score === null ? "slug,v" : "s,slug,v")) return new Response(null, {
		status: 301,
		headers: {
			Location: `${deps.origin}${questionCardPath(promo.slug, score)}`,
			"Cache-Control": "public, max-age=86400"
		}
	});
	if (!deps.renderQuestion || deps.allowRender && !deps.allowRender(`q:${promo.slug}${score === null ? "" : `:${score}`}`)) return fallback();
	try {
		const model = score === null ? questionCardModel(promo.example.question) : questionResultCardModel(promo.example.question, {
			points: score,
			hit: null
		});
		const png = await deps.renderQuestion(model);
		return new Response(request.method === "HEAD" ? null : png, { headers: {
			"Content-Type": "image/png",
			"Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
			"X-Content-Type-Options": "nosniff"
		} });
	} catch {
		return fallback();
	}
}
/**
* A standalone question link, `/q/<slug>` (rewritten here as `?_k=q&slug=<slug>`). Crawlers get
* the question as the preview title and its own card image, `/q/<slug>/card.png` (never the
* answer, which only the app reveals); people are
* refreshed into the app at `/?q=<slug>`. Attribution survives the hop: explicit `utm_*` tags are
* forwarded, otherwise the inbound referrer's fixed channel (the same allow-list the app uses) is
* added as `utm_source`, or `question` when there is none. Unknown slugs get the generic page.
*/
function handleQuestion(request, url, origin, today) {
	const raw = url.searchParams.get("slug");
	const promo = promoBySlug(raw);
	const crawler = isCrawler(request.headers.get("user-agent"));
	const target = new URLSearchParams();
	const slug = promo?.slug ?? (raw && raw.length <= 60 && PROMO_SLUG.test(raw.trim().toLowerCase()) ? raw.trim().toLowerCase() : null);
	if (slug) target.set("q", slug);
	const claim = promo ? parseQuestionClaim(url.search) : null;
	if (claim) {
		target.set("s", String(claim.score));
		if (claim.method) target.set("m", claim.method);
	}
	for (const [k, v] of url.searchParams) if (/^utm_(source|medium|campaign|content)$/.test(k) && v.length <= 60) target.set(k, v);
	if (!target.has("utm_source")) {
		const channel = referralChannel("", request.headers.get("referer") ?? "", request.headers.get("user-agent") ?? "");
		if (channel) target.set("utm_source", channel);
		else if (promo) target.set("utm_source", "question");
	}
	const query = target.toString();
	const href = query ? `/?${query}` : "/";
	const preview = promo && !(today && promoHeld(promo.slug, today)) ? questionPreview(promo, origin, claim?.score ?? null) : null;
	const html = sharePage({
		origin,
		url: preview?.url ?? `${origin}/`,
		title: preview?.title ?? GENERIC.title,
		description: preview?.description ?? GENERIC.description,
		image: preview?.image ?? `${origin}/og.png`,
		imageAlt: preview?.imageAlt ?? GENERIC.imageAlt,
		target: href,
		refresh: !crawler,
		large: true,
		linkText: promo ? "Play this question" : "Play today’s game"
	});
	return new Response(request.method === "HEAD" ? null : html, {
		status: promo ? 200 : 404,
		headers: {
			"Content-Type": "text/html; charset=utf-8",
			"Cache-Control": "private, no-store"
		}
	});
}
async function handleShare(request, deps) {
	if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", {
		status: 405,
		headers: { Allow: "GET, HEAD" }
	});
	const url = new URL(request.url);
	if (url.searchParams.get("_k") === "q") return handleQuestion(request, url, deps.origin, deps.today());
	if (url.searchParams.get("_k") === "qcard") return handleQuestionCard(request, url, deps);
	const card = url.pathname.endsWith("/card.png") || url.searchParams.get("_k") === "card";
	url.searchParams.delete("_k");
	const search = url.searchParams.toString();
	const parsed = await parseShare(search, deps);
	const fallbackImage = `${deps.origin}/og.png`;
	if (card) {
		if (!parsed.ok || !parsed.model) return Response.redirect(fallbackImage, 302);
		const canonical = parsed.query.toString();
		if (sortedQuery(canonical) !== sortedQuery(search)) return new Response(null, {
			status: 301,
			headers: {
				Location: `${deps.origin}/c/card.png?${canonical}`,
				"Cache-Control": "public, max-age=86400"
			}
		});
		if (deps.allowRender && !deps.allowRender(canonical)) return new Response(null, {
			status: 302,
			headers: {
				Location: fallbackImage,
				"Cache-Control": "no-store"
			}
		});
		try {
			const png = await deps.render(parsed.model, "og");
			return new Response(request.method === "HEAD" ? null : png, { headers: {
				"Content-Type": "image/png",
				"Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
				"X-Content-Type-Options": "nosniff"
			} });
		} catch {
			return Response.redirect(fallbackImage, 302);
		}
	}
	const crawler = isCrawler(request.headers.get("user-agent"));
	const page = (o, maxAge) => new Response(request.method === "HEAD" ? null : sharePage({
		...o,
		origin: deps.origin,
		refresh: !crawler
	}), { headers: {
		"Content-Type": "text/html; charset=utf-8",
		"Cache-Control": `public, max-age=0, s-maxage=${maxAge}`,
		Vary: "User-Agent"
	} });
	if (!parsed.ok) {
		const params = new URLSearchParams(search);
		const target = search.length <= 300 && params.getAll("day").length === 1 ? gameHref(search) : "/";
		return page({
			url: `${deps.origin}/`,
			title: GENERIC.title,
			description: GENERIC.description,
			image: fallbackImage,
			imageAlt: GENERIC.imageAlt,
			target,
			large: true
		}, 300);
	}
	const target = gameHref(search);
	const self = `${deps.origin}/c?${new URLSearchParams(search).toString()}`;
	if (!parsed.model) {
		const pub = publicNumber(parsed.day, deps.season, deps.today());
		return page({
			url: self,
			title: parsed.vs !== null && parsed.vs > 0 ? previewTitle({
				total: parsed.vs,
				untimed: false,
				label: pub.label
			}) : `Play Stat Window ${pub.label}`,
			description: PREVIEW_DESCRIPTION,
			image: fallbackImage,
			imageAlt: GENERIC.imageAlt,
			target,
			large: true
		}, 3600);
	}
	const m = parsed.model;
	const stats = statLine(m);
	return page({
		url: self,
		title: previewTitle(m),
		description: PREVIEW_DESCRIPTION,
		image: `${deps.origin}/c/card.png?${parsed.query.toString()}`,
		imageAlt: `Stat Window ${m.label} scorecard: ${m.total} of 500${stats ? `, ${stats}` : ""}. “${m.headline}” ${m.closer}`,
		target,
		large: true
	}, 86400);
}
/** A per-instance sliding budget: at most `perMinute` new renders a minute. */
function renderBudget(perMinute, now = Date.now) {
	let windowStart = now();
	let count = 0;
	return () => {
		const t = now();
		if (t - windowStart >= 6e4) {
			windowStart = t;
			count = 0;
		}
		count++;
		return count <= perMinute;
	};
}
// server/question-card-render.ts
/**
* Renders a question card (src/share/question-card.ts) to PNG with @napi-rs/canvas: used by the
* share function (api/share.js) for `/q/<slug>/card.png` and by the Social Content Studio
* (scripts/social) for local preview assets, so both produce the same image.
*/
var DM_SANS_FILE = path.join("node_modules", "@fontsource-variable", "dm-sans", "files", "dm-sans-latin-wght-normal.woff2");
var ready = false;
async function renderQuestionCardPng(model, root = process.cwd()) {
	if (!ready) {
		GlobalFonts.registerFromPath(path.join(root, DM_SANS_FILE), "DM Sans Variable");
		globalThis.Path2D ??= Path2D$1;
		ready = true;
	}
	const canvas = createCanvas(QUESTION_CARD_SIZE.width, QUESTION_CARD_SIZE.height);
	paintQuestionCard(canvas.getContext("2d"), model, "'DM Sans Variable'");
	return new Uint8Array(await canvas.encode("png"));
}
// server/vercel-share-entry.ts
/**
* Vercel Function entry for personalized challenge links and their preview images, bundled
* by `npm run api:build` into api/share.js. @napi-rs/canvas stays external (a native module
* Vercel installs from package.json); everything else is the tested source.
*/
var FONT = path.join(process.cwd(), "node_modules", "@fontsource-variable", "dm-sans", "files", "dm-sans-latin-wght-normal.woff2");
var fontReady = false;
async function render(model, format) {
	if (!fontReady) {
		GlobalFonts.registerFromPath(FONT, "DM Sans Variable");
		globalThis.Path2D ??= Path2D$1;
		fontReady = true;
	}
	const { width, height } = FORMAT_SIZE[format];
	const canvas = createCanvas(width, height);
	paintShareCard(canvas.getContext("2d"), model, format, "'DM Sans Variable'");
	const png = await canvas.encode("png");
	return new Uint8Array(png);
}
var known = /* @__PURE__ */ new Map();
var deps = {
	origin: CANONICAL_ORIGIN,
	today: () => puzzleDay(/* @__PURE__ */ new Date()),
	season: { launchDay: LAUNCH_DAY },
	async dayExists(day) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
		if (known.has(day)) return known.get(day);
		let ok = false;
		try {
			await access(path.join(process.cwd(), "content", "days", `${day}.json`));
			ok = true;
		} catch {
			ok = false;
		}
		known.set(day, ok);
		return ok;
	},
	render,
	renderQuestion: (model) => renderQuestionCardPng(model),
	allowRender: renderBudget(120)
};
var vercel_share_entry_default = { fetch(request) {
	return handleShare(request, deps);
} };
export { vercel_share_entry_default as default };
