// Ice-level feedback: granite impact rings, flying frost and the
// spray kicked up by working brooms. Effects live in world metres
// and are drawn through the renderer's projector, so the house
// zoom magnifies them with the stones instead of pasting on HUD art.

export function createEffects() {
  return { rings: [], particles: [] };
}

export function spawnImpact(effects, x, y, strength, team, rng = Math.random) {
  const power = Math.max(0.15, Math.min(1, strength));
  effects.rings.push({
    x, y, team, age: 0, life: 0.55 + power * 0.35,
    radius: 0.16 + power * 0.1,
  });
  const count = Math.round(10 + power * 22);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const speed = 0.35 + rng() * (0.9 + power * 1.5);
    effects.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 0.35 + rng() * 0.55,
      size: 0.012 + rng() * 0.026,
      team,
    });
  }
}

export function spawnSweepSpray(effects, stone, rng = Math.random) {
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  for (let i = 0; i < 5; i++) {
    const side = (rng() - 0.5) * 0.34;
    effects.particles.push({
      x: stone.x + ux * 0.38 - uy * side,
      y: stone.y + uy * 0.38 + ux * side,
      vx: ux * (0.25 + rng() * 0.55) - uy * (rng() - 0.5) * 0.7,
      vy: uy * (0.25 + rng() * 0.55) + ux * (rng() - 0.5) * 0.7,
      age: 0,
      life: 0.28 + rng() * 0.4,
      size: 0.01 + rng() * 0.02,
      team: stone.team,
    });
  }
}

export function updateEffects(effects, dt) {
  for (const ring of effects.rings) ring.age += dt;
  effects.rings = effects.rings.filter((ring) => ring.age < ring.life);
  for (const p of effects.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - dt * 3.4);
    p.vy *= Math.max(0, 1 - dt * 3.4);
  }
  effects.particles = effects.particles.filter((p) => p.age < p.life);
}

export function drawEffects(ctx, effects, project, scale) {
  for (const ring of effects.rings) {
    const t = ring.age / ring.life;
    const [x, y] = project(ring.x, ring.y);
    ctx.strokeStyle = ring.team === "red"
      ? `rgba(255,92,104,${0.75 * (1 - t)})`
      : `rgba(92,140,255,${0.75 * (1 - t)})`;
    ctx.lineWidth = Math.max(1.5, 4 * (1 - t));
    ctx.beginPath();
    ctx.arc(x, y, (ring.radius + t * 0.72) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - t)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, (ring.radius + t * 0.48) * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of effects.particles) {
    const t = p.age / p.life;
    const [x, y] = project(p.x, p.y);
    const r = Math.max(1.4, p.size * scale * 1.7 * (1 - t * 0.35));
    ctx.fillStyle = `rgba(105,175,230,${0.55 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(245,252,255,${0.95 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
