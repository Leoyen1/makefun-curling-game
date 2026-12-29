// First Stone — match flow. You skip the red stones against Blue
// over 10 ends: drag to set line and weight, release to deliver,
// then sweep your stone home. Hammer (last stone) decides ends.

import { DRAW_SPEED, HACK_X, TEAMS, otherTeam } from "./config.js";
import {
  anyMoving, makeStone, simulateShot, stepStones, stoneInPlay, stoneSpeed,
} from "./physics.js";
import {
  applyEndResult, counting, endFinished, freeGuardZoneActive, isGuard,
  isLastStone, newMatch, teamToThrow,
} from "./state.js";
import { planAiShot } from "./ai.js";
import { BASE_SCALE, drawScene, makeView } from "./render.js";
import { createInput, dragShot } from "./input.js";
import {
  clack, initAudio, isMuted, releaseSound, scoreChime, setMuted,
  slideSound, sweepSwish, uiClick,
} from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let match = newMatch();
let view = makeView();
let aim = { angle: 0.012, speed: DRAW_SPEED, rot: 1 };
let delivered = null;
let sweepingNow = false;
let trail = [];
let aiTimer = 0;
let bannerTimer = 0;
let endBannerTimer = 0;
let snapshotBeforeShot = null;
let shotTeam = null;
let time = 0;
let lastSweepSound = 0;
const rng = Math.random;

const ui = {
  aimPath: null, aimSpeed: null, banner: "", endBanner: "",
  endBannerSub: "", rot: 1, trail, delivered: null,
  sweeping: false, time: 0,
};

function banner(text, seconds) {
  ui.banner = text;
  bannerTimer = seconds;
}

function turnBanner() {
  const team = teamToThrow(match);
  const last = isLastStone(match, team);
  if (team === "red") {
    banner(last ? "Hammer stone — make it count"
      : "Your stone — drag to aim, release to deliver", 3.2);
  } else {
    banner(last ? "Blue has the hammer stone" : "Blue to throw", 2.2);
  }
}

function deliver(team, angle, speed, rot) {
  snapshotBeforeShot = match.stones.map((s) => ({ ...s }));
  shotTeam = team;
  const stone = makeStone(team, HACK_X, 0);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.rot = rot;
  match.stones.push(stone);
  match.thrown[team]++;
  delivered = stone;
  trail = [];
  match.phase = "sliding";
  releaseSound();
}

// Free-guard zone: removing an opponent guard before five stones
// are thrown restores the position and takes the delivered stone off.
function checkFreeGuardZone() {
  if (!snapshotBeforeShot || !freeGuardZoneActive(
      { thrown: { red: match.thrown.red, blue: match.thrown.blue } })) {
    // thrown already includes this stone; zone covers first 4 thrown
    // plus this delivery, so test with the pre-shot count below.
  }
  const thrownBefore = snapshotBeforeShot
    ? match.thrown.red + match.thrown.blue - 1 : 99;
  if (thrownBefore >= 5 || !snapshotBeforeShot) return false;
  const opp = otherTeam(shotTeam);
  const removedGuard = snapshotBeforeShot.some((before) => {
    if (before.team !== opp || !isGuard(before)) return false;
    const now = match.stones.find((s) =>
      s.team === opp && Math.hypot(s.x - before.x, s.y - before.y) < 0.02);
    return !now || !now.live;
  });
  if (!removedGuard) return false;
  match.stones = snapshotBeforeShot;
  banner("Free-guard zone — guard restored, stone removed", 3.4);
  return true;
}

function settleShot() {
  for (const s of match.stones) {
    if (s.live && !stoneInPlay(s, true)) s.live = false;
  }
  checkFreeGuardZone();
  delivered = null;
  slideSound(0);
  if (endFinished(match)) {
    const { team, points } = applyEndResult(match);
    ui.endBanner = team
      ? `${team === "red" ? "YOU SCORE" : "BLUE SCORES"} ${points}`
      : "BLANK END";
    ui.endBannerSub = match.phase === "matchEnd"
      ? `Final: You ${match.totals.red} — ${match.totals.blue} Blue`
      : `${match.lastEndSummary} · Hammer: ${match.hammer === "red" ? "You" : "Blue"}`;
    endBannerTimer = 3.4;
    if (team) scoreChime();
    if (match.phase !== "matchEnd") match.phase = "endBanner";
    return;
  }
  match.phase = "aim";
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 1.15;
  }
}

