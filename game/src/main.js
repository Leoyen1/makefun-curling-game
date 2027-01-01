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
import { predictedZone, resultCall, shotCall } from "./coach.js";
import {
  createEffects, spawnImpact, spawnSweepSpray, updateEffects,
} from "./effects.js";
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
let lastSpray = 0;
let resultTimer = 0;
let aiCall = null;
const effects = createEffects();
const rng = Math.random;

const ui = {
  aimPath: null, aimSpeed: null, aimLabel: "", dragPower: null,
  dragAngle: 0, banner: "", endBanner: "", endBannerSub: "",
  rot: 1, trail, delivered: null, sweeping: false, time: 0,
  effects, shotCall: null, showCoach: true, coachStep: 1,
  result: null,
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
  ui.result = null;
  resultTimer = 0;
  if (team === "red") aiCall = null;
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
  const restored = checkFreeGuardZone();
  ui.result = restored
    ? {
        title: "Free-guard zone",
        detail: "Guard restored; delivered stone removed.",
      }
    : resultCall(snapshotBeforeShot || [], match, shotTeam || "red");
  resultTimer = 3.2;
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
    endBannerTimer = 2.8;
    if (team) scoreChime();
    if (match.phase !== "matchEnd") match.phase = "endBanner";
    return;
  }
  match.phase = "aim";
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 0.8;
  }
}

function aiDeliver() {
  const shot = planAiShot(match, "blue", rng);
  aiCall = {
    title: `Blue calls: ${shot.label}`,
    detail: "Watch the line bend; sweeping can hold it straighter.",
  };
  banner(`Blue calls: ${shot.label.toLowerCase()}`, 2.4);
  deliver("blue", shot.angle, shot.speed, shot.rot);
  delivered.aiSweep = shot.sweep &&
    ["Takeout", "Peel", "Tap-back"].includes(shot.label);
}

