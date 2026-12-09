// Staged screenshot scenes behind ?shot=title|play|action|over.
// Each one plays the real rules forward from a fresh game with a simple
// autopilot (flip when the ball drops toward a flipper), so the frame is
// what a short game really looks like and the same seed always gives the
// same frame.

import { STEP } from './config.js';
import { ACTION_LEFT, ACTION_RIGHT, ACTION_LAUNCH } from './input.js';
import { PHASE_GAMEOVER, PHASE_PLAYING, PHASE_SERVING } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 2;
const PLAY_SECONDS = 24;
const ACTION_SECONDS = 40;
const OVER_LIMIT_SECONDS = 600;

/**
 * Which flippers to hold: flip the side the ball is falling toward, once
 * it is low enough that a flip can reach it. `skill` 1 is a decent player,
 * 0 is a careless one that flips late and often misses.
 */
export function autopilotActions(world, skill) {
  const st = world.state;
  const ball = st.ball;
  let actions = 0;
  if (st.phase === PHASE_SERVING) {
    // Charge the plunger, then let go at full power.
    if (st.plungerPower < 0.98) actions |= ACTION_LAUNCH;
    return actions;
  }
  if (st.phase !== PHASE_PLAYING) return actions;
  // Only flip when the ball is coming down toward the flippers.
  if (ball.vy > 40 && ball.y > 560) {
    // Predict the x where it reaches flipper height.
    const t = (718 - ball.y) / Math.max(1, ball.vy);
    const px = ball.x + ball.vx * t;
    const late = skill < 1 ? 60 : 0;
    if (px < 240 + late) actions |= ACTION_LEFT;
    if (px > 240 - late) actions |= ACTION_RIGHT;
  }
  return actions;
}

/** Launch only, never flip — a player who lets every ball drain. */
export function noFlipActions(world) {
  const st = world.state;
  let actions = 0;
  if (st.phase === PHASE_SERVING) {
    if (st.plungerPower < 0.98) actions |= ACTION_LAUNCH;
  }
  return actions;
}

function runFor(world, seconds, skill, stopAt) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(autopilotActions(world, skill), STEP);
    if (stopAt && stopAt(world)) break;
    if (world.state.phase === PHASE_GAMEOVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: title (attract), play (mid-game), action (a big score moment),
 * over (game over).
 */
export function stageShot(name, world) {
  world.reset(false);
  if (name !== 'play' && name !== 'action' && name !== 'over') {
    // Title: an idle table, ball in the plunger, no score yet — the title
    // overlay is the shot. Do not step the world, or the attract run
    // scores and the message overlaps the title.
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startGame();
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, 1);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'action') {
    // Play until the score is high (a ramp, orbit or a bumper run), then
    // keep going a little so the frame shows the ball mid-play.
    runFor(world, ACTION_SECONDS, 1, (w) => w.state.score > 1500);
    runFor(world, 1.2, 1);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // over: a player who never flips, so the game ends quickly.
  for (let i = 0; i < Math.floor(OVER_LIMIT_SECONDS / STEP); i += 1) {
    world.step(noFlipActions(world), STEP);
    if (world.state.phase === PHASE_GAMEOVER) break;
  }
  return { screen: world.state.phase === PHASE_GAMEOVER ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
