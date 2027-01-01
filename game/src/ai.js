// Blue's skip brain. It plans the way a skip calls a shot — draw,
// guard, freeze, takeout, peel — by simulating candidate deliveries
// with the real physics and valuing the position each one leaves.
// A little execution noise keeps it human; late ends with hammer
// make it bolder, protecting a lead makes it peel.

import { DRAW_SPEED, HOUSE_R, TEE_X, otherTeam } from "./config.js";
import { distanceToTee, simulateShot } from "./physics.js";
import { counting, freeGuardZoneActive, isGuard, isLastStone } from "./state.js";

// Value of a settled position from `team`'s point of view.
export function positionValue(stones, team) {
  const fake = { stones };
  const c = counting(fake);
  let value = 0;
  if (c.team === team) value += c.count * 1.0;
  if (c.team === otherTeam(team)) value -= c.count * 1.0;
  for (const s of stones) {
    if (!s.live) continue;
    const d = distanceToTee(s);
    const sign = s.team === team ? 1 : -1;
    if (d <= HOUSE_R + 0.145) value += sign * 0.22 * (1 - d / (HOUSE_R + 0.3));
    else if (isGuard(s)) value += sign * 0.1;
  }
  return value;
}

function candidateShots(match, team) {
  const shots = [];
  const opp = otherTeam(team);
  const oppBest = match.stones
    .filter((s) => s.live && s.team === opp)
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const aimAt = (x, y, speed, rot, label) => {
    shots.push({ angle: Math.atan2(y, x), speed, rot, label });
  };
  // Draws to spots in and around the house, both turns.
  for (const rot of [1, -1]) {
    for (const ty of [-0.85, -0.4, 0, 0.4, 0.85]) {
      for (const ds of [-0.22, -0.08, 0.05, 0.18]) {
        // Aim off by the expected curl so the stone bends onto target.
        aimAt(TEE_X, ty - rot * 0.7, DRAW_SPEED + ds, rot,
          ty === 0 ? "Draw to the button" : "Draw into the house");
      }
    }
    // Guards in front, centre and corner.
    for (const ty of [-0.7, 0, 0.7]) {
      aimAt(14.6, ty - rot * 0.5, DRAW_SPEED - 0.38, rot, "Guard");
      aimAt(15.6, ty - rot * 0.55, DRAW_SPEED - 0.27, rot, "Guard");
    }
    // Come-arounds: start wide, let the late curl hide the stone
    // behind whatever guard is already standing in front.
    for (const ty of [-0.95, 0.95]) {
      aimAt(TEE_X - 0.25, ty - rot * 1.05, DRAW_SPEED + 0.04, rot,
        "Come-around draw");
      aimAt(TEE_X + 0.35, ty - rot * 1.15, DRAW_SPEED + 0.14, rot,
        "Come-around draw");
    }
  }
  // Hits on the opponent's best stone: nose hit and thin edges.
  if (oppBest && distanceToTee(oppBest) <= HOUSE_R + 0.6) {
    for (const rot of [1, -1]) {
      for (const edge of [-0.16, -0.07, 0, 0.07, 0.16]) {
        for (const ds of [0.75, 1.25, 1.9, 2.7]) {
          aimAt(oppBest.x, oppBest.y + edge - rot * 0.22,
            DRAW_SPEED + ds, rot, ds > 2 ? "Peel" : "Takeout");
        }
      }
      // Freeze onto it.
      aimAt(oppBest.x - 0.3, oppBest.y - rot * 0.65, DRAW_SPEED + 0.02,
        rot, "Freeze");
      // Tap-back: enough weight to move the counter, not enough
      // to chase both stones through the house.
      for (const edge of [-0.05, 0.05]) {
        aimAt(oppBest.x, oppBest.y + edge - rot * 0.18,
          DRAW_SPEED + 0.42, rot, "Tap-back");
      }
    }
  }
  return shots;
}

// Choose Blue's delivery: {angle, speed, rot, label, sweep}.
export function planAiShot(match, team, rng) {
  const opp = otherTeam(team);
  const fgz = freeGuardZoneActive(match);
  const oppGuardsBefore = match.stones.filter(
    (s) => s.team === opp && isGuard(s)).length;
  const lastStone = isLastStone(match, team);
  const lead = match.totals[team] - match.totals[opp];
  let best = null;
  for (const shot of candidateShots(match, team)) {
    const { stones } = simulateShot(
      match.stones, team, shot.angle, shot.speed, shot.rot, null);
    // Free-guard zone: a shot that removes an opponent guard early
    // would be taken back, so never call it.
    if (fgz) {
      const oppGuardsAfter = stones.filter(
        (s) => s.team === opp && s.live && isGuard(s)).length;
      const removed = match.stones.some((s) => s.team === opp &&
        isGuard(s) && !stones.some((t) => t.live &&
          Math.hypot(t.x - s.x, t.y - s.y) < 0.05));
      if (removed && oppGuardsAfter < oppGuardsBefore) continue;
    }
    let value = positionValue(stones, team);
    // With hammer and the last stone, chase the extra point; ahead
    // late without hammer, prefer clearing the house.
    if (lastStone) value *= 1.35;
    if (match.end >= 8 && lead > 0 && team !== match.hammer &&
        shot.label === "Peel") value += 0.25;
    if (!best || value > best.value) best = { ...shot, value };
  }
  // Execution noise: small angle and weight errors, less on draws.
  const wobble = best.label.includes("Draw") || best.label === "Guard"
    ? 0.006 : 0.009;
  best.angle += (rng() - 0.5) * 2 * wobble;
  best.speed += (rng() - 0.5) * 0.09;
  best.sweep = rng() < 0.75;
  return best;
}
