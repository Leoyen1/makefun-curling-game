// Match state: ends, hammer, turn order, scoring and the free-guard
// zone. A match is 10 ends of 8 stones a side; the team holding the
// hammer throws last in the end.

import { ENDS_IN_MATCH, HOUSE_R, STONES_PER_TEAM, TEE_X, otherTeam } from "./config.js";
import { distanceToTee } from "./physics.js";

export function newMatch() {
  return {
    end: 1,
    hammer: "red",            // player holds hammer in the first end
    stones: [],
    thrown: { red: 0, blue: 0 },
    scores: [],               // per end: {red, blue}
    totals: { red: 0, blue: 0 },
    phase: "aim",             // aim | sliding | aiThink | endBanner | matchEnd
    banner: "",
    bannerUntil: 0,
    lastEndSummary: "",
  };
}

export function stonesLeft(match, team) {
  return STONES_PER_TEAM - match.thrown[team];
}

export function endFinished(match) {
  return match.thrown.red >= STONES_PER_TEAM &&
         match.thrown.blue >= STONES_PER_TEAM;
}

// Non-hammer throws first, then teams alternate.
export function teamToThrow(match) {
  const first = otherTeam(match.hammer);
  const thrownTotal = match.thrown.red + match.thrown.blue;
  return thrownTotal % 2 === 0 ? first : match.hammer;
}

export function isLastStone(match, team) {
  return team === match.hammer && stonesLeft(match, team) === 1;
}

// Stones in the house, closest first.
export function houseStones(match) {
  return match.stones
    .filter((s) => s.live && distanceToTee(s) <= HOUSE_R + 0.145)
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
}

// Who is counting right now, and for how many.
export function counting(match) {
  const inHouse = houseStones(match);
  if (!inHouse.length) return { team: null, count: 0 };
  const team = inHouse[0].team;
  let count = 0;
  for (const s of inHouse) {
    if (s.team !== team) break;
    count++;
  }
  return { team, count };
}

// Score a finished end; returns {team, points} (team null = blank).
export function scoreEnd(match) {
  const c = counting(match);
  return { team: c.team, points: c.count };
}

// Apply a finished end: record it, move the hammer (blank ends keep
// it), and either set up the next end or finish the match.
export function applyEndResult(match) {
  const { team, points } = scoreEnd(match);
  const row = { red: 0, blue: 0 };
  if (team) {
    row[team] = points;
    match.totals[team] += points;
    match.hammer = otherTeam(team);
  }
  match.scores.push(row);
  match.lastEndSummary = team
    ? `${team === "red" ? "You score" : "Blue scores"} ${points} in end ${match.end}`
    : `End ${match.end} is blank — hammer stays`;
  if (match.end >= ENDS_IN_MATCH) {
    match.phase = "matchEnd";
  } else {
    match.end++;
    match.stones = [];
    match.thrown = { red: 0, blue: 0 };
    match.phase = "aim";
  }
  return { team, points };
}

export function matchWinner(match) {
  if (match.totals.red === match.totals.blue) return null;
  return match.totals.red > match.totals.blue ? "red" : "blue";
}

// A guard: in play in front of the house, between hog line and tee,
// not touching the house. The free-guard zone protects the opponent's
// guards until five stones have been thrown in the end.
export function isGuard(s) {
  return s.live && s.x > 9.5 && s.x < TEE_X &&
    distanceToTee(s) > HOUSE_R + 0.145;
}

export function freeGuardZoneActive(match) {
  return match.thrown.red + match.thrown.blue < 5;
}
