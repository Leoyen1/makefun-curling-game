// All drawing: the night rink, the sheet from above, house rings,
// granite stones with coloured handles, the glowing brush trail,
// aim preview, power meter and the scoreboard. Canvas 2D only.

import {
  BACK_X, CANVAS_H, CANVAS_W, DRAW_SPEED, ENDS_IN_MATCH, HACK_X, HOG_X,
  HOUSE_R, MAX_SPEED, MIN_SPEED, RING_RADII, SHEET_HALF_W, SHEET_MAX_X,
  SHEET_MIN_X, STONE_R, TEAMS, TEE_X, weightName,
} from "./config.js";
import { counting, stonesLeft } from "./state.js";

export const BASE_SCALE = 53; // pixels per metre, whole sheet in frame
const SHEET_CY = 378;         // screen y of the sheet centre line

export function makeView() {
  return { scale: BASE_SCALE, cx: 9.8, cy: 0, zoomed: false };
}

export function worldToScreen(view, x, y) {
  return [
    CANVAS_W / 2 + (x - view.cx) * view.scale,
    SHEET_CY + (y - view.cy) * view.scale,
  ];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- arena and ice -------------------------------------------------

function drawArena(ctx, view, t) {
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, "#0a1226");
  g.addColorStop(0.55, "#101c38");
  g.addColorStop(1, "#0a1020");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Neighbouring sheets, dim, above and below ours.
  for (const dy of [-4.4, 4.4]) {
    const [x0, y0] = worldToScreen(view, SHEET_MIN_X, dy - SHEET_HALF_W);
    const [x1, y1] = worldToScreen(view, SHEET_MAX_X, dy + SHEET_HALF_W);
    ctx.fillStyle = "rgba(70,100,150,0.16)";
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const [hx, hy] = worldToScreen(view, TEE_X, dy);
    ctx.strokeStyle = "rgba(120,160,220,0.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, HOUSE_R * view.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Floodlight pools.
  for (const lx of [180, 640, 1100]) {
    const rg = ctx.createRadialGradient(lx, SHEET_CY, 40, lx, SHEET_CY, 430);
    rg.addColorStop(0, "rgba(190,220,255,0.13)");
    rg.addColorStop(1, "rgba(190,220,255,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(lx - 430, 0, 860, CANVAS_H);
  }
  // Boards.
  const [bx0, by0] = worldToScreen(view, SHEET_MIN_X - 0.55, -SHEET_HALF_W - 0.5);
  const [bx1, by1] = worldToScreen(view, SHEET_MAX_X + 0.55, SHEET_HALF_W + 0.5);
  ctx.fillStyle = "#1b2a4a";
  roundRect(ctx, bx0, by0, bx1 - bx0, by1 - by0, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,240,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Sponsor boards text along the top board.
  ctx.fillStyle = "rgba(200,222,255,0.5)";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("F I R S T   S T O N E   C U R L I N G   C L U B", CANVAS_W / 2, by0 + 20);
  void t;
}

function drawIce(ctx, view) {
  const [x0, y0] = worldToScreen(view, SHEET_MIN_X, -SHEET_HALF_W);
  const [x1, y1] = worldToScreen(view, SHEET_MAX_X, SHEET_HALF_W);
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#cfe2f2");
  g.addColorStop(0.5, "#eaf3fb");
  g.addColorStop(1, "#c9def0");
  ctx.fillStyle = g;
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 8);
  ctx.fill();
  // Pebble speckle, deterministic so it never shimmers.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  let seed = 1234567;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 900; i++) {
    const px = x0 + rand() * (x1 - x0);
    const py = y0 + rand() * (y1 - y0);
    ctx.fillRect(px, py, 1.6, 1.6);
  }
  ctx.fillStyle = "rgba(120,160,205,0.25)";
  for (let i = 0; i < 500; i++) {
    const px = x0 + rand() * (x1 - x0);
    const py = y0 + rand() * (y1 - y0);
    ctx.fillRect(px, py, 1.4, 1.4);
  }
  const line = (wx, color, width, dash) => {
    const [lx] = worldToScreen(view, wx, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    ctx.moveTo(lx, y0 + 3);
    ctx.lineTo(lx, y1 - 3);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Centre line along the sheet.
  const [, cy] = worldToScreen(view, 0, 0);
  ctx.strokeStyle = "rgba(70,110,170,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + 4, cy);
  ctx.lineTo(x1 - 4, cy);
  ctx.stroke();
  line(HACK_X, "rgba(40,60,100,0.55)", 3);          // hack line
  line(HOG_X, "rgba(198,47,59,0.75)", 5);           // hog line
  line(TEE_X, "rgba(40,60,100,0.4)", 2);            // tee line
  line(BACK_X, "rgba(40,60,100,0.55)", 3);          // back line
  // Hacks: two rubber footholds.
  for (const hy of [-0.16, 0.16]) {
    const [hx, hyy] = worldToScreen(view, HACK_X, hy);
    ctx.fillStyle = "#22314f";
    roundRect(ctx, hx - 14, hyy - 4, 20, 8, 3);
    ctx.fill();
  }
  // Labels a curler reads at a glance.
  ctx.fillStyle = "rgba(35,60,105,0.65)";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  const [hogX] = worldToScreen(view, HOG_X, 0);
  ctx.fillText("HOG LINE", hogX, y0 + 16);
  const [backX] = worldToScreen(view, BACK_X, 0);
  ctx.fillText("BACK LINE", backX, y0 + 16);
}

function drawHouse(ctx, view) {
  const [cx, cy] = worldToScreen(view, TEE_X, 0);
  const fills = ["#2e5fa3", "#f4f8fc", "#c62f3b", "#f4f8fc"];
  for (let i = 0; i < RING_RADII.length; i++) {
    ctx.fillStyle = fills[i];
    ctx.beginPath();
    ctx.arc(cx, cy, RING_RADII[i] * view.scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(30,50,90,0.5)";
  ctx.lineWidth = 1.5;
  for (const r of RING_RADII) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * view.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The button.
  ctx.fillStyle = "#c62f3b";
  ctx.beginPath();
  ctx.arc(cx, cy, 0.045 * view.scale, 0, Math.PI * 2);
  ctx.fill();
}

// ---- stones, brush, aim --------------------------------------------

export function drawStone(ctx, view, s) {
  const [x, y] = worldToScreen(view, s.x, s.y);
  const r = STONE_R * view.scale;
  const team = TEAMS[s.team];
  ctx.save();
  ctx.globalAlpha = s.fade;
  // Shadow.
  ctx.fillStyle = "rgba(20,40,80,0.3)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.25, y + r * 0.4, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  g.addColorStop(0, "#9fb2c4");
  g.addColorStop(0.55, "#5d7186");
  g.addColorStop(1, "#33455c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(15,30,55,0.65)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Coloured band and handle, turning with the stone's spin.
  ctx.fillStyle = team.stone;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.stoneDark;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.spin);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -r * 0.52, -r * 0.17, r * 1.04, r * 0.34, r * 0.16);
  ctx.fill();
  ctx.fillStyle = team.stone;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// Glowing ribbon where the brooms have been, plus the broom heads
// working just ahead of the sliding stone.
export function drawBrushTrail(ctx, view, trail, stone, sweeping, t) {
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const age = Math.min(1, (t - b.t) / 2.6);
      if (age >= 1) continue;
      const [ax, ay] = worldToScreen(view, a.x, a.y);
      const [bx, by] = worldToScreen(view, b.x, b.y);
      ctx.strokeStyle = `rgba(120,220,255,${0.5 * (1 - age)})`;
      ctx.lineWidth = STONE_R * 2.4 * view.scale * (1 - age * 0.5);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }
  if (stone && sweeping) {
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    const ux = stone.vx / speed, uy = stone.vy / speed;
    for (const side of [-1, 1]) {
      const wob = Math.sin(t * 26 + side * 2.1) * 0.09;
      const wx = stone.x + ux * 0.42 + (-uy) * (side * 0.17 + wob);
      const wy = stone.y + uy * 0.42 + ux * (side * 0.17 + wob);
      const [bx, by] = worldToScreen(view, wx, wy);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.atan2(uy, ux));
      ctx.fillStyle = "#ffd75e";
      roundRect(ctx, -0.16 * view.scale, -0.05 * view.scale,
        0.32 * view.scale, 0.1 * view.scale, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,60,20,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-0.55 * view.scale, side * 0.3 * view.scale);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawAimPreview(ctx, view, path, team) {
  ctx.fillStyle = TEAMS[team].glow;
  for (let i = 4; i < path.length; i += 2) {
    const [x, y] = worldToScreen(view, path[i].x, path[i].y);
    const r = 3.4 - Math.min(1.6, i / path.length * 1.6);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (path.length) {
    const last = path[path.length - 1];
    const [x, y] = worldToScreen(view, last.x, last.y);
    ctx.strokeStyle = TEAMS[team].stone;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, STONE_R * view.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---- HUD -------------------------------------------------------------

function drawScoreboard(ctx, match) {
  const x = 330, y = 14, cellW = 34, rowH = 26;
  const w = 92 + cellW * ENDS_IN_MATCH + 52;
  ctx.fillStyle = "rgba(8,16,36,0.88)";
  roundRect(ctx, x, y, w, rowH * 3 + 8, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,240,0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillStyle = "#9fc2ee";
  ctx.fillText("END", x + 46, y + 18);
  for (let e = 1; e <= ENDS_IN_MATCH; e++) {
    ctx.fillStyle = e === match.end ? "#ffd75e" : "#9fc2ee";
    ctx.fillText(String(e), x + 92 + cellW * (e - 0.5), y + 18);
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillText("TOTAL", x + 92 + cellW * ENDS_IN_MATCH + 26, y + 18);
  const rows = [["red", "YOU"], ["blue", "BLUE"]];
  rows.forEach(([team, label], ri) => {
    const ry = y + 8 + rowH * (ri + 1);
    ctx.fillStyle = TEAMS[team].stone;
    ctx.beginPath();
    ctx.arc(x + 18, ry + 9, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#eaf2ff";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 31, ry + 14);
    ctx.textAlign = "center";
    ctx.font = "700 14px system-ui, sans-serif";
    for (let e = 1; e <= ENDS_IN_MATCH; e++) {
      const row = match.scores[e - 1];
      ctx.fillStyle = row && row[team] > 0 ? "#ffd75e" : "rgba(220,235,255,0.75)";
      ctx.fillText(row ? String(row[team]) : "·",
        x + 92 + cellW * (e - 0.5), ry + 14);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 17px system-ui, sans-serif";
    ctx.fillText(String(match.totals[team]),
      x + 92 + cellW * ENDS_IN_MATCH + 26, ry + 15);
    // Gold bar under the team holding the hammer this end.
    if (match.hammer === team && match.phase !== "matchEnd") {
      ctx.fillStyle = "#ffd75e";
      ctx.fillRect(x + 31, ry + 19, 44, 3);
    }
  });
}

function drawTitleAndStatus(ctx, match, ui) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px Georgia, serif";
  ctx.fillText("FIRST STONE", 26, 48);
  ctx.fillStyle = "#9fc2ee";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText("a curling match · 10 ends · hammer wins games", 28, 70);
  // End and counting readout.
  const c = counting(match);
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.fillStyle = "#ffd75e";
  const endText = match.phase === "matchEnd"
    ? "MATCH COMPLETE"
    : `END ${match.end} OF ${ENDS_IN_MATCH}`;
  ctx.fillText(endText, 28, 102);
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillStyle = "#dbe9fb";
  const countText = c.team
    ? `${c.team === "red" ? "You are" : "Blue is"} counting ${c.count}`
    : "House is empty";
  ctx.fillText(countText, 28, 124);
  ctx.fillStyle = "#ffd75e";
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillText(match.phase === "matchEnd" ? "" :
    `Hammer: ${match.hammer === "red" ? "You (last stone)" : "Blue (last stone)"}`,
    28, 146);
  // Stones remaining as pips, top right.
  ctx.textAlign = "right";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillStyle = "#9fc2ee";
  ctx.fillText("STONES LEFT", CANVAS_W - 26, 34);
  for (const [team, py] of [["red", 52], ["blue", 78]]) {
    for (let i = 0; i < 8; i++) {
      const px = CANVAS_W - 30 - i * 24;
      ctx.fillStyle = i < stonesLeft(match, team)
        ? TEAMS[team].stone : "rgba(120,150,200,0.25)";
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(px - 5, py - 1.5, 10, 3);
    }
  }
  void ui;
}

function drawPowerMeter(ctx, ui) {
  const x = 340, y = CANVAS_H - 64, w = 600, h = 20;
  ctx.fillStyle = "rgba(8,16,36,0.88)";
  roundRect(ctx, x - 14, y - 34, w + 28, 74, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,240,0.4)";
  ctx.stroke();
  const frac = (s) => (s - MIN_SPEED) / (MAX_SPEED - MIN_SPEED);
  const zones = [
    [MIN_SPEED, DRAW_SPEED - 0.55, "#3d7ea6", "GUARD"],
    [DRAW_SPEED - 0.55, DRAW_SPEED + 0.35, "#39b06b", "DRAW"],
    [DRAW_SPEED + 0.35, DRAW_SPEED + 1.15, "#c9a13b", "HACK"],
    [DRAW_SPEED + 1.15, DRAW_SPEED + 2.1, "#d2691e", "TAKEOUT"],
    [DRAW_SPEED + 2.1, MAX_SPEED, "#c62f3b", "PEEL"],
  ];
  ctx.textAlign = "center";
  ctx.font = "700 10px system-ui, sans-serif";
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x + frac(a) * w, y, (frac(b) - frac(a)) * w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#eaf2ff";
    ctx.fillText(label, x + (frac(a) + frac(b)) / 2 * w, y - 8);
  }
  if (ui.aimSpeed != null) {
    const px = x + frac(ui.aimSpeed) * w;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(px, y - 4);
    ctx.lineTo(px - 7, y - 16);
    ctx.lineTo(px + 7, y - 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(px - 1.5, y, 3, h);
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.fillStyle = "#ffd75e";
    ctx.fillText(weightName(ui.aimSpeed), x + w / 2, y + h + 22);
  }
}

function drawTurnBanner(ctx, ui) {
  if (!ui.banner) return;
  ctx.textAlign = "center";
  ctx.font = "800 21px system-ui, sans-serif";
  const w = ctx.measureText(ui.banner).width + 44;
  ctx.fillStyle = "rgba(8,16,36,0.85)";
  roundRect(ctx, CANVAS_W / 2 - w / 2, 128, w, 38, 19);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,215,94,0.55)";
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText(ui.banner, CANVAS_W / 2, 154);
}

function drawHelp(ctx, ui) {
  ctx.textAlign = "left";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillStyle = "rgba(190,214,245,0.9)";
  ctx.fillText("Drag to aim + weight, release to deliver", 26, CANVAS_H - 78);
  ctx.fillText("A / D — in-turn / out-turn curl", 26, CANVAS_H - 56);
  ctx.fillText("Hold mouse or S — sweep (faster, straighter)", 26, CANVAS_H - 34);
  ctx.textAlign = "right";
  ctx.fillText(`Turn: ${ui.rot > 0 ? "IN-TURN ↷" : "OUT-TURN ↶"}`,
    CANVAS_W - 26, CANVAS_H - 78);
  ctx.fillText("Z house zoom · M sound · R new match",
    CANVAS_W - 26, CANVAS_H - 56);
  ctx.fillText("Guards are protected early (free-guard zone)",
    CANVAS_W - 26, CANVAS_H - 34);
}

function drawEndOverlay(ctx, match, ui) {
  if (match.phase !== "matchEnd" && !ui.endBanner) return;
  ctx.fillStyle = "rgba(5,10,24,0.55)";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = "center";
  if (match.phase === "matchEnd") {
    const won = match.totals.red > match.totals.blue;
    const tied = match.totals.red === match.totals.blue;
    ctx.fillStyle = "#ffd75e";
    ctx.font = "900 54px Georgia, serif";
    ctx.fillText(tied ? "A DRAWN MATCH" : won ? "YOU WIN THE MATCH" : "BLUE WINS",
      CANVAS_W / 2, 320);
    ctx.fillStyle = "#eaf2ff";
    ctx.font = "700 26px system-ui, sans-serif";
    ctx.fillText(`Final score  ${match.totals.red} — ${match.totals.blue}`,
      CANVAS_W / 2, 366);
    ctx.font = "600 17px system-ui, sans-serif";
    ctx.fillStyle = "#9fc2ee";
    ctx.fillText("Press R or click for a new match", CANVAS_W / 2, 408);
  } else {
    ctx.fillStyle = "#ffd75e";
    ctx.font = "900 42px Georgia, serif";
    ctx.fillText(ui.endBanner, CANVAS_W / 2, 348);
    ctx.fillStyle = "#eaf2ff";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText(ui.endBannerSub || "", CANVAS_W / 2, 386);
  }
}

// ui: {aimPath, aimSpeed, banner, endBanner, endBannerSub, rot,
//      trail, delivered, sweeping, time}
export function drawScene(ctx, match, view, ui) {
  drawArena(ctx, view, ui.time);
  drawIce(ctx, view);
  drawHouse(ctx, view);
  if (ui.aimPath) drawAimPreview(ctx, view, ui.aimPath, "red");
  drawBrushTrail(ctx, view, ui.trail, ui.delivered, ui.sweeping, ui.time);
  const sorted = [...match.stones].sort((a, b) => a.y - b.y);
  for (const s of sorted) if (s.live || s.fade > 0) drawStone(ctx, view, s);
  drawScoreboard(ctx, match);
  drawTitleAndStatus(ctx, match, ui);
  drawPowerMeter(ctx, ui);
  drawTurnBanner(ctx, ui);
  drawHelp(ctx, ui);
  drawEndOverlay(ctx, match, ui);
}
