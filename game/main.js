// Button & Brush — a top-down curling match against Skip Aurora.
// Four ends, six stones each, hammer to the team that does not score.
// Aim with the mouse, set weight with the wheel, curl with Q/E, deliver with
// a click, then hold to sweep your stone farther and straighter.
'use strict';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const ENDS = 4, STONES_PER_END = 6;
const TEAM_NAME = { red: 'You', gold: 'Skip Aurora' };
const TEAM_COLOR = { red: '#d7263d', gold: '#f5b301' };

const game = {
  stones: [], delivered: null, phase: 'aim', // aim | aiAim | moving | endDone | matchDone | scene
  end: 1, thrown: 0, hammer: 'red', score: { red: 0, gold: 0 },
  history: [], aimAngle: 0, power: 0.34, spin: 0,
  aiPlan: null, aiTimer: 0, sweeping: false, sweepWanted: false,
  message: '', counting: [], sound: true, lastHitAt: 0,
};

function firstTeam() { return game.hammer === 'red' ? 'gold' : 'red'; }
function turnTeam() { return game.thrown % 2 === 0 ? firstTeam() : game.hammer; }
function stonesLeft(team) {
  let used = 0;
  for (let i = 0; i < game.thrown; i++) if ((i % 2 === 0 ? firstTeam() : game.hammer) === team) used++;
  return STONES_PER_END - used;
}
function powerSpeed(p) { return 200 + p * 340; }
function powerLabel(p) {
  if (p < 0.22) return 'Guard weight';
  if (p < 0.42) return 'Draw weight';
  if (p < 0.58) return 'Firm draw';
  if (p < 0.78) return 'Takeout weight';
  return 'Peel weight';
}

// ---------- sound: tiny synthesized granite and brush, no audio files ----------
let audio = null;
function beep(freq, dur, gain, type = 'sine') {
  if (!game.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is decoration */ }
}
function clack(power) {
  const now = performance.now();
  if (now - game.lastHitAt < 70) return;
  game.lastHitAt = now;
  beep(180 + Math.min(500, power * 1.6), 0.09, Math.min(0.22, 0.04 + power / 900), 'triangle');
}

// ---------- match flow ----------
function newMatch() {
  game.score = { red: 0, gold: 0 }; game.history = []; game.end = 1; game.hammer = 'red';
  hideBanner(); startEnd();
}
function startEnd() {
  game.stones = []; game.delivered = null; game.thrown = 0; game.counting = [];
  game.power = 0.34; game.spin = 0; game.aimAngle = 0;
  setMessage(`End ${game.end}. ${game.hammer === 'red' ? 'You have' : 'Aurora has'} the hammer — last stone.`);
  nextTurn();
}
function nextTurn() {
  game.delivered = null; game.sweeping = false;
  if (game.thrown >= STONES_PER_END * 2) return finishEnd();
  if (turnTeam() === 'red') {
    game.phase = 'aim';
    setMessage(game.thrown === STONES_PER_END * 2 - 1 && game.hammer === 'red'
      ? 'Last stone of the end — the hammer is yours. Make it count.'
      : 'Aim your stone. Draw to the button, or take hers out.');
  } else {
    game.phase = 'aiAim'; game.aiTimer = 1.15;
    game.aiPlan = chooseAiShot(game.stones, stonesLeft('gold'), $('difficulty').value);
    setMessage(game.aiPlan.call);
  }
  syncHud();
}
function deliver(team, angle, speed, spin) {
  const s = makeStone(team, SHEET.hackX, SHEET.hackY);
  s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
  s.spin = spin; s.moving = true;
  game.stones.push(s); game.delivered = s; game.thrown++;
  game.phase = 'moving';
  beep(320, 0.12, 0.05, 'triangle');
  setMessage(team === 'red' ? 'Stone away — hold mouse, S or SWEEP to brush it on!' : 'Aurora delivers…');
  syncHud();
}
function finishEnd() {
  const result = scoreEnd(game.stones);
  game.counting = result.counting;
  game.history.push({ end: game.end, team: result.team, points: result.points });
  if (result.team) {
    game.score[result.team] += result.points;
    // Scoring team gives up the hammer; a blank end keeps it where it is.
    game.hammer = result.team === 'red' ? 'gold' : 'red';
  }
  syncHud();
  if (game.end >= ENDS) return finishMatch(result);
  game.phase = 'endDone'; game.aiTimer = 3.4;
  showBanner(result.team
    ? `<h2>${result.team === 'red' ? 'You score' : 'Aurora scores'} <span class="big">${result.points}</span></h2>
       <p>End ${game.end} done · You ${game.score.red} — ${game.score.gold} Aurora · hammer to ${game.hammer === 'red' ? 'you' : 'Aurora'} next</p>`
    : `<h2>Blank end</h2><p>No stone in the house. The hammer stays with ${game.hammer === 'red' ? 'you' : 'Aurora'}.</p>`);
  beep(result.team === 'red' ? 660 : 330, 0.35, 0.08);
}
function finishMatch(last) {
  game.phase = 'matchDone';
  const won = game.score.red > game.score.gold, tied = game.score.red === game.score.gold;
  showBanner(`<h2>${tied ? '🤝 Honours even' : won ? '🏆 You win the match!' : '🥌 Aurora takes it'}</h2>
    <p class="big">${game.score.red} — ${game.score.gold}</p>
    <p>${game.history.map(h => `End ${h.end}: ${h.team ? TEAM_NAME[h.team] + ' +' + h.points : 'blank'}`).join(' · ')}</p>
    <p>Press New match to play again.</p>`);
  setMessage(tied ? 'A tied match — honours even on the sheet.' : won ? 'Champion of the sheet!' : 'Aurora wins this time. Run it back?');
  beep(won ? 880 : 262, 0.5, 0.09);
  syncHud();
}

