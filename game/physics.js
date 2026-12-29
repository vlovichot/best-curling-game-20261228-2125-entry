// Button & Brush — stone physics: ice friction, curl, collisions, sweeping.
// The sheet is drawn in canvas pixels. x runs hack (left) to house (right),
// y runs across the sheet. All speeds are pixels per second.
'use strict';

const SHEET = {
  w: 1248, h: 560,
  left: 34, right: 1214, top: 42, bottom: 518, // playable ice
  hackX: 118, hackY: 280,
  houseX: 1032, houseY: 280, houseR: 118, // 12-foot ring
  hogX: 330, teeX: 1032, backX: 1150,
  stoneR: 17,
};
const FRICTION = 52;        // px/s^2 of plain ice
const SWEEP_FRICTION = 30;  // swept ice is slicker: the stone runs on
const RESTITUTION = 0.92;   // granite on granite keeps most of its pace

let stoneSeq = 0;
function makeStone(team, x, y) {
  return {
    id: ++stoneSeq, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, out: false, swept: false, trail: [],
  };
}
function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
function distToButton(s) { return Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY); }
function inHouse(s) { return !s.out && distToButton(s) <= SHEET.houseR + SHEET.stoneR; }

// Advance every stone by dt seconds. `sweeping` applies to the delivered
// stone while it still travels: less friction, less curl, a brush trail.
// Returns events: {type:'hit', power} and {type:'out', stone}.
function stepPhysics(stones, dt, delivered, sweeping) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let n = 0; n < sub; n++) {
    for (const s of stones) {
      if (s.out || !s.moving) continue;
      const speed = stoneSpeed(s);
      if (speed < 4) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      const isSwept = sweeping && s === delivered;
      s.swept = isSwept;
      // Curl: a turning stone drifts sideways, more as it slows down.
      const curl = s.spin * 26 * (isSwept ? 0.35 : 1) * Math.min(1, 140 / Math.max(speed, 40));
      const px = -s.vy / speed, py = s.vx / speed; // left-hand perpendicular
      s.vx += px * curl * h;
      s.vy += py * curl * h;
      // Friction opposes travel.
      const decel = isSwept ? SWEEP_FRICTION : FRICTION;
      const ns = Math.max(0, speed - decel * h);
      s.vx *= ns / speed; s.vy *= ns / speed;
      s.x += s.vx * h; s.y += s.vy * h;
      s.angle += s.spin * h * 1.6;
      if (isSwept && n % 3 === 0) {
        s.trail.push({ x: s.x + s.vx * 0.05, y: s.y + s.vy * 0.05, a: 0.55 });
        if (s.trail.length > 90) s.trail.shift();
      }
      // Out of play: past the back line or off either side of the sheet.
      if (s.x > SHEET.backX + SHEET.stoneR || s.y < SHEET.top - 6 || s.y > SHEET.bottom + 6 || s.x < SHEET.left - 30) {
        s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
        events.push({ type: 'out', stone: s });
      }
    }
    // Stone-on-stone: equal masses, exchange the normal component.
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i], b = stones[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy, min = SHEET.stoneR * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue;
        const impulse = -(1 + RESTITUTION) / 2 * rel;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = stoneSpeed(a) >= 4; b.moving = stoneSpeed(b) >= 4;
        // A struck stone picks up a whisper of the striker's turn.
        b.spin += a.spin * 0.25; a.spin *= 0.7;
        events.push({ type: 'hit', power: Math.abs(rel) });
      }
    }
  }
  for (const s of stones) {
    for (const t of s.trail) t.a -= dt * 0.16;
    s.trail = s.trail.filter(t => t.a > 0);
  }
  return events;
}

function anyMoving(stones) { return stones.some(s => s.moving && !s.out); }

// Scoring: the team owning the closest stone in the house scores one for
// every stone of theirs closer than the opponent's best. Blank end: 0-0.
function scoreEnd(stones) {
  const live = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return { team: null, points: 0, counting: [] };
  const winner = live[0].team;
  const bestOther = live.find(s => s.team !== winner);
  const limit = bestOther ? distToButton(bestOther) : Infinity;
  const counting = live.filter(s => s.team === winner && distToButton(s) < limit);
  return { team: winner, points: counting.length, counting };
}

// Simulate a delivery without touching the real stones, for the aim guide
// and for the AI to sanity-check its weight. Returns sampled points.
function previewPath(stones, angle, speed, spin) {
  const ghost = makeStone('ghost', SHEET.hackX, SHEET.hackY);
  ghost.vx = Math.cos(angle) * speed; ghost.vy = Math.sin(angle) * speed;
  ghost.spin = spin; ghost.moving = true;
  const copies = stones.filter(s => !s.out).map(s => ({ ...s, vx: 0, vy: 0, moving: false, trail: [] }));
  const all = [...copies, ghost];
  const points = [];
  for (let t = 0; t < 14 && anyMoving(all); t += 1 / 60) {
    stepPhysics(all, 1 / 60, ghost, false);
    if (Math.round(t * 60) % 6 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.out) break;
  }
  return { points, rest: { x: ghost.x, y: ghost.y }, out: ghost.out };
}
