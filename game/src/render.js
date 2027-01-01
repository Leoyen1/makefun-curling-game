// All drawing: the night rink and crowd, the sheet from above,
// house rings, granite stones with coloured handles, counting
// halos, the glowing brush trail, aim preview, shot-call and
// coach cards, a live house inset, power meter and scoreboard.
// Canvas 2D only; every mark is drawn from match state.

import {
  BACK_X, CANVAS_H, CANVAS_W, DRAW_SPEED, ENDS_IN_MATCH, HACK_X, HOG_X,
  HOUSE_R, MAX_SPEED, MIN_SPEED, RING_RADII, SHEET_HALF_W, SHEET_MAX_X,
  SHEET_MIN_X, STONE_R, TEAMS, TEE_X, weightName,
} from "./config.js";
import { counting, houseStones, stonesLeft } from "./state.js";
import { drawEffects } from "./effects.js";

export const BASE_SCALE = 54; // pixels per metre, whole sheet in frame
const SHEET_CY = 382;         // screen y of the sheet centre line

export function makeView() {
  return {
    scale: BASE_SCALE, cx: 9.8, cy: 0, zoomed: false,
    autoCamera: true, shake: 0,
  };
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
    ctx.fillStyle = "rgba(220,238,255,0.10)";
    ctx.beginPath();
    ctx.moveTo(lx - 18, 0);
    ctx.lineTo(lx + 18, 0);
    ctx.lineTo(lx + 190, SHEET_CY + 90);
    ctx.lineTo(lx - 190, SHEET_CY + 90);
    ctx.closePath();
    ctx.fill();
  }
  // A quiet crowd in the dark: deterministic heads, a few scarves
  // in team colours, and club banners that give the rink a place.
  let crowdSeed = 987654;
  const crowdRand = () => {
    crowdSeed = (crowdSeed * 1103515245 + 12345) & 0x7fffffff;
    return crowdSeed / 0x7fffffff;
  };
  for (const bandY of [176, 548]) {
    for (let row = 0; row < 3; row++) {
      for (let x = 42 + row * 9; x < CANVAS_W - 30; x += 24) {
        const y = bandY + row * 17 + crowdRand() * 4;
        const pick = crowdRand();
        ctx.fillStyle = pick < 0.08 ? "rgba(198,47,59,0.55)"
          : pick < 0.16 ? "rgba(36,86,200,0.55)"
            : "rgba(150,180,225,0.28)";
        ctx.beginPath();
        ctx.arc(x + crowdRand() * 6, y, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 5, y + 5, 11, 6);
      }
    }
  }
  for (const [bx, label, color] of [
    [96, "RED", "#c62f3b"], [1138, "BLUE", "#2456c8"],
  ]) {
    ctx.fillStyle = "rgba(8,16,36,0.72)";
    roundRect(ctx, bx, 176, 72, 42, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(bx, 176, 72, 7);
    ctx.fillStyle = "#eaf2ff";
    ctx.font = "900 17px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(label, bx + 36, 205);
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
  // Long skate sheen and old slide scratches, clipped to the ice.
  ctx.save();
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 8);
  ctx.clip();
  for (const offset of [-420, 80, 560]) {
    const sheen = ctx.createLinearGradient(
      x0 + offset, y0, x0 + offset + 360, y1);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0.20)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  ctx.strokeStyle = "rgba(105,145,190,0.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const sx = x0 + rand() * (x1 - x0);
    const sy = y0 + rand() * (y1 - y0);
    const len = 24 + rand() * 90;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + len * 0.5, sy + (rand() - 0.5) * 9,
      sx + len, sy + (rand() - 0.5) * 14);
    ctx.stroke();
  }
  ctx.restore();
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
  // Painted rings still sit under ice: one soft diagonal gloss.
  const gloss = ctx.createLinearGradient(
    cx - HOUSE_R * view.scale, cy - HOUSE_R * view.scale,
    cx + HOUSE_R * view.scale, cy + HOUSE_R * view.scale);
  gloss.addColorStop(0, "rgba(255,255,255,0.22)");
  gloss.addColorStop(0.45, "rgba(255,255,255,0.02)");
  gloss.addColorStop(1, "rgba(70,110,170,0.10)");
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.arc(cx, cy, HOUSE_R * view.scale, 0, Math.PI * 2);
  ctx.fill();
}

// ---- stones, brush, aim --------------------------------------------

