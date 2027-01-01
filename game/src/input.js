// Mouse and keyboard. Dragging sets the delivery line and weight
// (drag length is power, drag direction is the line); releasing
// delivers. While a stone slides, holding the mouse or S sweeps.
// A/D choose the turn, arrows fine-tune, Space delivers, Z zooms
// to the house, C restores the auto camera, M mutes, R restarts.

import { CANVAS_H, CANVAS_W, MAX_SPEED, MIN_SPEED } from "./config.js";

export function createInput(canvas, hooks) {
  const input = {
    dragging: false,
    dragStart: null,
    dragNow: null,
    sweeping: false,
    keys: new Set(),
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * CANVAS_W / rect.width,
      y: (event.clientY - rect.top) * CANVAS_H / rect.height,
    };
  }

  canvas.addEventListener("pointerdown", (event) => {
    hooks.onFirstGesture();
    const p = toCanvas(event);
    if (hooks.canAim()) {
      input.dragging = true;
      input.dragStart = p;
      input.dragNow = p;
    } else {
      input.sweeping = true;
    }
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (input.dragging) input.dragNow = toCanvas(event);
  });

  canvas.addEventListener("pointerup", () => {
    if (input.dragging) {
      const shot = dragShot(input);
      input.dragging = false;
      input.dragStart = null;
      input.dragNow = null;
      if (shot && shot.power > 0.04) hooks.onDeliver(shot);
    }
    input.sweeping = false;
  });

  // A cancelled touch must never leave a phantom drag or broom on.
  canvas.addEventListener("pointercancel", () => {
    input.dragging = false;
    input.dragStart = null;
    input.dragNow = null;
    input.sweeping = false;
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  window.addEventListener("keydown", (event) => {
    hooks.onFirstGesture();
    const key = event.key.toLowerCase();
    input.keys.add(key);
    if (key === "a") hooks.onTurn(1);
    if (key === "d") hooks.onTurn(-1);
    if (key === "z") hooks.onZoom();
    if (key === "c") hooks.onAutoCamera();
    if (key === "escape") {
      input.dragging = false;
      input.dragStart = null;
      input.dragNow = null;
      input.sweeping = false;
    }
    if (key === "m") hooks.onMute();
    if (key === "r") hooks.onRestart();
    if (key === " " || key === "enter") {
      event.preventDefault();
      hooks.onDeliverKey();
    }
    if (key.startsWith("arrow")) {
      event.preventDefault();
      hooks.onNudge(key);
    }
  });
  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.key.toLowerCase());
  });

  input.isSweeping = () => input.sweeping || input.keys.has("s");
  return input;
}

// Turn a drag into {angle, speed, power}: pull back like a sling —
// the stone goes opposite the drag, harder the longer the pull.
export function dragShot(input) {
  if (!input.dragStart || !input.dragNow) return null;
  const dx = input.dragStart.x - input.dragNow.x;
  const dy = input.dragStart.y - input.dragNow.y;
  const len = Math.hypot(dx, dy);
  const power = Math.min(1, len / 340);
  // Screen y grows downward; world y grows the same way on our sheet,
  // and stones must travel toward +x, so clamp the line to the sheet.
  let angle = Math.atan2(dy, dx);
  const maxAngle = 0.16;
  angle = Math.max(-maxAngle, Math.min(maxAngle, angle));
  return {
    angle,
    power,
    speed: MIN_SPEED + power * (MAX_SPEED - MIN_SPEED),
  };
}
