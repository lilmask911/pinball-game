// Neon Rush Pinball — the world: state, rules, scoring and the step function.
//
// A step is one fixed STEP (1/120 s). The ball is integrated in substeps so
// it cannot tunnel through a thin wall at full speed. Scoring hits return
// an event bitmask so main.js can play sounds and announce them.

import { TABLE, STEP, SCORE, PHYSICS, FLIPPERS, PLUNGER, DRAIN_Y, buildTable } from './config.js';
import { collideSegment, collideCircle, insideSensor, clampSpeed, closestOnSegment } from './physics.js';
import { ACTION_LEFT, ACTION_RIGHT, ACTION_LAUNCH } from './input.js';

export const PHASE_TITLE = 'title';
export const PHASE_SERVING = 'serving';
export const PHASE_PLAYING = 'playing';
export const PHASE_GAMEOVER = 'gameover';

export const EVENT_NONE = 0;
export const EVENT_BUMPER = 1;
export const EVENT_SLING = 2;
export const EVENT_LANE = 4;
export const EVENT_LANE_SET = 8;
export const EVENT_RAMP = 16;
export const EVENT_ORBIT = 32;
export const EVENT_TARGET = 64;
export const EVENT_TARGET_SET = 128;
export const EVENT_FLIPPER = 256;
export const EVENT_LAUNCH = 512;
export const EVENT_DRAIN = 1024;
export const EVENT_BALL_SAVE = 2048;
export const EVENT_GAME_OVER = 4096;
export const EVENT_SKILLSHOT = 8192;
export const EVENT_MULTIPLIER = 16384;
export const EVENT_BONUS = 32768;

// Cooldown so one contact scores once instead of once a frame.
const HIT_COOLDOWN = 0.12;

function makeFlipper(def) {
  return {
    pivot: { x: def.pivot.x, y: def.pivot.y },
    angle: def.rest,
    rest: def.rest,
    active: def.active,
    omega: 0,
    pressed: false,
    wasPressed: false,
  };
}

