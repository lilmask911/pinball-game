// Ball physics: a circle under gravity, colliding with line segments
// (walls, flippers, slingshots, targets) and circles (pop bumpers).
//
// All collision works on a plain ball object {x, y, vx, vy, r}. A collision
// returns the kind of surface hit so the world can score it and play a sound.

/** Closest point on segment (x1,y1)-(x2,y2) to (px,py); returns {x, y, t}. */
export function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

/**
 * Push the ball out of a segment and reflect its velocity.
 * `surface` is the velocity of the surface at the contact point
 * (flippers move; walls do not). Returns true when a hit happened.
 */
export function collideSegment(ball, seg, restitution, surface) {
  const c = closestOnSegment(ball.x, ball.y, seg.x1, seg.y1, seg.x2, seg.y2);
  let nx = ball.x - c.x;
  let ny = ball.y - c.y;
  const d2 = nx * nx + ny * ny;
  const r = ball.r;
  if (d2 >= r * r) return false;
  let d = Math.sqrt(d2);
  if (d < 1e-6) {
    // Centre exactly on the segment: push along the segment normal.
    nx = -(seg.y2 - seg.y1);
    ny = seg.x2 - seg.x1;
    d = Math.hypot(nx, ny) || 1;
    nx /= d;
    ny /= d;
    d = 0;
  } else {
    nx /= d;
    ny /= d;
  }
  // Push out of the surface.
  ball.x = c.x + nx * r;
  ball.y = c.y + ny * r;
  // Velocity relative to the moving surface, reflected about the normal.
  const svx = surface ? surface.x : 0;
  const svy = surface ? surface.y : 0;
  const rvx = ball.vx - svx;
  const rvy = ball.vy - svy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const j = -(1 + restitution) * vn;
    ball.vx = rvx + j * nx + svx;
    ball.vy = rvy + j * ny + svy;
  }
  return true;
}

/**
 * Push the ball out of a circle and reflect it. `kick` adds an extra shove
 * along the normal (pop bumpers fire the ball away). Returns true on a hit.
 */
export function collideCircle(ball, circle, restitution, kick) {
  let nx = ball.x - circle.x;
  let ny = ball.y - circle.y;
  const minD = ball.r + circle.r;
  const d2 = nx * nx + ny * ny;
  if (d2 >= minD * minD || d2 < 1e-9) return false;
  const d = Math.sqrt(d2);
  nx /= d;
  ny /= d;
  ball.x = circle.x + nx * minD;
  ball.y = circle.y + ny * minD;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const j = -(1 + restitution) * vn + (kick || 0);
    ball.vx += j * nx;
    ball.vy += j * ny;
  } else if (kick) {
    ball.vx += kick * nx;
    ball.vy += kick * ny;
  }
  return true;
}

/** Is the ball's centre inside the sensor circle? */
export function insideSensor(ball, sensor) {
  const dx = ball.x - sensor.x;
  const dy = ball.y - sensor.y;
  return dx * dx + dy * dy < sensor.r * sensor.r;
}

/** Clamp a speed so a runaway ball cannot tunnel through thin walls. */
export function clampSpeed(ball, max) {
  const s2 = ball.vx * ball.vx + ball.vy * ball.vy;
  if (s2 > max * max) {
    const s = Math.sqrt(s2);
    ball.vx = (ball.vx / s) * max;
    ball.vy = (ball.vy / s) * max;
  }
}