export function drawStone(ctx, view, s, countingRank = 0, t = 0) {
  const [x, y] = worldToScreen(view, s.x, s.y);
  const r = STONE_R * view.scale;
  const team = TEAMS[s.team];
  ctx.save();
  ctx.globalAlpha = s.fade;
  // Counting stones wear a breathing gold halo and their rank, so
  // the score can be read from the house without a table lookup.
  if (countingRank > 0) {
    const pulse = 1 + Math.sin(t * 4 + countingRank) * 0.05;
    ctx.strokeStyle = "rgba(255,215,94,0.95)";
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.34 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath();
    ctx.arc(x + r * 1.05, y - r * 1.05, Math.max(7, r * 0.52),
      0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#17233c";
    ctx.font = `900 ${Math.max(9, r * 0.72)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(countingRank), x + r * 1.05, y - r * 0.78);
  }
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
  // Polished running band: a bright upper bevel and a dark lower
  // edge keep the granite round when the whole sheet is in frame.
  ctx.strokeStyle = "rgba(240,248,255,0.72)";
  ctx.lineWidth = Math.max(1, r * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.88, Math.PI * 1.08, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = "rgba(10,24,48,0.42)";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, Math.PI * 0.12, Math.PI * 0.72);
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
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  roundRect(ctx, -r * 0.42, -r * 0.13, r * 0.62, r * 0.1, r * 0.05);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// Glowing ribbon where the brooms have been, plus the broom heads
// working just ahead of the sliding stone.
export function drawBrushTrail(ctx, view, trail, stone, sweeping, t) {
  if (trail.length > 1) {
    // Chunked polylines, not capped segments: one continuous
    // meltwater ribbon whose glow and centre line fade with age.
    const chunk = 5;
    for (let start = 0; start < trail.length - 1; start += chunk) {
      const points = trail.slice(start, start + chunk + 1);
      const age = Math.min(1, (t - points[points.length - 1].t) / 2.6);
      if (age >= 1) continue;
      for (const [color, width] of [
        [`rgba(70,190,255,${0.26 * (1 - age)})`,
          STONE_R * 3.5 * view.scale * (1 - age * 0.45)],
        [`rgba(190,242,255,${0.58 * (1 - age)})`,
          STONE_R * 1.5 * view.scale * (1 - age * 0.5)],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        points.forEach((p, i) => {
          const [x, y] = worldToScreen(view, p.x, p.y);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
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
      // Angled brush pad with bristle ticks, not just a yellow bar.
      ctx.fillStyle = "#ffd75e";
      roundRect(ctx, -0.18 * view.scale, -0.065 * view.scale,
        0.36 * view.scale, 0.13 * view.scale, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = Math.max(1, view.scale * 0.018);
      for (let bristle = -3; bristle <= 3; bristle++) {
        ctx.beginPath();
        ctx.moveTo(bristle * 0.045 * view.scale, 0.055 * view.scale);
        ctx.lineTo(bristle * 0.055 * view.scale, 0.13 * view.scale);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(90,60,20,0.88)";
      ctx.lineWidth = Math.max(2, view.scale * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-0.62 * view.scale, side * 0.34 * view.scale);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawAimPreview(ctx, view, path, team, ui) {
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
    const pulse = 1 + Math.sin((ui.time || 0) * 5) * 0.08;
    ctx.strokeStyle = TEAMS[team].stone;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, STONE_R * view.scale * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,215,94,0.9)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x, y, STONE_R * view.scale * 1.55 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (ui.aimLabel) {
      ctx.font = "800 13px system-ui, sans-serif";
      const w = ctx.measureText(ui.aimLabel).width + 22;
      const lx = Math.max(18, Math.min(CANVAS_W - w - 18, x - w / 2));
      const ly = y < SHEET_CY ? y - 52 : y + 28;
      ctx.fillStyle = "rgba(8,16,36,0.9)";
      roundRect(ctx, lx, ly, w, 27, 13);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,215,94,0.65)";
      ctx.stroke();
      ctx.fillStyle = "#ffe9a8";
      ctx.textAlign = "center";
      ctx.fillText(ui.aimLabel, lx + w / 2, ly + 18);
    }
  }
  // While dragging, show the sling itself: pull back from the hack,
  // release toward the house. Power is read at the stone, not only
  // on the meter at the bottom of the screen.
  if (ui.dragPower != null) {
    const [hx, hy] = worldToScreen(view, HACK_X, 0);
    const pull = 34 + ui.dragPower * 92;
    const angle = ui.dragAngle || 0;
    const px = Math.max(44, hx - Math.cos(angle) * pull);
    const py = Math.max(44, Math.min(CANVAS_H - 44,
      hy - Math.sin(angle) * pull));
    ctx.strokeStyle = "rgba(255,215,94,0.92)";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(hx + Math.cos(angle) * 58, hy + Math.sin(angle) * 58);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "900 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(ui.dragPower * 100)}%`, px, py - 16);
  }
}

