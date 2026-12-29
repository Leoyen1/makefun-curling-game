// First Stone — sheet geometry, teams and tuning constants.
// World units are metres. The hack sits at x=0 and stones travel toward
// the house whose tee is at TEE_X; the sheet is centred on y=0.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const HACK_X = 0;
export const HOG_X = 9.5;          // far hog line: a stone must cross it
export const TEE_X = 17.5;         // centre of the house
export const BACK_X = 19.6;        // back line: past it a stone is out
export const SHEET_MIN_X = -1.7;
export const SHEET_MAX_X = 21.3;
export const SHEET_HALF_W = 2.375; // 4.75 m wide sheet

export const HOUSE_R = 1.83;       // outer ring (the 12-foot)
export const RING_RADII = [1.83, 1.22, 0.61, 0.15];
export const STONE_R = 0.145;

export const ENDS_IN_MATCH = 10;
export const STONES_PER_TEAM = 8;

// Ice and stone tuning. Friction is a plain deceleration; curl is a
// lateral acceleration that grows as the stone slows, the way a real
// stone bites late in its run.
export const ICE_FRICTION = 0.5;
export const CURL_ACCEL = 0.045;
export const SWEEP_FRICTION_FACTOR = 0.85;
export const SWEEP_CURL_FACTOR = 0.32;
export const RESTITUTION = 0.96;
export const STOP_SPEED = 0.02;

export const MIN_SPEED = 2.4;
export const MAX_SPEED = 7.6;
// Speed that carries an untouched stone from the hack to the tee.
export const DRAW_SPEED = Math.sqrt(2 * ICE_FRICTION * (TEE_X - HACK_X));

export const TEAMS = {
  red: {
    id: "red",
    name: "You",
    short: "RED",
    stone: "#c62f3b",
    stoneDark: "#8e1f29",
    handle: "#f3e9e2",
    glow: "rgba(255,92,104,0.55)",
  },
  blue: {
    id: "blue",
    name: "Blue",
    short: "BLU",
    stone: "#2456c8",
    stoneDark: "#173a8a",
    handle: "#e8eefc",
    glow: "rgba(92,140,255,0.55)",
  },
};

export function otherTeam(team) {
  return team === "red" ? "blue" : "red";
}

// Weight names curlers call, by release speed.
export function weightName(speed) {
  if (speed < DRAW_SPEED - 0.55) return "Guard weight";
  if (speed < DRAW_SPEED + 0.35) return "Draw weight";
  if (speed < DRAW_SPEED + 1.15) return "Hack weight";
  if (speed < DRAW_SPEED + 2.1) return "Takeout weight";
  return "Peel weight";
}
