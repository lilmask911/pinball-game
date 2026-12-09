// Screenshot driver for Neon Rush Pinball. Serves game/ on localhost,
// loads each ?shot= scene in headless Chromium at 1280x720, and saves
// real renders. Also play-tests the live game: start, flip, launch,
// and reports console errors.
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/makefun/shots-tool/shots.js');
const { chromium } = require('playwright-core');
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const GAME_DIR = '/home/hatch/workspace/makefun/pinball/game';
const SHOT_DIR = '/home/hatch/workspace/makefun/pinball/screenshots';
const PORT = 8124;
const URL = `http://127.0.0.1:${PORT}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', GAME_DIR, '--bind', '127.0.0.1'], {
    stdio: 'ignore',
  });
  try {
    await sleep(1200);
    const browser = await chromium.launch();
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    // --- staged screenshots ---
    const shots = [
      ['1-title.jpg', '?shot=title&seed=7'],
      ['2-play.jpg', '?shot=play&seed=7'],
      ['3-action.jpg', '?shot=action&seed=7'],
      ['4-over.jpg', '?shot=over&seed=7'],
    ];
    for (const [name, query] of shots) {
      await page.goto(URL + '/index.html' + query, { waitUntil: 'networkidle' });
      await sleep(1500);
      const state = await page.evaluate(() => ({
        screen: window.__pinballGame.screen,
        score: window.__pinballGame.world.state.score,
        phase: window.__pinballGame.world.state.phase,
        ballsLeft: window.__pinballGame.world.state.ballsLeft,
        ballX: Math.round(window.__pinballGame.world.state.ball.x),
        ballY: Math.round(window.__pinballGame.world.state.ball.y),
      }));
      console.log(name, JSON.stringify(state));
      await page.screenshot({ path: path.join(SHOT_DIR, name), type: 'jpeg', quality: 82 });
    }

    // --- live play-test ---
    await page.goto(URL + '/index.html', { waitUntil: 'networkidle' });
    await sleep(800);
    const at = (label) =>
      page.evaluate(() => ({
        phase: window.__pinballGame.world.state.phase,
        score: window.__pinballGame.world.state.score,
        ballX: Math.round(window.__pinballGame.world.state.ball.x),
        ballY: Math.round(window.__pinballGame.world.state.ball.y),
        ballsLeft: window.__pinballGame.world.state.ballsLeft,
      })).then((s) => console.log(label, JSON.stringify(s)));

    await at('loaded (title)');
    // Hold Enter across frames (a real keypress lasts ~100ms; Playwright's
    // press() is near-instant and can fall between frames).
    await page.keyboard.down('Enter');
    await sleep(150);
    await page.keyboard.up('Enter');
    await sleep(500);
    await at('after Enter (expect serving)');
    // Charge and release the plunger.
    await page.keyboard.down('Space');
    await sleep(900);
    await page.keyboard.up('Space');
    await sleep(1000);
    await at('after launch (expect playing, ball moving)');
    // Flip both flippers a few times.
    await page.keyboard.down('KeyZ');
    await sleep(150);
    await page.keyboard.up('KeyZ');
    await sleep(300);
    await page.keyboard.down('KeyM');
    await sleep(150);
    await page.keyboard.up('KeyM');
    await sleep(2000);
    await at('after flips');
    // Click the left half of the table (mouse flipper).
    await page.mouse.move(320, 500);
    await page.mouse.down();
    await sleep(150);
    await page.mouse.up();
    await sleep(500);
    await at('after mouse click');
    // Mute toggle.
    await page.keyboard.down('KeyQ');
    await sleep(150);
    await page.keyboard.up('KeyQ');
    await sleep(300);
    await at('after Q mute');

    console.log('console errors:', JSON.stringify(errors));
    await browser.close();
  } finally {
    server.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