function update(dt) {
  time += dt;
  ui.time = time;
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) ui.banner = "";
  }
  if (resultTimer > 0) {
    resultTimer -= dt;
    if (resultTimer <= 0) ui.result = null;
  }
  updateEffects(effects, dt);
  view.shake = Math.max(0, view.shake - dt * 1.8);
  if (endBannerTimer > 0) {
    endBannerTimer -= dt;
    if (endBannerTimer <= 0) {
      ui.endBanner = "";
      if (match.phase === "endBanner") {
        match.phase = "aim";
        turnBanner();
        if (teamToThrow(match) === "blue") {
          match.phase = "aiThink";
          aiTimer = 0.75;
        }
      }
    }
  }
  // Auto camera: whole sheet to plan, then ease toward the house
  // once the delivered stone is past the hog line. Z overrides it;
  // C hands the camera back to the match.
  if (view.autoCamera) {
    view.zoomed = match.phase === "sliding" && delivered &&
      delivered.x > 10.4;
  }
  const targetScale = view.zoomed ? BASE_SCALE * 2.05 : BASE_SCALE;
  const targetCx = view.zoomed ? 16.2 : 9.8;
  view.scale += (targetScale - view.scale) * Math.min(1, dt * 4.2);
  view.cx += (targetCx - view.cx) * Math.min(1, dt * 4.2);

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
      if (time - lastSpray > 0.055) {
        spawnSweepSpray(effects, delivered, rng);
        lastSpray = time;
      }
      if (time - lastSweepSound > 0.34) {
        sweepSwish(stoneSpeed(delivered));
        lastSweepSound = time;
      }
    }
    trail = trail.filter((p) => time - p.t < 2.8);
    ui.trail = trail;
    // Brisk slide, brisker tail: the last metre should build
    // tension, not make the player wait for friction to finish.
    const speedNow = stoneSpeed(delivered);
    const pace = speedNow < 0.32 ? 2.7 : speedNow < 0.7 ? 2.15 : 1.5;
    const simDt = dt * pace;
    const steps = Math.max(1, Math.round(simDt / (1 / 240)));
    for (let i = 0; i < steps; i++) {
      stepStones(match.stones, simDt / steps, delivered, sweepingNow);
    }
    for (const s of match.stones) {
      if (s.lastHit > 0.25) {
        clack(s.lastHit / 3);
        spawnImpact(effects, s.x, s.y, s.lastHit / 3, s.team, rng);
        view.shake = Math.max(view.shake, Math.min(0.75, s.lastHit / 4));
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
  ui.aimLabel = "";
  ui.dragPower = null;
  if (match.phase === "aim" && teamToThrow(match) === "red") {
    const drag = input.dragging ? dragShot(input) : null;
    const angle = drag ? drag.angle : aim.angle;
    const speed = drag ? drag.speed : aim.speed;
    const { path } = simulateShot(match.stones, "red", angle, speed, aim.rot, null);
    ui.aimPath = path;
    ui.aimSpeed = speed;
    ui.aimLabel = predictedZone(path);
    if (drag) {
      ui.dragPower = drag.power;
      ui.dragAngle = drag.angle;
    }
  }
  ui.rot = aim.rot;
  ui.shotCall = shotTeam === "blue" && aiCall
    ? aiCall
    : shotCall(match, teamToThrow(match));
  ui.showCoach = match.end === 1 && match.thrown.red < 2 &&
    match.phase !== "matchEnd";
  ui.coachStep = match.phase === "sliding" && shotTeam === "red"
    ? 3
    : input.dragging ? 2 : 1;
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
  onZoom: () => {
    view.autoCamera = false;
    view.zoomed = !view.zoomed;
    uiClick();
  },
  onAutoCamera: () => {
    view.autoCamera = true;
    banner("Auto camera on", 1.4);
    uiClick();
  },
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
  shotTeam = null;
  aiCall = null;
  trail = [];
  ui.trail = trail;
  ui.endBanner = "";
  ui.result = null;
  resultTimer = 0;
  effects.rings = [];
  effects.particles = [];
  view.zoomed = false;
  view.autoCamera = true;
  view.shake = 0;
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 0.8;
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
  ui.showCoach = false;
  ui.shotCall = shotCall(match, "red");
  if (name === "cover" || name === "sweep") {
    // A red stone on its way in, brooms working, brush trail glowing.
    const s = place("red", name === "cover" ? 13.15 : 15.55, -0.32, 1.1);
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
    // Deterministic frost: the same impact/spray the live game
    // spawns, frozen at a readable instant for the screenshot.
    let seed = 1234567;
    const stagedRng = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    spawnSweepSpray(effects, s, stagedRng);
    spawnSweepSpray(effects, s, stagedRng);
    spawnImpact(effects, 17.35, -0.28, 0.72, "red", stagedRng);
    ui.shotCall = {
      title: "Sweep it home",
      detail: "Brooms cut friction and hold the curl straighter.",
    };
    banner(name === "cover"
      ? "End 7 — sweep it home!" : "Sweep! Hold the line…", 99);
    if (name === "sweep") {
      view.autoCamera = false;
      view.zoomed = true;
      view.scale = BASE_SCALE * 2.05;
      view.cx = 16.2;
    }
  } else if (name === "aim") {
    match.phase = "aim";
    aim = { angle: 0.045, speed: DRAW_SPEED + 0.1, rot: 1 };
    ui.showCoach = true;
    ui.coachStep = 1;
    ui.dragPower = 0.58;
    ui.dragAngle = aim.angle;
    ui.shotCall = {
      title: "Draw behind the guard",
      detail: "Gold ring is the predicted stop. Release to deliver.",
    };
    banner("Your stone — drag to aim, release to deliver", 99);
  } else if (name === "end") {
    // The hammer stone has just taken Blue out: impact frost,
    // counting halos and the result call carry the end, while the
    // scoreboard still shows end, hammer and totals.
    match.phase = "endBanner";
    match.thrown = { red: 8, blue: 8 };
    const hammerStone = place("red", 16.95, 0.18, 2.7);
    hammerStone.vx = 0.7;
    delivered = hammerStone;
    ui.delivered = hammerStone;
    ui.endBanner = "";
    ui.result = {
      title: "Takeout! Blue stone removed",
      detail: "You count 3 · Hammer passes to Blue",
    };
    ui.shotCall = {
      title: "Hammer stone does its job",
      detail: "Last stone advantage, converted for three.",
    };
    let seed = 7654321;
    const stagedRng = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    spawnImpact(effects, hammerStone.x, hammerStone.y, 0.95, "red",
      stagedRng);
    banner("End 7 — hammer takeout!", 99);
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
    ui.aimLabel = predictedZone(path);
  }
} else {
  turnBanner();
  if (teamToThrow(match) === "blue") {
    match.phase = "aiThink";
    aiTimer = 0.9;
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
