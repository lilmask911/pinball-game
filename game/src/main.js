// Neon Rush Pinball — the loop: read input, step the world, draw it, make
// the sounds. Staging hooks for screenshots live here too:
// ?shot=title|play|action|over&seed=N drives an autopilot so the four
// screenshots show real gameplay.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createInput, ACTION_START, ACTION_MUTE } from './input.js';
import { createAudio } from './audio.js';
import {
  createWorld,
  PHASE_TITLE,
  PHASE_SERVING,
  PHASE_PLAYING,
  PHASE_GAMEOVER,
  EVENT_BUMPER,
  EVENT_SLING,
  EVENT_LANE,
  EVENT_LANE_SET,
  EVENT_RAMP,
  EVENT_ORBIT,
  EVENT_TARGET,
  EVENT_TARGET_SET,
  EVENT_FLIPPER,
  EVENT_LAUNCH,
  EVENT_DRAIN,
  EVENT_BALL_SAVE,
  EVENT_GAME_OVER,
  EVENT_SKILLSHOT,
  EVENT_MULTIPLIER,
  EVENT_BONUS,
} from './world.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const announceEl = document.getElementById('announce');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const random = createRandom(seed);
const world = createWorld(random);
const input = createInput(canvas);
const audio = createAudio();

const RESULT_KEY = 'neon-rush-pinball-best';
let best = 0;
try {
  best = Number(JSON.parse(localStorage.getItem(RESULT_KEY) || '0')) || 0;
} catch {
  best = 0;
}
world.state.best = best;

let screen = SCREEN_TITLE;
let shotStaged = false;
let startHeld = false;
let muteHeld = false;

function announce(text) {
  if (announceEl) announceEl.textContent = text;
}

function handleEvents(events) {
  if (!events) return;
  const st = world.state;
  if (events & EVENT_BUMPER) audio.bumper();
  if (events & EVENT_SLING) audio.sling();
  if (events & EVENT_LANE) audio.lane();
  if (events & EVENT_RAMP) audio.ramp();
  if (events & EVENT_ORBIT) audio.ramp();
  if (events & EVENT_TARGET) audio.target();
  if (events & EVENT_FLIPPER) audio.flipper();
  if (events & EVENT_LAUNCH) audio.launch();
  if (events & EVENT_DRAIN) audio.drain();
  if (events & EVENT_BALL_SAVE) audio.bonus();
  if (events & EVENT_GAME_OVER) {
    audio.gameOver();
    screen = SCREEN_OVER;
    if (st.score > best) {
      best = st.score;
      try {
        localStorage.setItem(RESULT_KEY, JSON.stringify(best));
      } catch {
        // Private mode: the best score just does not persist.
      }
    }
    announce(`Game over. Score ${st.score}. Best ${Math.max(best, st.score)}.`);
  }
  if (events & EVENT_SKILLSHOT) announce(`Skillshot! +500. Score ${st.score}.`);
  if (events & EVENT_LANE_SET) announce(`Lanes complete! Score ${st.score}.`);
  if (events & EVENT_TARGET_SET) announce(`Targets down! Score ${st.score}.`);
  if (events & EVENT_MULTIPLIER) announce(`Multiplier x${st.multiplier}. Score ${st.score}.`);
  if (events & EVENT_BONUS) audio.bonus();
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.floor(canvas.clientWidth * dpr);
  const h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function frame() {
  resize();
  const actions = input.actions();

  // Start / restart on Enter or a click on the title / game-over screen.
  const startNow = Boolean(actions & ACTION_START);
  if (startNow && !startHeld) {
    audio.unlock();
    if (world.state.phase === PHASE_TITLE || world.state.phase === PHASE_GAMEOVER) {
      world.startGame();
      screen = SCREEN_PLAY;
      announce('Ball 1. Hold Space to charge the plunger.');
    }
  }
  startHeld = startNow;

  const muteNow = Boolean(actions & ACTION_MUTE);
  if (muteNow && !muteHeld) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  muteHeld = muteNow;

  // Clicking the table on the title or game-over screen starts the game.
  if (!shot) {
    const mouse = input.mouse();
    if (mouse.down && (world.state.phase === PHASE_TITLE || world.state.phase === PHASE_GAMEOVER)) {
      audio.unlock();
      world.startGame();
      screen = SCREEN_PLAY;
    }
  }

  const events = world.step(actions, STEP);
  handleEvents(events);
  if (world.state.phase === PHASE_PLAYING || world.state.phase === PHASE_SERVING) screen = SCREEN_PLAY;
  render(canvas, ctx, world, screen);
  requestAnimationFrame(frame);
}

// A staged screenshot: run the autopilot once, then draw that frame and
// stop the loop so the shot is stable.
if (shot) {
  const staged = stageShot(shot, world);
  screen = staged.screen;
  world.state.best = Math.max(best, staged.best);
  resize();
  render(canvas, ctx, world, screen);
  // Expose the state for the screenshot driver to read back.
  window.__pinballGame = { world, screen, shot };
} else {
  requestAnimationFrame(frame);
  window.__pinballGame = { world, screen: null, shot: null };
}
