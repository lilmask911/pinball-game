// Neon Rush Pinball — canvas renderer.
//
// The table is 480x800 in its own space. The renderer fits it into the
// window (landscape), centres it, and uses the side panels for the score,
// the multiplier, the balls left and the controls, so the frame reads well
// even shrunk to a contact sheet.

import { TABLE, COLORS, FLIPPERS, PLUNGER } from './config.js';
import { PHASE_TITLE, PHASE_SERVING, PHASE_PLAYING, PHASE_GAMEOVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const LANE_LETTERS = ['N', 'E', 'O'];

// Fit the portrait table into the canvas; return the transform.
function viewTransform(canvas) {
  const margin = 14;
  const availW = canvas.width - margin * 2;
  const availH = canvas.height - margin * 2;
  const scale = Math.min(availW / TABLE.width, availH / TABLE.height);
  const tw = TABLE.width * scale;
  const th = TABLE.height * scale;
  const ox = (canvas.width - tw) / 2;
  const oy = (canvas.height - th) / 2;
  return { scale, ox, oy, tw, th };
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

function glowLine(ctx, x1, y1, x2, y2, color, width, blur) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = blur || 10;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawWalls(ctx, world) {
  const walls = world.state.table.walls;
  for (const w of walls) {
    if (w.kind === 'target') continue; // targets draw separately
    const color = w.kind === 'sling' ? COLORS.sling : COLORS.wall;
    glowLine(ctx, w.x1, w.y1, w.x2, w.y2, color, w.kind === 'sling' ? 5 : 4, 8);
  }
}

function drawRamp(ctx, world) {
  const t = world.state.table;
  // The Neon Loop ramp: a purple band along its channel, with chevrons.
  ctx.save();
  ctx.strokeStyle = COLORS.ramp;
  ctx.globalAlpha = 0.28 + world.state.rampFlash * 0.5;
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.ramp;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  // Rebuild the outer arc path from the wall segments is fiddly; instead
  // draw the mid-line of the channel (radius 67 around the ramp centre).
  const cx = 170;
  const cy = 470;
  ctx.arc(cx, cy, 67, 2.2, 4.9);
  ctx.stroke();
  ctx.restore();

  // Ramp label along the channel.
  ctx.save();
  ctx.fillStyle = world.state.rampFlash > 0.3 ? '#ffffff' : COLORS.rampLit;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = COLORS.ramp;
  ctx.shadowBlur = 10;
  ctx.fillText('NEON LOOP', 170, 588);
  ctx.restore();
}

function drawOrbit(ctx, world) {
  ctx.save();
  ctx.strokeStyle = COLORS.lane;
  ctx.globalAlpha = 0.22 + world.state.orbitFlash * 0.5;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.lane;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(240, 240, 196, Math.PI, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#bffcef';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.9;
  ctx.fillText('O R B I T', 240, 92);
  ctx.restore();
}

function drawBumpers(ctx, world) {
  const st = world.state;
  st.table.bumpers.forEach((b, i) => {
    const flash = st.bumperFlash[i];
    const r = b.r;
    const grad = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.35, r * 0.1, b.x, b.y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, flash > 0.4 ? '#ffd7ec' : COLORS.bumperLit);
    grad.addColorStop(1, COLORS.bumper);
    ctx.save();
    ctx.shadowColor = COLORS.bumper;
    ctx.shadowBlur = 16 + flash * 26;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Ring and value.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r - 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('100', b.x, b.y + 1);
    ctx.restore();
  });
}

function drawLanes(ctx, world) {
  const st = world.state;
  st.table.lanes.forEach((lane, i) => {
    const lit = st.lanesLit[i];
    const flash = st.laneFlash[i];
    ctx.save();
    ctx.shadowColor = COLORS.lane;
    ctx.shadowBlur = lit ? 18 : 6;
    ctx.fillStyle = lit ? COLORS.lane : '#123a33';
    ctx.strokeStyle = lit ? '#dffff8' : COLORS.lane;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lane.x, lane.y, lane.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = lit ? '#06231d' : COLORS.lane;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(LANE_LETTERS[i], lane.x, lane.y + 1);
    ctx.restore();
    void flash;
  });
}

function drawTargets(ctx, world) {
  const st = world.state;
  for (const t of st.table.targets) {
    const lit = st.targetsLit[t.id];
    const cx = t.x;
    const cy = (t.y1 + t.y2) / 2;
    const h = t.y2 - t.y1;
    ctx.save();
    ctx.shadowColor = COLORS.target;
    ctx.shadowBlur = lit ? 20 : 8;
    ctx.fillStyle = lit ? '#bff6ff' : COLORS.target;
    roundRect(ctx, cx - 6, cy - h / 2, 12, h, 6);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = COLORS.target;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TARGETS', 305, 570);
  ctx.restore();
}

function drawSlingshots(ctx, world) {
  void world;
  // The slingshot triangles are walls already; add a small star at each
  // live face so the eye reads them as kickers.
  for (const [x, y] of [[112, 640], [368, 640]]) {
    ctx.save();
    ctx.fillStyle = COLORS.sling;
    ctx.shadowColor = COLORS.sling;
    ctx.shadowBlur = 12;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', x, y);
    ctx.restore();
  }
}

function drawFlippers(ctx, world) {
  const st = world.state;
  for (const side of ['left', 'right']) {
    const f = st.flippers[side];
    const tip = {
      x: f.pivot.x + Math.cos(f.angle) * FLIPPERS.length,
      y: f.pivot.y + Math.sin(f.angle) * FLIPPERS.length,
    };
    ctx.save();
    ctx.strokeStyle = COLORS.flipper;
    ctx.lineWidth = FLIPPERS.radius * 2;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#cdd8ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(f.pivot.x, f.pivot.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    // Pivot cap.
    ctx.fillStyle = '#8b96c9';
    ctx.beginPath();
    ctx.arc(f.pivot.x, f.pivot.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBall(ctx, world) {
  const b = world.state.ball;
  if (world.state.phase === PHASE_TITLE) return;
  // Motion trail.
  ctx.save();
  const grad = ctx.createRadialGradient(b.x - 3, b.y - 4, 1, b.x, b.y, b.r + 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, COLORS.ballCore);
  grad.addColorStop(1, '#ffb020');
  ctx.shadowColor = '#ffe9a8';
  ctx.shadowBlur = 16;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlunger(ctx, world) {
  const st = world.state;
  // Plunger lane gauge on the right edge.
  const x = 446;
  const y0 = 700;
  const y1 = 780;
  ctx.save();
  ctx.strokeStyle = '#2a3468';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  if (st.phase === PHASE_SERVING) {
    const p = st.plungerPower;
    const grad = ctx.createLinearGradient(0, y1, 0, y0);
    grad.addColorStop(0, '#2affd5');
    grad.addColorStop(1, '#ff2e88');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 10;
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y1 - (y1 - y0) * p);
    ctx.stroke();
    ctx.fillStyle = '#eaf2ff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOLD SPACE', x - 58, y1 - 4);
  }
  // Plunger spring cap.
  ctx.fillStyle = '#8b96c9';
  ctx.beginPath();
  ctx.arc(x, 768, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDrain(ctx, world) {
  void world;
  ctx.save();
  ctx.strokeStyle = COLORS.drain;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3;
  ctx.shadowColor = COLORS.drain;
  ctx.shadowBlur = 12;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(196, 786);
  ctx.lineTo(284, 786);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = COLORS.drain;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DRAIN', 240, 798);
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.state.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawTableFrame(ctx, view) {
  // Table backdrop: a dark rounded panel with a neon rim.
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, TABLE.height);
  grad.addColorStop(0, '#10173a');
  grad.addColorStop(1, COLORS.table);
  ctx.fillStyle = grad;
  roundRect(ctx, 4, 4, TABLE.width - 8, TABLE.height - 8, 26);
  ctx.fill();
  ctx.strokeStyle = COLORS.tableEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  void view;
}

function drawMessage(ctx, world, view) {
  const st = world.state;
  if (!st.message) return;
  const a = Math.min(1, st.messageTimer);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(st.message, TABLE.width / 2, TABLE.height / 2 - 40);
  ctx.restore();
  void view;
}

function drawTitle(ctx, world) {
  const st = world.state;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Title block over the upper playfield.
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('NEON RUSH', TABLE.width / 2, 300);
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.shadowColor = '#22e6ff';
  ctx.fillStyle = '#bff6ff';
  ctx.fillText('PINBALL', TABLE.width / 2, 352);
  ctx.shadowBlur = 0;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('bumpers · ramps · orbit · targets', TABLE.width / 2, 396);
  const blink = Math.sin(st.time * 4) > -0.2;
  if (blink) {
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 12;
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY', TABLE.width / 2, 452);
  }
  ctx.restore();
}

function drawGameOver(ctx, world) {
  const st = world.state;
  ctx.save();
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 0, TABLE.width, TABLE.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GAME OVER', TABLE.width / 2, 300);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(`SCORE  ${st.score.toLocaleString('en-US')}`, TABLE.width / 2, 360);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`BEST  ${Math.max(st.best, st.score).toLocaleString('en-US')}`, TABLE.width / 2, 396);
  const blink = Math.sin(st.time * 4) > -0.2;
  if (blink) {
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('PRESS ENTER TO PLAY AGAIN', TABLE.width / 2, 448);
  }
  ctx.restore();
}

function drawSidePanel(ctx, canvas, world, view, side) {
  const st = world.state;
  const isLeft = side === 'left';
  const x = isLeft ? 24 : canvas.width - 24;
  const align = isLeft ? 'left' : 'right';
  const panelW = Math.max(180, view.ox - 48);
  if (panelW < 150) return;
  // px is the anchor edge the text aligns to: the left edge for the left
  // panel, the right edge for the right panel.
  const px = isLeft ? 24 : canvas.width - 24;
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (isLeft) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('NEON RUSH PINBALL', px, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.shadowColor = '#22e6ff';
    ctx.shadowBlur = 14;
    ctx.fillText('SCORE', px, 110);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(st.score.toLocaleString('en-US'), px, 168);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`BEST  ${Math.max(st.best, st.score).toLocaleString('en-US')}`, px, 200);
    // Multiplier.
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = st.multiplier > 1 ? '#ff7ab8' : COLORS.dim;
    ctx.fillText(`MULTIPLIER  x${st.multiplier}`, px, 248);
    // Balls left.
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('BALLS', px, 300);
    for (let i = 0; i < 3; i += 1) {
      const bx = px + 14 + i * 34;
      const by = 330;
      ctx.save();
      ctx.fillStyle = i < st.ballsLeft ? '#ffe9a8' : '#2a3468';
      ctx.shadowColor = i < st.ballsLeft ? '#ffe9a8' : 'transparent';
      ctx.shadowBlur = i < st.ballsLeft ? 10 : 0;
      ctx.beginPath();
      ctx.arc(bx, by, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (st.ballSaveTimer > 0) {
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = '#2affd5';
      ctx.fillText(`BALL SAVE ${Math.ceil(st.ballSaveTimer)}s`, px, 380);
    }
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Bumper 100 · Lane 150 · Ramp 250', px, 440);
    ctx.fillText('Orbit 300 · Target 150', px, 464);
    ctx.fillText('Light N-E-O or all targets: +1000', px, 488);
    ctx.fillText('8 hits in a row raises the multiplier', px, 512);
  } else {
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('HOW TO PLAY', px, 60);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#c7d2ff';
    const lines = [
      'Z / ←  left flipper',
      'M / →  right flipper',
      'Click left / right half',
      'Hold SPACE to charge',
      'the plunger, release',
      'to launch the ball',
      '',
      'Q  mute',
      'Enter  start / restart',
    ];
    lines.forEach((line, i) => ctx.fillText(line, px, 92 + i * 26));
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('No ball? It drains between', px, 380);
    ctx.fillText('the flippers. 3 balls a game.', px, 404);
  }
  ctx.restore();
}

/** Draw the whole frame. `screen` is one of SCREEN_TITLE/PLAY/OVER. */
export function render(canvas, ctx, world, screen) {
  const view = viewTransform(canvas);
  // Background.
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, '#070a1c');
  bg.addColorStop(1, '#0d1230');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawSidePanel(ctx, canvas, world, view, 'left');
  drawSidePanel(ctx, canvas, world, view, 'right');

  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);
  drawTableFrame(ctx, view);
  drawOrbit(ctx, world);
  drawRamp(ctx, world);
  drawWalls(ctx, world);
  drawLanes(ctx, world);
  drawTargets(ctx, world);
  drawBumpers(ctx, world);
  drawSlingshots(ctx, world);
  drawPlunger(ctx, world);
  drawDrain(ctx, world);
  drawFlippers(ctx, world);
  drawParticles(ctx, world);
  drawBall(ctx, world);
  drawMessage(ctx, world, view);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (screen === SCREEN_OVER) drawGameOver(ctx, world);
  ctx.restore();
}
