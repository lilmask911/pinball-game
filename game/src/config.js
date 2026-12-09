// Neon Rush Pinball — table configuration, geometry and scoring.
//
// The table lives in its own coordinate space, 480 wide by 800 tall, y down.
// The renderer maps it onto the screen; the physics never sees pixels.
export const TABLE = { width: 480, height: 800 };

// One fixed step, in seconds. The loop runs the world in these steps.
export const STEP = 1 / 120;

// Neon palette: a dark table, hot cyan and magenta lights, warm amber accents.
export const COLORS = {
  table: '#0b1026',
  tableEdge: '#1c2450',
  wall: '#3b4a8f',
  wallGlow: '#6f7dff',
  bumper: '#ff2e88',
  bumperLit: '#ff7ab8',
  sling: '#ffb020',
  target: '#22e6ff',
  ramp: '#7c5cff',
  rampLit: '#b7a5ff',
  lane: '#2affd5',
  flipper: '#f5f7ff',
  ball: '#ffffff',
  ballCore: '#ffe9a8',
  drain: '#ff3355',
  text: '#eaf2ff',
  dim: '#8b96c9',
  gold: '#ffd166',
};

// Points. A score worth chasing comes from combos, not single hits.
export const SCORE = {
  bumper: 100,
  sling: 50,
  lane: 150,
  laneSet: 1000,
  ramp: 250,
  orbit: 300,
  target: 150,
  targetSet: 1000,
  skillshot: 500,
  ballBonusPerLane: 100,
  ballBonusPerTarget: 50,
};

// Physics.
export const PHYSICS = {
  gravity: 1500,
  ballRadius: 9,
  wallRestitution: 0.42,
  bumperRestitution: 0.9,
  bumperKick: 620,
  slingKick: 420,
  flipperRestitution: 0.35,
  // Flipper swing speed, radians per second, while it is moving.
  flipperSpeed: 26,
  // How long a ball-save lasts after a launch, in seconds.
  ballSaveSeconds: 8,
  // Multiplier window: hits within this many seconds of the last one keep
  // the combo alive; a drain or a timeout resets it to x1.
  comboWindow: 4,
  maxMultiplier: 5,
  ballsPerGame: 3,
};

// Flipper geometry. Angles are radians from the pivot to the tip, measured
// in table space (x right, y down), so a positive angle points down.
// Pivots sit 6 units further out than the first draft: the rest gap
// between the tips is 50, wide enough that a ball can never wedge itself
// balanced on both tips and sit in the drain forever.
export const FLIPPERS = {
  length: 72,
  radius: 11,
  left: { pivot: { x: 152, y: 718 }, rest: 0.5, active: -0.5 },
  right: { pivot: { x: 328, y: 718 }, rest: Math.PI - 0.5, active: Math.PI + 0.5 },
};

// --- Table geometry -------------------------------------------------------
//
// Walls are line segments {x1,y1,x2,y2}. Bumpers are circles {x,y,r}.
// Sensors are circles {x,y,r} that score when the ball passes through.
// The outer boundary is an arch: a rounded top over straight side walls.

function arcPoints(cx, cy, r, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function polylineToSegments(pts) {
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i += 1) {
    segs.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y });
  }
  return segs;
}

// The top arch: centre (240, 240), radius 224, from the left wall (angle PI)
// over the top (angle -PI/2) to the right wall (angle 0).
const ARCH = arcPoints(240, 240, 224, Math.PI, 2 * Math.PI, 24);

// The orbit lane: an inner arc that turns the space under the arch into a
// lane the ball can ride around. Centre (240, 240), radius 168, same span.
const ORBIT_INNER = arcPoints(240, 240, 168, Math.PI, 2 * Math.PI, 24);

// The left ramp ("Neon Loop"): a curved channel the ball rides from the
// lower left up to the bumpers. Two concentric arcs around (170, 470):
// outer radius 85, inner radius 50. The channel opens at the lower left
// (angle ~2.2 rad) and lets the ball out at the top (~4.9 rad), next to
// the bumpers. Its leftmost point stays well clear of the left wall, so
// no pinch point can trap the ball.
const RAMP_OUTER = arcPoints(170, 470, 85, 2.2, 4.9, 18);
const RAMP_INNER = arcPoints(170, 470, 50, 2.2, 4.9, 18);