// ---- HUD -------------------------------------------------------------

function drawScoreboard(ctx, match) {
  const x = 330, y = 14, cellW = 34, rowH = 26;
  const w = 92 + cellW * ENDS_IN_MATCH + 52;
  ctx.fillStyle = "rgba(6,13,30,0.96)";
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
  // Dark glass behind the title block: in house zoom the ice runs
  // underneath it, and pale text on pale ice helps nobody.
  ctx.fillStyle = "rgba(6,13,30,0.88)";
  roundRect(ctx, 14, 12, 302, 142, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,240,0.32)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "rgba(6,13,30,0.88)";
  roundRect(ctx, CANVAS_W - 232, 12, 218, 82, 12);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px Georgia, serif";
  ctx.fillText("FIRST STONE", 26, 48);
  ctx.fillStyle = "#9fc2ee";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText("a curling match · 10 ends · hammer decides", 28, 70);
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
  ctx.fillStyle = "rgba(6,13,30,0.94)";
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

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = next;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  lines.forEach((entry, i) => ctx.fillText(entry, x, y + i * lineHeight));
  return lines.length;
}

// Bottom-left card: the skip's shot call, and for a new player the
// three moves that make a delivery. It replaces bare help text
// with the decision the player is actually facing.
function drawCoachCard(ctx, ui) {
  const x = 18, y = CANVAS_H - 176, w = 300, h = 158;
  ctx.fillStyle = "rgba(6,13,30,0.92)";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,215,94,0.42)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "900 12px system-ui, sans-serif";
  ctx.fillText(ui.showCoach ? "FIRST DELIVERY" : "SKIP'S CALL", x + 16, y + 24);
  ctx.fillStyle = "#ffffff";
  ctx.font = "850 19px system-ui, sans-serif";
  const titleLines = wrapText(ctx, ui.shotCall?.title || "Read the house",
    x + 16, y + 50, w - 32, 22, 2);
  ctx.fillStyle = "#c9dcf5";
  ctx.font = "600 13.5px system-ui, sans-serif";
  wrapText(ctx, ui.shotCall?.detail || "Closest stone scores.",
    x + 16, y + 50 + titleLines * 22 + 4, w - 32, 18, 2);
  if (ui.showCoach) {
    const steps = [
      "1  Drag back — line + weight",
      "2  Release — deliver the stone",
      "3  Hold mouse / S — sweep it home",
    ];
    ctx.font = "750 13px system-ui, sans-serif";
    steps.forEach((step, i) => {
      const active = (ui.coachStep || 1) === i + 1;
      ctx.fillStyle = active ? "#ffd75e" : "rgba(201,220,245,0.72)";
      ctx.fillText(step, x + 16, y + 112 + i * 17);
    });
  } else {
    ctx.fillStyle = "rgba(201,220,245,0.86)";
    ctx.font = "650 12.5px system-ui, sans-serif";
    ctx.fillText(`Turn: ${ui.rot > 0 ? "IN-TURN ↷" : "OUT-TURN ↶"} · A/D changes curl`,
      x + 16, y + h - 38);
    ctx.fillText("Drag + release · hold to sweep · Z/C camera",
      x + 16, y + h - 18);
  }
}

