// Node-only simulation of Neon Rush Pinball: run the real world rules
// forward with the autopilot and log every scoring event, so the table can
// be tuned without opening a browser.
import { createRandom } from '/home/hatch/workspace/makefun/pinball/game/src/random.js';
import { STEP } from '/home/hatch/workspace/makefun/pinball/game/src/config.js';
import {
  createWorld,
  PHASE_GAMEOVER,
  PHASE_PLAYING,
  EVENT_BUMPER,
  EVENT_SLING,
  EVENT_LANE,
  EVENT_LANE_SET,
  EVENT_RAMP,
  EVENT_ORBIT,
  EVENT_TARGET,
  EVENT_TARGET_SET,
  EVENT_DRAIN,
  EVENT_BALL_SAVE,
  EVENT_GAME_OVER,
  EVENT_SKILLSHOT,
  EVENT_MULTIPLIER,
} from '/home/hatch/workspace/makefun/pinball/game/src/world.js';
import { autopilotActions } from '/home/hatch/workspace/makefun/pinball/game/src/shots.js';

const seed = Number(process.argv[2] || '7');
const seconds = Number(process.argv[3] || '120');
const skill = Number(process.argv[4] || '1');

const random = createRandom(seed);
const world = createWorld(random);
world.startGame();

const counts = {
  bumper: 0, sling: 0, lane: 0, laneSet: 0, ramp: 0, orbit: 0,
  target: 0, targetSet: 0, drain: 0, ballSave: 0, skillshot: 0, multiplier: 0,
};
const eventsLog = [];
let maxScore = 0;
let minBallY = 800;
let maxBallY = 0;
let launches = 0;

const steps = Math.floor(seconds / STEP);
for (let i = 0; i < steps; i += 1) {
  const before = world.state.phase;
  const events = world.step(autopilotActions(world, skill), STEP);
  const st = world.state;
  if (st.ball.y < minBallY) minBallY = st.ball.y;
  if (st.ball.y > maxBallY) maxBallY = st.ball.y;
  if (st.score > maxScore) maxScore = st.score;
  if (events & EVENT_BUMPER) counts.bumper += 1;
  if (events & EVENT_SLING) counts.sling += 1;
  if (events & EVENT_LANE) counts.lane += 1;
  if (events & EVENT_LANE_SET) counts.laneSet += 1;
  if (events & EVENT_RAMP) { counts.ramp += 1; eventsLog.push(`${(st.time).toFixed(1)}s RAMP score=${st.score}`); }
  if (events & EVENT_ORBIT) { counts.orbit += 1; eventsLog.push(`${(st.time).toFixed(1)}s ORBIT score=${st.score}`); }
  if (events & EVENT_TARGET) counts.target += 1;
  if (events & EVENT_TARGET_SET) counts.targetSet += 1;
  if (events & EVENT_DRAIN) { counts.drain += 1; eventsLog.push(`${(st.time).toFixed(1)}s DRAIN ballsLeft=${st.ballsLeft} score=${st.score}`); }
  if (events & EVENT_BALL_SAVE) counts.ballSave += 1;
  if (events & EVENT_SKILLSHOT) { counts.skillshot += 1; eventsLog.push(`${(st.time).toFixed(1)}s SKILLSHOT score=${st.score}`); }
  if (events & EVENT_MULTIPLIER) counts.multiplier += 1;
  if (before === 'serving' && st.phase === PHASE_PLAYING) launches += 1;
  if (st.phase === PHASE_GAMEOVER) {
    eventsLog.push(`${(st.time).toFixed(1)}s GAME OVER score=${st.score}`);
    break;
  }
}

console.log(JSON.stringify({
  seed, seconds, skill,
  finalScore: world.state.score,
  maxScore,
  phase: world.state.phase,
  ballsLeft: world.state.ballsLeft,
  launches,
  minBallY: Math.round(minBallY),
  maxBallY: Math.round(maxBallY),
  counts,
}, null, 1));
console.log('--- events ---');
for (const line of eventsLog.slice(0, 40)) console.log(line);