export function buildTable() {
  const walls = [];
  const add = (x1, y1, x2, y2, kind, id) => {
    const w = { x1, y1, x2, y2 };
    if (kind) w.kind = kind;
    if (id !== undefined) w.id = id;
    walls.push(w);
  };

  // Outer boundary: left wall, arch, right wall.
  add(16, 780, 16, 240);
  walls.push(...polylineToSegments(ARCH));
  add(464, 240, 464, 780);

  // Orbit inner arc (the lane under the arch).
  walls.push(...polylineToSegments(ORBIT_INNER));

  // Shooter lane divider on the right, with a deflector at its top that
  // nudges balls left into the playfield instead of back down the lane.
  add(428, 780, 428, 300);
  add(428, 300, 400, 272);
  // Shooter lane floor: the ball rests on the plunger here.
  add(428, 772, 464, 772);

  // Return diverters: free-standing angled walls on the upper sides. A
  // ball falling down a side wall hits one and is thrown toward the
  // bumpers; they stand clear of the walls, so no pocket can trap a ball.
  add(30, 400, 130, 470);
  add(420, 400, 330, 470);

  // Left ramp channel walls.
  walls.push(...polylineToSegments(RAMP_OUTER));
  walls.push(...polylineToSegments(RAMP_INNER));

  // Left slingshot: a triangle above the left flipper. Its right edge is
  // the live face. Right slingshot mirrored.
  // Left slingshot vertices: top (86, 600), outer (52, 668), inner (138, 668).
  add(86, 600, 52, 668);
  add(52, 668, 138, 668);
  add(138, 668, 86, 600, 'sling', 0);
  // Right slingshot vertices: top (394, 600), outer (428, 668), inner (342, 668).
  add(394, 600, 428, 668);
  add(428, 668, 342, 668);
  add(342, 668, 394, 600, 'sling', 1);

  // Outlane dividers: short walls that split the outer drain lanes from the
  // inlanes that feed the flippers. Left divider, then right divider.
  add(74, 520, 74, 640);
  add(406, 520, 406, 640);
  // Inlane guide walls: angled walls that funnel the inlane onto the
  // flipper, so a ball coming down the side lands on a flipper, not
  // beside it.
  add(74, 640, 150, 700);
  add(406, 640, 330, 700);

  // Standup targets: three short vertical faces placed just outside the
  // bumpers, where a ball bouncing sideways off a bumper strikes them.
  // Vertical faces cannot trap the ball the way a horizontal shelf can.
  const targets = [
    { x: 200, y1: 375, y2: 410 },
    { x: 410, y1: 375, y2: 410 },
    { x: 305, y1: 515, y2: 550 },
  ];
  targets.forEach((t, i) => add(t.x, t.y1, t.x, t.y2, 'target', i));

  // Pop bumpers: three circles in a triangle under the orbit lane, clear
  // of the ramp channel.
  const bumpers = [
    { x: 250, y: 390, r: 26 },
    { x: 360, y: 390, r: 26 },
    { x: 305, y: 475, r: 26 },
  ];

  // Rollover lanes: three sensor circles just under the orbit lane.
  const lanes = [
    { x: 140, y: 312, r: 18, id: 0 },
    { x: 240, y: 300, r: 18, id: 1 },
    { x: 340, y: 312, r: 18, id: 2 },
  ];

  // Ramp mouth sensor: where the ball enters the Neon Loop.
  const rampSensor = { x: 130, y: 524, r: 28 };
  // Orbit sensor: the top of the lane under the arch. Passing it right
  // after a launch is a skillshot.
  const orbitSensor = { x: 240, y: 52, r: 30 };

  return { walls, bumpers, lanes, rampSensor, orbitSensor, targets };
}

// Where a fresh ball sits on the plunger, and where it is served.
export const PLUNGER = { x: 446, y: 760, minPower: 500, maxPower: 1650 };

// The drain line: a ball whose centre passes below this y is lost.
export const DRAIN_Y = 786;