function aiDeliver() {
  const shot = planAiShot(match, "blue", rng);
  banner(`Blue calls: ${shot.label.toLowerCase()}`, 2.4);
  deliver("blue", shot.angle, shot.speed, shot.rot);
  delivered.aiSweep = shot.sweep && (shot.label === "Takeout" || shot.label === "Peel");
}

function update(dt) {
  time += dt;
  ui.time = time;
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) ui.banner = "";
  }
  if (endBannerTimer > 0) {
    endBannerTimer -= dt;
    if (endBannerTimer <= 0) {
      ui.endBanner = "";
      if (match.phase === "endBanner") {
        match.phase = "aim";
        turnBanner();
        if (teamToThrow(match) === "blue") {
          match.phase = "aiThink";
          aiTimer = 1.0;
        }
      }
    }
  }
  // Camera eases between whole-sheet and house zoom.
  const targetScale = view.zoomed ? BASE_SCALE * 2.15 : BASE_SCALE;
  const targetCx = view.zoomed ? 16.4 : 9.8;
  view.scale += (targetScale - view.scale) * Math.min(1, dt * 5);
  view.cx += (targetCx - view.cx) * Math.min(1, dt * 5);

  if (match.phase === "aiThink") {
    aiTimer -= dt;
    if (aiTimer <= 0) aiDeliver();
  }

  if (match.phase === "sliding" && delivered) {
    const playerStone = shotTeam === "red";
    sweepingNow = playerStone
      ? input.isSweeping()
      : Boolean(delivered.aiSweep) && stoneSpeed(delivered) > 0.4 &&
        delivered.x > 6 && delivered.x < 18.6;
    if (sweepingNow && stoneSpeed(delivered) > 0.05) {
      trail.push({ x: delivered.x, y: delivered.y, t: time });
      if (time - lastSweepSound > 0.34) {
        sweepSwish();
        lastSweepSound = time;
      }
    }
    trail = trail.filter((p) => time - p.t < 2.8);
    ui.trail = trail;
    const simDt = dt * 1.5; // slide time runs brisk
    const steps = Math.max(1, Math.round(simDt / (1 / 240)));
    for (let i = 0; i < steps; i++) {
      stepStones(match.stones, simDt / steps, delivered, sweepingNow);
    }
    for (const s of match.stones) {
      if (s.lastHit > 0.25) {
        clack(s.lastHit / 3);
        s.lastHit = 0;
      }
    }
    slideSound(stoneSpeed(delivered));
    if (!anyMoving(match.stones)) settleShot();
  } else {
    sweepingNow = false;
    slideSound(0);
  }
  ui.delivered = delivered;
  ui.sweeping = sweepingNow;

  // Aim preview while it is the player's turn.
  ui.aimPath = null;
  ui.aimSpeed = null;
  if (match.phase === "aim" && teamToThrow(match) === "red") {
    const drag = input.dragging ? dragShot(input) : null;
    const angle = drag ? drag.angle : aim.angle;
    const speed = drag ? drag.speed : aim.speed;
    const { path } = simulateShot(match.stones, "red", angle, speed, aim.rot, null);
    ui.aimPath = path;
    ui.aimSpeed = speed;
  }
  ui.rot = aim.rot;
}

const input = createInput(canvas, {
  onFirstGesture: () => initAudio(),
  canAim: () => match.phase === "aim" && teamToThrow(match) === "red",
  onDeliver: (shot) => {
    if (match.phase === "aim" && teamToThrow(match) === "red") {
      deliver("red", shot.angle, shot.speed, aim.rot);
    }
  },
  onDeliverKey: () => {
    if (match.phase === "matchEnd") { restart(); return; }
    if (match.phase === "aim" && teamToThrow(match) === "red") {
      deliver("red", aim.angle, aim.speed, aim.rot);
    }
  },
  onTurn: (rot) => { aim.rot = rot; uiClick(); },
  onZoom: () => { view.zoomed = !view.zoomed; uiClick(); },
  onMute: () => setMuted(!isMuted()),
  onRestart: () => restart(),
  onNudge: (key) => {
    if (key === "arrowleft") aim.angle -= 0.0022;
    if (key === "arrowright") aim.angle += 0.0022;
    if (key === "arrowup") aim.speed = Math.min(7.6, aim.speed + 0.06);
    if (key === "arrowdown") aim.speed = Math.max(2.4, aim.speed - 0.06);
    aim.angle = Math.max(-0.16, Math.min(0.16, aim.angle));
  },
});