// ---------- HUD ----------
function setMessage(text) { game.message = text; $('hint').textContent = text; }
function showBanner(html) { const b = $('banner'); b.innerHTML = html; b.classList.remove('hidden'); }
function hideBanner() { $('banner').classList.add('hidden'); }
function syncHud() {
  $('redScore').textContent = game.score.red;
  $('goldScore').textContent = game.score.gold;
  $('redHammer').classList.toggle('on', game.hammer === 'red');
  $('goldHammer').classList.toggle('on', game.hammer === 'gold');
  $('endLabel').textContent = `END ${Math.min(game.end, ENDS)} / ${ENDS}`;
  $('redStones').textContent = `${stonesLeft('red')} stones`;
  $('goldStones').textContent = `${stonesLeft('gold')} stones`;
  $('turnLabel').textContent =
    game.phase === 'matchDone' ? 'Match over' :
    game.phase === 'endDone' ? 'Scoring the end' :
    turnTeam() === 'red' ? '🔴 Your stone' : '🟡 Aurora to play';
  $('phaseLabel').textContent =
    game.phase === 'aim' ? '🎯 Aim your stone' :
    game.phase === 'aiAim' ? '👀 Aurora is reading the house…' :
    game.phase === 'moving' ? (game.delivered && game.delivered.team === 'red' ? '🧹 Sweep! Hold to brush' : 'Stone running…') :
    game.phase === 'endDone' || game.phase === 'scene' ? '🥌 Stone in play' : '🏁 Final score';
  $('shotClock').textContent = `Stone ${Math.min(game.thrown + (game.phase === 'aim' || game.phase === 'aiAim' ? 1 : 0), 12)} of 12`;
  $('powerFill').style.width = `${game.power * 100}%`;
  $('powerText').textContent = powerLabel(game.power);
  $('curlNeedle').style.left = `${50 + game.spin * 23}%`;
  $('curlText').textContent = game.spin === 0 ? 'Straight' : `${game.spin < 0 ? '↩ in-turn' : '↪ out-turn'} ${Math.abs(game.spin)}`;
  $('throwBtn').disabled = game.phase !== 'aim';
  $('drawBtn').disabled = game.phase !== 'aim';
  $('takeoutBtn').disabled = game.phase !== 'aim';
  $('sweepBtn').classList.toggle('active', game.sweeping);
}