// Bottom-right live inset: the house at readable size while the
// whole sheet stays in frame. Counting stones keep their gold rank.
function drawHouseInset(ctx, match, ui) {
  const x = CANVAS_W - 306, y = CANVAS_H - 176, w = 288, h = 158;
  ctx.fillStyle = "rgba(6,13,30,0.92)";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,180,240,0.42)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const c = counting(match);
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fc2ee";
  ctx.font = "900 12px system-ui, sans-serif";
  ctx.fillText("HOUSE CAM", x + 16, y + 24);
  ctx.textAlign = "right";
  ctx.fillStyle = c.team ? "#ffd75e" : "#c9dcf5";
  ctx.font = "850 13px system-ui, sans-serif";
  ctx.fillText(c.team
    ? `${c.team === "red" ? "YOU" : "BLUE"} COUNT ${c.count}`
    : "HOUSE EMPTY", x + w - 16, y + 24);
  const cx = x + w / 2;
  const cy = y + 94;
  const scale = 31;
  const fills = ["#2e5fa3", "#f4f8fc", "#c62f3b", "#f4f8fc"];
  ctx.save();
  roundRect(ctx, x + 10, y + 34, w - 20, h - 44, 9);
  ctx.clip();
  ctx.fillStyle = "#dcecf8";
  ctx.fillRect(x + 10, y + 34, w - 20, h - 44);
  for (let i = 0; i < RING_RADII.length; i++) {
    ctx.fillStyle = fills[i];
    ctx.beginPath();
    ctx.arc(cx, cy, RING_RADII[i] * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  const ranked = houseStones(match);
  const rankByStone = new Map();
  if (c.team) {
    ranked.slice(0, c.count).forEach((s, i) => rankByStone.set(s, i + 1));
  }
  const miniView = { scale, cx: TEE_X, cy: 0 };
  const project = (wx, wy) => [
    cx + (wx - TEE_X) * scale,
    cy + wy * scale,
  ];
  if (ui.effects) drawEffects(ctx, ui.effects, project, scale);
  for (const s of [...match.stones].sort((a, b) => a.y - b.y)) {
    if (!s.live && s.fade <= 0) continue;
    if (Math.abs(s.x - TEE_X) > 4.4 || Math.abs(s.y) > 2.2) continue;
    // Reuse the granite painter by translating its sheet centre.
    ctx.save();
    ctx.translate(cx - CANVAS_W / 2, cy - SHEET_CY);
    drawStone(ctx, miniView, s, rankByStone.get(s) || 0, ui.time || 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawResultToast(ctx, ui) {
  if (!ui.result) return;
  const title = ui.result.title;
  const detail = ui.result.detail || "";
  ctx.font = "900 20px system-ui, sans-serif";
  const w = Math.max(ctx.measureText(title).width,
    ctx.measureText(detail).width) + 48;
  const x = CANVAS_W / 2 - w / 2;
  const y = 174;
  ctx.fillStyle = "rgba(6,13,30,0.94)";
  roundRect(ctx, x, y, w, detail ? 62 : 42, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,215,94,0.72)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.fillText(title, CANVAS_W / 2, y + 27);
  if (detail) {
    ctx.fillStyle = "#dbe9fb";
    ctx.font = "650 14px system-ui, sans-serif";
    ctx.fillText(detail, CANVAS_W / 2, y + 49);
  }
}

function drawHelp(ctx, ui) {
  ctx.textAlign = "center";
  ctx.font = "650 12.5px system-ui, sans-serif";
  ctx.fillStyle = "rgba(190,214,245,0.88)";
  ctx.fillText(
    "A/D curl · arrows fine-tune · Space deliver · Z zoom · C auto camera · M sound · R new match",
    CANVAS_W / 2, CANVAS_H - 8);
  void ui;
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

// ui: {aimPath, aimSpeed, aimLabel, dragPower, dragAngle, banner,
//      endBanner, endBannerSub, rot, trail, delivered, sweeping,
//      time, effects, shotCall, showCoach, coachStep, result}
export function drawScene(ctx, match, view, ui) {
  ctx.save();
  if (view.shake > 0) {
    const amp = Math.min(5, view.shake * 7);
    ctx.translate(Math.sin((ui.time || 0) * 91) * amp,
      Math.cos((ui.time || 0) * 113) * amp * 0.55);
  }
  drawArena(ctx, view, ui.time);
  drawIce(ctx, view);
  drawHouse(ctx, view);
  if (ui.aimPath) drawAimPreview(ctx, view, ui.aimPath, "red", ui);
  drawBrushTrail(ctx, view, ui.trail, ui.delivered, ui.sweeping, ui.time);
  if (ui.effects) {
    drawEffects(ctx, ui.effects,
      (x, y) => worldToScreen(view, x, y), view.scale);
  }
  const count = counting(match);
  const rankByStone = new Map();
  if (count.team) {
    houseStones(match).slice(0, count.count)
      .forEach((s, i) => rankByStone.set(s, i + 1));
  }
  const sorted = [...match.stones].sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    if (s.live || s.fade > 0) {
      drawStone(ctx, view, s, rankByStone.get(s) || 0, ui.time || 0);
    }
  }
  ctx.restore();
  drawScoreboard(ctx, match);
  drawTitleAndStatus(ctx, match, ui);
  drawPowerMeter(ctx, ui);
  drawCoachCard(ctx, ui);
  drawHouseInset(ctx, match, ui);
  drawTurnBanner(ctx, ui);
  drawResultToast(ctx, ui);
  drawHelp(ctx, ui);
  drawEndOverlay(ctx, match, ui);
}