export function createWorld(random) {
  const table = buildTable();
  const state = {
    table,
    phase: PHASE_TITLE,
    time: 0,
    score: 0,
    best: 0,
    ballsLeft: PHYSICS.ballsPerGame,
    ballNumber: 1,
    multiplier: 1,
    combo: 0,
    comboTimer: 0,
    lanesLit: [false, false, false],
    targetsLit: [false, false, false],
    ballSaveTimer: 0,
    ballSaveUsed: false,
    justLaunched: false,
    plungerPower: 0,
    plungerHeld: false,
    ball: { x: PLUNGER.x, y: PLUNGER.y, vx: 0, vy: 0, r: PHYSICS.ballRadius },
    flippers: { left: makeFlipper(FLIPPERS.left), right: makeFlipper(FLIPPERS.right) },
    bumperFlash: [0, 0, 0],
    laneFlash: [0, 0, 0],
    rampFlash: 0,
    orbitFlash: 0,
    particles: [],
    message: '',
    messageTimer: 0,
    bonusTally: 0,
    cooldowns: new Map(),
    attract: 0,
  };

  function reset(newGame) {
    state.score = 0;
    state.ballsLeft = PHYSICS.ballsPerGame;
    state.ballNumber = 1;
    state.multiplier = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.lanesLit = [false, false, false];
    state.targetsLit = [false, false, false];
    state.particles = [];
    state.message = '';
    state.messageTimer = 0;
    state.bonusTally = 0;
    state.ballSaveUsed = false;
    serveBall();
    if (newGame) state.phase = PHASE_SERVING;
  }

  function serveBall() {
    state.ball.x = PLUNGER.x;
    state.ball.y = PLUNGER.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.plungerPower = 0;
    state.plungerHeld = false;
    state.justLaunched = false;
    state.ballSaveTimer = 0;
    state.phase = PHASE_SERVING;
  }

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 1.6;
  }

  function addScore(base, events) {
    const gained = base * state.multiplier;
    state.score += gained;
    state.combo += 1;
    state.comboTimer = PHYSICS.comboWindow;
    const want = 1 + Math.min(4, Math.floor(state.combo / 8));
    if (want > state.multiplier) {
      state.multiplier = want;
      showMessage(`MULTIPLIER x${want}`, 1.4);
      return EVENT_MULTIPLIER;
    }
    return EVENT_NONE;
  }

  function spawnParticles(x, y, color, n, speed) {
    for (let i = 0; i < n; i += 1) {
      const a = random.next() * Math.PI * 2;
      const s = (0.3 + random.next() * 0.7) * (speed || 260);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 60,
        life: 0.45 + random.next() * 0.35,
        max: 0.8,
        color,
        r: 2 + random.next() * 3,
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function flipperSegment(f, def) {
    const tip = {
      x: f.pivot.x + Math.cos(f.angle) * FLIPPERS.length,
      y: f.pivot.y + Math.sin(f.angle) * FLIPPERS.length,
    };
    return { x1: f.pivot.x, y1: f.pivot.y, x2: tip.x, y2: tip.y };
  }

  function stepFlipper(f, def, pressed, dt) {
    f.pressed = pressed;
    const target = pressed ? def.active : def.rest;
    const prev = f.angle;
    const diff = target - f.angle;
    const maxStep = PHYSICS.flipperSpeed * dt;
    if (Math.abs(diff) <= maxStep) f.angle = target;
    else f.angle += Math.sign(diff) * maxStep;
    f.omega = (f.angle - prev) / dt;
    return pressed && !f.wasPressed;
  }

  function onCooldown(key) {
    const until = state.cooldowns.get(key) || 0;
    if (state.time < until) return true;
    state.cooldowns.set(key, state.time + HIT_COOLDOWN);
    return false;
  }

  function stepBall(dt) {
    const ball = state.ball;
    const sub = 4;
    const h = dt / sub;
    let events = EVENT_NONE;
    for (let s = 0; s < sub; s += 1) {
      ball.vy += PHYSICS.gravity * h;
      clampSpeed(ball, 1700);
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;

      // Walls.
      for (let i = 0; i < state.table.walls.length; i += 1) {
        const w = state.table.walls[i];
        if (collideSegment(ball, w, PHYSICS.wallRestitution, null)) {
          if (w.kind === 'sling' && !onCooldown(`sling${w.id}`)) {
            // Slingshot face: score and kick the ball away from the face.
            const nx = -(w.y2 - w.y1);
            const ny = w.x2 - w.x1;
            const len = Math.hypot(nx, ny) || 1;
            const dirx = nx / len;
            const diry = ny / len;
            // Push the ball toward the playfield centre.
            const cx = ball.x < 240 ? 1 : -1;
            ball.vx += dirx * PHYSICS.slingKick * 0.4 + cx * 120;
            ball.vy += diry * PHYSICS.slingKick * 0.4 - 140;
            events |= EVENT_SLING | addScore(SCORE.sling, events);
            spawnParticles(ball.x, ball.y, '#ffb020', 8, 220);
          } else if (w.kind === 'target' && !onCooldown(`target${w.id}`)) {
            state.targetsLit[w.id] = true;
            events |= EVENT_TARGET | addScore(SCORE.target, events);
            spawnParticles(ball.x, ball.y, '#22e6ff', 10, 240);
            if (state.targetsLit.every(Boolean)) {
              state.score += SCORE.targetSet;
              state.targetsLit = [false, false, false];
              showMessage(`TARGETS +${SCORE.targetSet}`, 1.6);
              events |= EVENT_TARGET_SET | EVENT_BONUS;
            }
          }
        }
      }

      // Flippers.
      for (const side of ['left', 'right']) {
        const f = state.flippers[side];
        const def = FLIPPERS[side];
        const seg = flipperSegment(f, def);
        const c = closestOnSegment(ball.x, ball.y, seg.x1, seg.y1, seg.x2, seg.y2);
        const dist = Math.hypot(ball.x - c.x, ball.y - c.y);
        const surf = {
          x: f.omega * (c.t * FLIPPERS.length) * -Math.sin(f.angle),
          y: f.omega * (c.t * FLIPPERS.length) * Math.cos(f.angle),
        };
        if (dist < ball.r + FLIPPERS.radius) {
          // Treat the flipper as a fat segment: collide against the segment
          // with an enlarged radius by moving the ball to the surface.
          const rr = ball.r + FLIPPERS.radius;
          let nx = ball.x - c.x;
          let ny = ball.y - c.y;
          const d = Math.hypot(nx, ny) || 1;
          nx /= d;
          ny /= d;
          ball.x = c.x + nx * rr;
          ball.y = c.y + ny * rr;
          const rvx = ball.vx - surf.x;
          const rvy = ball.vy - surf.y;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const j = -(1 + PHYSICS.flipperRestitution) * vn;
            ball.vx = rvx + j * nx + surf.x;
            ball.vy = rvy + j * ny + surf.y;
            if (Math.abs(f.omega) > 4) events |= EVENT_FLIPPER;
          }
        }
      }

      // Pop bumpers.
      for (let i = 0; i < state.table.bumpers.length; i += 1) {
        const b = state.table.bumpers[i];
        if (collideCircle(ball, b, PHYSICS.bumperRestitution, PHYSICS.bumperKick)) {
          state.bumperFlash[i] = 1;
          events |= EVENT_BUMPER | addScore(SCORE.bumper, events);
          spawnParticles(b.x, b.y, '#ff2e88', 12, 300);
        }
      }

      // Rollover lanes.
      for (let i = 0; i < state.table.lanes.length; i += 1) {
        const lane = state.table.lanes[i];
        if (insideSensor(ball, lane) && !onCooldown(`lane${i}`)) {
          state.laneFlash[i] = 1;
          if (!state.lanesLit[i]) {
            state.lanesLit[i] = true;
            events |= EVENT_LANE | addScore(SCORE.lane, events);
            if (state.lanesLit.every(Boolean)) {
              state.score += SCORE.laneSet;
              state.lanesLit = [false, false, false];
              state.multiplier = Math.min(PHYSICS.maxMultiplier, state.multiplier + 1);
              showMessage(`LANES +${SCORE.laneSet}  MULTIPLIER x${state.multiplier}`, 1.8);
              events |= EVENT_LANE_SET | EVENT_BONUS;
            }
          } else {
            events |= EVENT_LANE | addScore(SCORE.lane, events);
          }
        }
      }

      // Ramp mouth.
      if (insideSensor(ball, state.table.rampSensor) && !onCooldown('ramp')) {
        state.rampFlash = 1;
        events |= EVENT_RAMP | addScore(SCORE.ramp, events);
        spawnParticles(state.table.rampSensor.x, state.table.rampSensor.y, '#7c5cff', 10, 260);
      }

      // Orbit (top of the lane under the arch).
      if (insideSensor(ball, state.table.orbitSensor) && !onCooldown('orbit')) {
        state.orbitFlash = 1;
        events |= EVENT_ORBIT | addScore(SCORE.orbit, events);
        if (state.justLaunched) {
          state.score += SCORE.skillshot;
          showMessage(`SKILLSHOT +${SCORE.skillshot}`, 1.8);
          events |= EVENT_SKILLSHOT;
        }
        state.justLaunched = false;
        spawnParticles(state.table.orbitSensor.x, state.table.orbitSensor.y, '#2affd5', 12, 280);
      }
    }
    return events;
  }

  function endBall() {
    // End-of-ball bonus: lit lanes and targets pay out.
    const litLanes = state.lanesLit.filter(Boolean).length;
    const litTargets = state.targetsLit.filter(Boolean).length;
    const bonus = litLanes * SCORE.ballBonusPerLane + litTargets * SCORE.ballBonusPerTarget;
    if (bonus > 0) {
      state.score += bonus;
      state.bonusTally = bonus;
    }
    state.targetsLit = [false, false, false];
    state.multiplier = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.ballsLeft -= 1;
    if (state.ballsLeft > 0) {
      state.ballNumber += 1;
      state.ballSaveUsed = false;
      serveBall();
      return EVENT_DRAIN;
    }
    state.phase = PHASE_GAMEOVER;
    if (state.score > state.best) state.best = state.score;
    return EVENT_DRAIN | EVENT_GAME_OVER;
  }

  /**
   * Advance the world one fixed step. `actions` is the input bitmask.
   * Returns an event bitmask for sounds and announcements.
   */
  function step(actions, dt) {
    const stepDt = dt || STEP;
    state.time += stepDt;
    let events = EVENT_NONE;

    // Decay flashes, messages and particles.
    for (let i = 0; i < 3; i += 1) {
      state.bumperFlash[i] = Math.max(0, state.bumperFlash[i] - stepDt * 3);
      state.laneFlash[i] = Math.max(0, state.laneFlash[i] - stepDt * 2);
    }
    state.rampFlash = Math.max(0, state.rampFlash - stepDt * 2);
    state.orbitFlash = Math.max(0, state.orbitFlash - stepDt * 2);
    if (state.messageTimer > 0) {
      state.messageTimer -= stepDt;
      if (state.messageTimer <= 0) state.message = '';
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= stepDt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (state.ballSaveTimer > 0) state.ballSaveTimer -= stepDt;
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= stepDt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.vy += 500 * stepDt;
    }

    // Flippers always respond, even on the title screen (attract mode).
    const leftPressed = Boolean(actions & ACTION_LEFT);
    const rightPressed = Boolean(actions & ACTION_RIGHT);
    const leftEdge = stepFlipper(state.flippers.left, FLIPPERS.left, leftPressed, stepDt);
    const rightEdge = stepFlipper(state.flippers.right, FLIPPERS.right, rightPressed, stepDt);
    if (leftEdge || rightEdge) events |= EVENT_FLIPPER;
    state.flippers.left.wasPressed = leftPressed;
    state.flippers.right.wasPressed = rightPressed;

    if (state.phase === PHASE_TITLE) {
      state.attract += stepDt;
      // The ball rests on the plunger in attract mode; flippers wiggle.
      return events;
    }

    if (state.phase === PHASE_SERVING) {
      const held = Boolean(actions & ACTION_LAUNCH);
      if (held) {
        state.plungerHeld = true;
        state.plungerPower = Math.min(1, state.plungerPower + stepDt * 1.4);
      } else if (state.plungerHeld) {
        // Release: launch.
        const power = PLUNGER.minPower + state.plungerPower * (PLUNGER.maxPower - PLUNGER.minPower);
        state.ball.vy = -power;
        state.ball.vx = 0;
        state.plungerHeld = false;
        state.plungerPower = 0;
        state.justLaunched = true;
        state.ballSaveTimer = PHYSICS.ballSaveSeconds;
        state.phase = PHASE_PLAYING;
        events |= EVENT_LAUNCH;
      }
      return events;
    }

    if (state.phase === PHASE_PLAYING) {
      events |= stepBall(stepDt);
      // The ball is gone below the table: drain (or a one-time ball-save).
      if (state.ball.y > DRAIN_Y) {
        if (state.ballSaveTimer > 0 && !state.ballSaveUsed) {
          state.ballSaveUsed = true;
          showMessage('BALL SAVED', 1.4);
          serveBall();
          events |= EVENT_BALL_SAVE;
        } else {
          events |= endBall();
        }
      }
      // A ball that somehow stops dead gets a nudge so play never stalls.
      const speed = Math.hypot(state.ball.vx, state.ball.vy);
      if (speed < 12 && state.ball.y < 700) {
        state.ball.vy -= 60;
        state.ball.vx += (random.next() - 0.5) * 40;
      }
      // A weak launch that falls back down the shooter lane is re-served
      // instead of sitting on the plunger mid-game.
      if (state.ball.x > 430 && state.ball.y > 700 && speed < 25) {
        serveBall();
      }
      return events;
    }

    return events;
  }

  function startGame() {
    reset(true);
  }

  return {
    state,
    step,
    startGame,
    reset,
    serveBall,
    showMessage,
    addScore,
  };
}