// ---------- rendering ----------
const pebbles = [];
for (let i = 0; i < 900; i++) pebbles.push({ x: SHEET.left + Math.random() * (SHEET.right - SHEET.left), y: SHEET.top + Math.random() * (SHEET.bottom - SHEET.top), r: Math.random() * 1.6 + 0.4, a: Math.random() * 0.16 });

function drawSheet() {
  const g = ctx.createLinearGradient(0, 0, SHEET.w, SHEET.h);
  g.addColorStop(0, '#eef7ff'); g.addColorStop(0.45, '#d7ecfc'); g.addColorStop(1, '#c3e2f8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, SHEET.w, SHEET.h);
  // boards
  ctx.fillStyle = '#123a63'; ctx.fillRect(0, 0, SHEET.w, 30); ctx.fillRect(0, SHEET.h - 30, SHEET.w, 30);
  ctx.fillStyle = '#ffc53d'; ctx.fillRect(0, 30, SHEET.w, 4); ctx.fillRect(0, SHEET.h - 34, SHEET.w, 4);
  ctx.fillStyle = '#ffffffcc'; ctx.font = '700 15px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('B U T T O N   &   B R U S H   C U R L I N G   C L U B', SHEET.w / 2, 20);
  ctx.fillText('S W E E P   H A R D   ·   D R A W   T O   T H E   B U T T O N   ·   S T E A L   T H E   H A M M E R', SHEET.w / 2, SHEET.h - 11);
  // pebbled ice
  for (const p of pebbles) { ctx.fillStyle = `rgba(255,255,255,${p.a + 0.1})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  // centre line and side lines
  ctx.strokeStyle = '#7fb2dd'; ctx.lineWidth = 2; ctx.setLineDash([]);
  line(SHEET.left, SHEET.houseY, SHEET.right, SHEET.houseY);
  ctx.strokeStyle = '#a8cdea';
  line(SHEET.left, SHEET.top, SHEET.right, SHEET.top); line(SHEET.left, SHEET.bottom, SHEET.right, SHEET.bottom);
  // hog line, tee line, back line
  ctx.strokeStyle = '#d7263d'; ctx.lineWidth = 7; line(SHEET.hogX, SHEET.top, SHEET.hogX, SHEET.bottom);
  ctx.strokeStyle = '#2456a6'; ctx.lineWidth = 3; line(SHEET.teeX, SHEET.top, SHEET.teeX, SHEET.bottom);
  ctx.strokeStyle = '#d7263d'; ctx.lineWidth = 4; line(SHEET.backX, SHEET.top, SHEET.backX, SHEET.bottom);
  ctx.fillStyle = '#5b84ad'; ctx.font = '700 12px system-ui';
  ctx.fillText('HOG LINE', SHEET.hogX, SHEET.top + 16);
  ctx.fillText('BACK LINE', SHEET.backX, SHEET.top + 16);
  // the house: 12, 8, 4 foot rings and the button
  ring(SHEET.houseR, '#2456a6'); ring(80, '#f7fbff'); ring(44, '#d7263d'); ring(13, '#f7fbff');
  ctx.fillStyle = '#123a63'; ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, 4, 0, 7); ctx.fill();
  // hack
  ctx.fillStyle = '#33475e';
  ctx.save(); ctx.translate(SHEET.hackX - 26, SHEET.houseY);
  ctx.fillRect(-7, -34, 14, 26); ctx.fillRect(-7, 8, 14, 26); ctx.restore();
  ctx.fillStyle = '#5b84ad'; ctx.fillText('HACK', SHEET.hackX - 26, SHEET.houseY + 58);
  // waiting stones racked by the hack
  for (let i = 0; i < stonesLeft('red'); i++) miniStone(52, 92 + i * 40, 'red');
  for (let i = 0; i < stonesLeft('gold'); i++) miniStone(52, SHEET.h - 92 - i * 40, 'gold');
}
function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function ring(r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.houseY, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(18,58,99,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function miniStone(x, y, team) {
  ctx.save(); ctx.shadowColor = '#0006'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
  const g = ctx.createRadialGradient(x - 5, y - 6, 3, x, y, 16);
  g.addColorStop(0, '#f2f5f8'); g.addColorStop(1, '#8d9aa8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = TEAM_COLOR[team]; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
}
function drawStone(s) {
  if (s.out) return;
  // brush trail left in the ice
  for (const t of s.trail) {
    ctx.fillStyle = `rgba(255,255,255,${t.a})`;
    ctx.beginPath(); ctx.ellipse(t.x, t.y, 26, 12, Math.atan2(s.vy, s.vx), 0, 7); ctx.fill();
  }
  const counting = game.counting.includes(s);
  if (counting) {
    ctx.strokeStyle = '#37c978'; ctx.lineWidth = 4; ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR + 8, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.save();
  ctx.shadowColor = 'rgba(10,40,70,.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 6;
  const g = ctx.createRadialGradient(s.x - 7, s.y - 8, 4, s.x, s.y, SHEET.stoneR + 3);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#c3cedb'); g.addColorStop(1, '#77879a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#5d6f83'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR - 1, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR - 6, 0, 7); ctx.stroke();
  // coloured handle, turned by the stone's rotation
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle);
  ctx.fillStyle = TEAM_COLOR[s.team];
  ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, 7); ctx.fill();
  ctx.fillRect(-3, -13, 6, 15);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(-3, -3, 3, 0, 7); ctx.fill();
  ctx.restore();
  if (s.swept && s.moving) drawBrush(s);
}
function drawBrush(s) {
  const a = Math.atan2(s.vy, s.vx);
  const bx = s.x + Math.cos(a) * 42, by = s.y + Math.sin(a) * 42;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(a + Math.PI / 2);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; line(0, 0, 0, -64);
  ctx.fillStyle = '#ffc53d'; ctx.fillRect(-24, -6, 48, 13);
  ctx.fillStyle = '#f0a202'; for (let i = -20; i <= 20; i += 6) ctx.fillRect(i, 7, 3, 9);
  ctx.restore();
}
function drawAim() {
  const team = turnTeam();
  const angle = game.phase === 'aiAim' && game.aiPlan ? game.aiPlan.angle : game.aimAngle;
  const speed = game.phase === 'aiAim' && game.aiPlan ? game.aiPlan.speed : powerSpeed(game.power);
  const spin = game.phase === 'aiAim' && game.aiPlan ? game.aiPlan.spin : game.spin;
  const preview = previewPath(game.stones, angle, speed, spin);
  ctx.fillStyle = team === 'red' ? 'rgba(215,38,61,.75)' : 'rgba(245,179,1,.85)';
  preview.points.forEach((p, i) => {
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.5 - Math.min(2.5, i * 0.12), 0, 7); ctx.fill();
  });
  // ghost of where it would come to rest
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 2.5; ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(preview.rest.x, preview.rest.y, SHEET.stoneR, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  drawStone({ ...makeStone(team, SHEET.hackX, SHEET.hackY), angle: spin * 0.5, trail: [] });
}
function render() {
  drawSheet();
  const sorted = [...game.stones].sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(s);
  if (game.phase === 'aim' || game.phase === 'aiAim') drawAim();
}

// ---------- main loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (game.phase === 'aiAim') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) deliver('gold', game.aiPlan.angle, game.aiPlan.speed, game.aiPlan.spin);
  } else if (game.phase === 'moving') {
    const d = game.delivered;
    game.sweeping = !!(d && d.moving && ((d.team === 'red' && game.sweepWanted) ||
      (d.team === 'gold' && game.aiPlan && game.aiPlan.sweep && stoneSpeed(d) < 190)));
    const events = stepPhysics(game.stones, dt, d, game.sweeping);
    for (const e of events) if (e.type === 'hit') clack(e.power);
    if (game.sweeping && Math.random() < 0.25) beep(1400 + Math.random() * 500, 0.03, 0.012, 'sawtooth');
    if (!anyMoving(game.stones)) { game.sweeping = false; game.aiPlan = null; nextTurn(); }
    syncHud();
  } else if (game.phase === 'endDone') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) { hideBanner(); game.end++; startEnd(); }
  }
  render();
  requestAnimationFrame(frame);
}

// ---------- input: mouse aim, wheel weight, Q/E curl, hold to sweep ----------
function canvasPoint(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * SHEET.w / r.width, y: (ev.clientY - r.top) * SHEET.h / r.height };
}
canvas.addEventListener('mousemove', ev => {
  if (game.phase !== 'aim') return;
  const p = canvasPoint(ev);
  game.aimAngle = Math.max(-0.24, Math.min(0.24, Math.atan2(p.y - SHEET.hackY, Math.max(60, p.x - SHEET.hackX))));
});
canvas.addEventListener('wheel', ev => {
  if (game.phase !== 'aim') return;
  ev.preventDefault();
  game.power = Math.max(0.05, Math.min(1, game.power - Math.sign(ev.deltaY) * 0.03));
  syncHud();
}, { passive: false });
canvas.addEventListener('mousedown', () => {
  if (game.phase === 'aim') deliver('red', game.aimAngle, powerSpeed(game.power), game.spin);
  else if (game.phase === 'moving') game.sweepWanted = true;
});
window.addEventListener('mouseup', () => { game.sweepWanted = false; });
window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    ev.preventDefault();
    if (game.phase === 'aim') deliver('red', game.aimAngle, powerSpeed(game.power), game.spin);
    else if (game.phase === 'moving') game.sweepWanted = true;
  } else if (game.phase === 'aim') {
    if (k === 'w' || k === 'arrowup') game.power = Math.min(1, game.power + 0.03);
    if (k === 's' || k === 'arrowdown') game.power = Math.max(0.05, game.power - 0.03);
    if (k === 'q') game.spin = Math.max(-2, game.spin - 1);
    if (k === 'e') game.spin = Math.min(2, game.spin + 1);
    if (k === 'a' || k === 'arrowleft') game.aimAngle = Math.max(-0.24, game.aimAngle - 0.006);
    if (k === 'd' || k === 'arrowright') game.aimAngle = Math.min(0.24, game.aimAngle + 0.006);
    syncHud();
  } else if (game.phase === 'moving' && k === 's') game.sweepWanted = true;
});
window.addEventListener('keyup', ev => {
  if (ev.key === ' ' || ev.key.toLowerCase() === 's') game.sweepWanted = false;
});
$('throwBtn').addEventListener('click', () => {
  if (game.phase === 'aim') deliver('red', game.aimAngle, powerSpeed(game.power), game.spin);
});
$('drawBtn').addEventListener('click', () => { game.power = 0.34; syncHud(); });
$('takeoutBtn').addEventListener('click', () => { game.power = 0.74; syncHud(); });
$('sweepBtn').addEventListener('mousedown', () => { game.sweepWanted = true; });
$('sweepBtn').addEventListener('mouseup', () => { game.sweepWanted = false; });
$('sweepBtn').addEventListener('mouseleave', () => { game.sweepWanted = false; });
$('restartBtn').addEventListener('click', () => { hideBanner(); newMatch(); });
$('soundBtn').addEventListener('click', () => {
  game.sound = !game.sound;
  $('soundBtn').textContent = game.sound ? 'Sound on' : 'Sound off';
});

// ---------- staged scenes for screenshots / demos ----------
function place(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y); s.angle = angle; game.stones.push(s); return s;
}
function setScene(n) {
  hideBanner(); game.counting = []; game.aiPlan = null; game.sweeping = false;
  if (n === 0) { // cover: mid-end, a red stone being swept toward the house
    game.score = { red: 3, gold: 2 }; game.end = 3; game.hammer = 'red'; game.thrown = 7;
    game.stones = [];
    place('gold', SHEET.houseX - 8, SHEET.houseY - 34, 0.4);
    place('red', SHEET.houseX + 38, SHEET.houseY + 30, 2.1);
    place('gold', SHEET.houseX - 66, SHEET.houseY + 52, 1.2);
    place('red', SHEET.houseX - 205, SHEET.houseY - 16, 0.9); // guard
    place('gold', SHEET.houseX - 150, SHEET.houseY + 96, 2.8);
    const run = place('red', 640, SHEET.houseY - 42, 0.3);
    run.vx = 150; run.vy = 12; run.moving = true; run.swept = true;
    for (let i = 0; i < 26; i++) run.trail.push({ x: 640 - i * 13, y: SHEET.houseY - 42 - i * 1.6, a: 0.55 - i * 0.018 });
    game.delivered = run; game.phase = 'scene'; game.sweeping = true;
    setMessage('Sweep! Brush the ice and your stone runs farther and straighter.');
  } else if (n === 1) { // aiming at a takeout
    game.score = { red: 2, gold: 2 }; game.end = 2; game.hammer = 'gold'; game.thrown = 4;
    game.stones = [];
    place('gold', SHEET.houseX - 12, SHEET.houseY - 18, 0.5);
    place('red', SHEET.houseX + 52, SHEET.houseY + 44, 2.4);
    place('gold', SHEET.houseX - 190, SHEET.houseY + 8, 1.1);
    place('red', SHEET.houseX - 96, SHEET.houseY - 74, 0.2);
    game.phase = 'aim'; game.power = 0.74; game.spin = 1;
    game.aimAngle = Math.atan2(SHEET.houseY - 58 - SHEET.hackY, SHEET.houseX - 12 - SHEET.hackX);
    setMessage('Takeout weight, out-turn curl — the dotted line is your stone\'s road.');
  } else if (n === 2) { // scoring the end
    game.score = { red: 5, gold: 3 }; game.end = 3; game.hammer = 'gold'; game.thrown = 12;
    game.stones = [];
    const a = place('red', SHEET.houseX - 16, SHEET.houseY + 10, 0.7);
    const b = place('red', SHEET.houseX + 34, SHEET.houseY - 26, 2.2);
    place('gold', SHEET.houseX - 62, SHEET.houseY - 48, 1.4);
    place('gold', SHEET.houseX + 78, SHEET.houseY + 58, 0.1);
    place('red', SHEET.houseX - 200, SHEET.houseY - 8, 1.9);
    game.counting = [a, b]; game.phase = 'scene';
    showBanner('<h2>You score <span class="big">2</span></h2><p>Two red stones beat Aurora\'s best · You 5 — 3 Aurora · hammer to Aurora</p>');
    setMessage('Closest stone scores — and every stone beating her best counts too.');
  } else { // final scoreboard
    game.score = { red: 7, gold: 5 }; game.end = 4; game.hammer = 'gold'; game.thrown = 12;
    game.history = [
      { end: 1, team: 'gold', points: 2 }, { end: 2, team: 'red', points: 3 },
      { end: 3, team: 'gold', points: 3 }, { end: 4, team: 'red', points: 4 },
    ];
    game.stones = [];
    place('red', SHEET.houseX - 10, SHEET.houseY + 6, 0.8);
    place('red', SHEET.houseX + 40, SHEET.houseY - 30, 2.0);
    place('gold', SHEET.houseX - 58, SHEET.houseY + 44, 1.3);
    place('gold', SHEET.houseX - 180, SHEET.houseY - 20, 0.4);
    game.phase = 'matchDone';
    showBanner('<h2>🏆 You win the match!</h2><p class="big">7 — 5</p><p>End 1: Skip Aurora +2 · End 2: You +3 · End 3: Skip Aurora +3 · End 4: You +4</p><p>Press New match to play again.</p>');
    setMessage('Champion of the sheet!');
  }
  syncHud(); render();
}
window.__curling = { setScene, state: () => ({ phase: game.phase, end: game.end, score: { ...game.score }, hammer: game.hammer, stones: game.stones.length }) };

newMatch();
const shot = new URLSearchParams(location.search).get('shot');
if (shot !== null) setScene(Math.max(0, Math.min(3, Number(shot) || 0)));
requestAnimationFrame(frame);
