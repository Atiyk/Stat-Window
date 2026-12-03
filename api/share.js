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
// src/share/outcome.ts
var GRADES = /^[HT0-9a-j]{5}$/;
/**
* Rebuilds the rounds from a link's `r` (five scores, already validated) and optional `g`.
* A `g` that is malformed or contradicts the scores is dropped: the rounds fall back to scores only.
*/
function decodeRounds(points, grades) {
	const fallback = () => points.map((p) => p > 0 ? {
		points: p,
		kind: "hit",
		tight: p
	} : {
		points: 0,
		kind: "unknown",
		tight: null
	});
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
	return out;
}
var correctCount = (rounds) => rounds.some((r) => r.kind === "unknown") ? null : rounds.filter((r) => r.kind === "hit").length;
/**
* Window width as a share of the scale, from its tightness: the inverse of the scoring curve
* (points = 100 * fraction^2, fraction = 1 - width share, near enough for a drawing).
*/
function widthShare(tight) {
	const fraction = Math.sqrt(Math.max(0, Math.min(100, tight)) / 100);
	return Math.max(.006, 1 - fraction);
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
var BY_ID = new Map(TIERS.map((t) => [t.id, t]));
var tierById = (id) => BY_ID.get(id);
/** The tier for a catch worth `precision` points (an integer 0-100), or null when that is not a valid value. */
function catchTier(precision) {
	if (!Number.isInteger(precision) || precision < 0 || precision > 100) return null;
	return TIERS.find((t) => t.min !== null && t.max !== null && precision >= t.min && precision <= t.max) ?? null;
}
/**
* One question's tier. Deterministic: the same round always gets the same tier.
* Returns null only when the round's outcome is unknown; it is never guessed.
*/
function questionTier(r) {
	if (r.kind === "miss" || r.kind === "near" || r.kind === "timeout") return tierById("brick");
	if (r.kind === "hit") return catchTier(r.tight ?? r.points);
	return r.points > 0 ? catchTier(r.points) : null;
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
/** Points available per question (scoring.ts MAX_POINTS_PER_ROUND; a test keeps them equal). */
var PER_QUESTION = 100;
var STANDARD_QUESTIONS = 5;
/**
* The archetype for a game's total. A game with another number of questions is scaled to
* the five-question bounds (never padded or truncated). Returns null for an impossible total.
*/
function archetypeOf(total, questions = STANDARD_QUESTIONS) {
	if (!Number.isInteger(questions) || questions < 1) return null;
	if (!Number.isInteger(total) || total < 0 || total > questions * PER_QUESTION) return null;
	const scaled = total * STANDARD_QUESTIONS / questions;
	let found = ARCHETYPES[0];
	for (const a of ARCHETYPES) if (scaled >= a.from) found = a;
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
		context: input.context ?? null,
		headline: copy.headline,
		closer: copy.closer,
		signature: signature(input.rounds),
		archetype: archetypeOf(total, input.rounds.length),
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
var C = {
	paper: "#F7F4EE",
	ink: "#132A47",
	soft: "#4E5F73",
	navy: "#17365D",
	copper: "#B94B21",
	band: "#C9D2DD",
	track: "#B7C0CB"
};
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
function roundedRect(ctx, x, y, w, h, r) {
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
		const w = Math.max(Math.max(4, h * .1), trackW * widthShare(r.tight ?? r.points));
		const left = mid - w / 2;
		const radius = Math.min(h * .22, w / 2);
		const lw = Math.max(3, h * .08);
		if (r.kind === "hit" && r.points > 0) {
			ctx.fillStyle = C.navy;
			roundedRect(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
		} else if (r.kind === "hit") {
			ctx.fillStyle = C.paper;
			roundedRect(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
			ctx.strokeStyle = C.navy;
			ctx.lineWidth = lw * .7;
			roundedRect(ctx, left + lw * .35, cy - h / 2 + lw * .35, w - lw * .7, h - lw * .7, radius);
			ctx.stroke();
		} else {
			ctx.fillStyle = C.paper;
			roundedRect(ctx, left, cy - h / 2, w, h, radius);
			ctx.fill();
			ctx.save();
			ctx.setLineDash([h * .2, h * .14]);
			ctx.lineWidth = lw;
			ctx.strokeStyle = C.soft;
			roundedRect(ctx, left + lw / 2, cy - h / 2 + lw / 2, Math.max(lw, w - lw), h - lw, radius);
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
	font(ctx, 800, size, family);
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
var EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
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
	ctx.font = `${size}px ${EMOJI_FONT}`;
	ctx.fillText(m.archetype.emoji, right - nameW - size * .4, y);
	ctx.restore();
}
function drawSignature(ctx, m, x, y, size) {
	ctx.save();
	ctx.font = `${size}px ${EMOJI_FONT}`;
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
function formatDay(day) {
	return (/* @__PURE__ */ new Date(`${day}T00:00:00Z`)).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		timeZone: "UTC"
	});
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
*   day gets the generic preview and the plain game. Nothing about an answer is read: the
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
			rounds: decodeRounds(link.rounds, g !== null && g.length === 5 ? g : null),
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
		`<main><p>${escape(opts.title)}</p><p><a href="${escape(opts.target)}">Play the same five questions</a></p></main>`,
		"</body></html>"
	].join("");
}
var GENERIC = {
	title: "Stat Window · Daily NBA trivia and stats game",
	description: "Five NBA stats every day. Set a range for each answer. A tighter hit scores more. Free to play, no account needed.",
	imageAlt: "Stat Window: five real NBA numbers. Bracket your best guess."
};
async function handleShare(request, deps) {
	if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", {
		status: 405,
		headers: { Allow: "GET, HEAD" }
	});
	const url = new URL(request.url);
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
	if (!parsed.ok) return page({
		url: `${deps.origin}/`,
		title: GENERIC.title,
		description: GENERIC.description,
		image: fallbackImage,
		imageAlt: GENERIC.imageAlt,
		target: "/",
		large: true
	}, 300);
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
	allowRender: renderBudget(120)
};
var vercel_share_entry_default = { fetch(request) {
	return handleShare(request, deps);
} };
export { vercel_share_entry_default as default };
