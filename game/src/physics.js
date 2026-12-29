// Stone motion: ice friction, curl from rotation, sweeping, and
// stone-on-stone collisions. Pure functions over plain stone objects
// {x, y, vx, vy, rot, team, live} so the AI can simulate shots with
// exactly the physics the player gets.

import {
  BACK_X, CURL_ACCEL, HOG_X, ICE_FRICTION, RESTITUTION, SHEET_HALF_W,
  STONE_R, STOP_SPEED, SWEEP_CURL_FACTOR, SWEEP_FRICTION_FACTOR, TEE_X,
} from "./config.js";

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, rot: 0, spin: 0,
    live: true, moving: false, crossedHog: false, touched: false,
    fade: 1,
  };
}

export function stoneSpeed(s) {
  return Math.hypot(s.vx, s.vy);
}

export function distanceToTee(s) {
  return Math.hypot(s.x - TEE_X, s.y);
}

// Advance every live stone by dt seconds. `sweeping` applies to the
// delivered stone only: less friction, and the line straightens.
export function stepStones(stones, dt, delivered, sweeping) {
  for (const s of stones) {
    if (!s.live) continue;
    const speed = stoneSpeed(s);
    if (speed <= 0) { s.moving = false; continue; }
    s.moving = true;
    const swept = sweeping && s === delivered;
    const friction = ICE_FRICTION * (swept ? SWEEP_FRICTION_FACTOR : 1);
    // Curl: lateral acceleration, stronger as the stone slows down.
    const bite = Math.min(1.15, Math.max(0.18, 1.5 - speed * 0.22));
    const curl = CURL_ACCEL * s.rot * bite * (swept ? SWEEP_CURL_FACTOR : 1);
    const ux = s.vx / speed, uy = s.vy / speed;
    // Perpendicular to travel; rot +1 curls toward -y (down-screen at
    // delivery), rot -1 toward +y, matching an in/out turn release.
    s.vx += (-uy * curl - ux * friction) * dt;
    s.vy += (ux * curl - uy * friction) * dt;
    const newSpeed = stoneSpeed(s);
    if (newSpeed < STOP_SPEED || (newSpeed > speed && speed < 0.2)) {
      s.vx = 0; s.vy = 0; s.moving = false;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.spin += s.rot * dt * (0.6 + speed * 0.25);
    if (s.x - STONE_R > HOG_X) s.crossedHog = true;
  }
  resolveCollisions(stones);
}

function resolveCollisions(stones) {
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.live) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.live) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_R * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      // Separate the overlap evenly.
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic exchange along the contact normal.
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        const impulse = rel * (1 + RESTITUTION) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.touched = true; b.touched = true;
        a.lastHit = rel; b.lastHit = rel;
      }
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.live && stoneSpeed(s) > 0);
}

// A stone stays in play while it is on the sheet, short of the back
// line, and — once everything stops — either past the hog line or
// having been moved by another stone.
export function stoneInPlay(s, settled) {
  if (Math.abs(s.y) > SHEET_HALF_W + STONE_R) return false;
  if (s.x - STONE_R > BACK_X) return false;
  if (settled && !s.crossedHog && !s.touched && s.x < HOG_X) return false;
  return true;
}

// Simulate one delivery on cloned stones; returns the settled clones.
// Used for the aim preview and by the AI planner.
export function simulateShot(stones, team, angle, speed, rot, sweepPlan) {
  const clones = stones.filter((s) => s.live).map((s) => ({ ...s }));
  const delivered = makeStone(team, 0, 0);
  delivered.vx = Math.cos(angle) * speed;
  delivered.vy = Math.sin(angle) * speed;
  delivered.rot = rot;
  clones.push(delivered);
  const path = [{ x: delivered.x, y: delivered.y }];
  const dt = 1 / 120;
  for (let step = 0; step < 3600; step++) {
    const t = step * dt;
    const sweeping = sweepPlan ? sweepPlan(delivered, t) : false;
    stepStones(clones, dt, delivered, sweeping);
    if (step % 6 === 0) path.push({ x: delivered.x, y: delivered.y });
    if (!anyMoving(clones)) break;
  }
  for (const s of clones) if (!stoneInPlay(s, true)) s.live = false;
  return { stones: clones, delivered, path };
}