canvas.addEventListener("pointerdown", () => {
  if (match.phase === "matchEnd") restart();
});

function restart() {
  match = newMatch();
  delivered = null;
  trail = [];
  ui.trail = trail;
  ui.endBanner = "";
  view.zoomed = false;
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 1.0;
  }
}

// ---- staged scenes for screenshots (?shot=cover|aim|sweep|end) ----
function place(team, x, y, spin) {
  const s = makeStone(team, x, y);
  s.spin = spin || 0;
  s.crossedHog = true;
  s.touched = true;
  match.stones.push(s);
  return s;
}

function stageScene(name) {
  match = newMatch();
  match.end = 7;
  match.scores = [
    { red: 2, blue: 0 }, { red: 0, blue: 1 }, { red: 1, blue: 0 },
    { red: 0, blue: 2 }, { red: 0, blue: 0 }, { red: 2, blue: 0 },
  ];
  match.totals = { red: 5, blue: 3 };
  match.hammer = "red";
  // A lived-in house: red counting two, blue threatening, guards up.
  place("red", 17.35, -0.28, 0.6);
  place("red", 17.85, 0.42, 2.1);
  place("blue", 17.05, 0.55, 1.2);
  place("blue", 18.35, -0.75, 3.4);
  place("red", 15.1, 0.12, 0.3);    // centre guard
  place("blue", 14.35, -0.85, 1.9); // corner guard
  place("blue", 16.15, -1.25, 2.8);
  place("red", 18.7, 1.15, 4.2);
  match.thrown = { red: 4, blue: 5 };
  if (name === "cover" || name === "sweep") {
    // A red stone on its way in, brooms working, brush trail glowing.
    const s = place("red", name === "cover" ? 12.6 : 15.55, -0.32, 1.1);
    s.vx = 2.5; s.vy = 0.06; s.rot = 1;
    delivered = s;
    shotTeam = "red";
    match.phase = "sliding";
    match.thrown.red = 5;
    sweepingNow = true;
    ui.sweeping = true;
    ui.delivered = s;
    trail = [];
    for (let i = 0; i < 26; i++) {
      trail.push({
        x: s.x - i * 0.17, y: s.y + Math.sin(i * 0.4) * 0.05 - i * 0.004,
        t: time - i * 0.07,
      });
    }
    ui.trail = trail;
    banner(name === "cover"
      ? "End 7 — sweep it home!" : "Sweep! Hold the line…", 99);
    if (name === "sweep") { view.zoomed = true; view.scale = BASE_SCALE * 2.15; view.cx = 16.4; }
  } else if (name === "aim") {
    match.phase = "aim";
    aim = { angle: 0.045, speed: DRAW_SPEED + 0.1, rot: 1 };
    banner("Your stone — drag to aim, release to deliver", 99);
  } else if (name === "end") {
    match.phase = "endBanner";
    ui.endBanner = "YOU SCORE 2";
    ui.endBannerSub = "You score 2 in end 7 · Hammer: Blue";
    banner("", 0);
  }
}

const shotParam = new URLSearchParams(location.search).get("shot");
if (shotParam) {
  time = 10;
  ui.time = 10;
  stageScene(shotParam);
  if (shotParam === "aim") {
    const { path } = simulateShot(match.stones, "red", aim.angle, aim.speed, aim.rot, null);
    ui.aimPath = path;
    ui.aimSpeed = aim.speed;
  }
} else {
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 1.2;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotParam) update(dt);
  drawScene(ctx, match, view, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

void counting;
void TEAMS;
