// Button & Brush — Skip Aurora, the AI opponent.
// She reads the house the way a skip does: if you are sitting shot she tries
// the takeout, if she is sitting shot she guards, otherwise she draws to the
// button. Difficulty only changes how steady her hand is.
'use strict';

const AI_LEVELS = {
  club: { label: 'Club', angleErr: 0.016, powerErr: 26 },
  pro: { label: 'Pro', angleErr: 0.008, powerErr: 14 },
  skip: { label: 'World Skip', angleErr: 0.0035, powerErr: 7 },
};

function gauss() { // roughly normal, mean 0, sd ~0.58
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}

// Speed that carries a stone from the hack to rest near targetX on plain ice:
// v = sqrt(2 * friction * distance). Takeouts add pace to clear the house.
function drawSpeed(targetX) {
  return Math.sqrt(2 * FRICTION * Math.max(60, targetX - SHEET.hackX));
}

function chooseAiShot(stones, stonesLeft, level) {
  const live = stones.filter(s => !s.out);
  const inPlay = live.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  const shot = inPlay[0];
  const guards = live.filter(s => s.x > SHEET.hogX && s.x < SHEET.houseX - SHEET.houseR - 10);
  let plan;

  if (shot && shot.team === 'red' && distToButton(shot) < 95) {
    // Takeout: hit the shot stone full enough to remove it, stay if possible.
    plan = { kind: 'takeout', tx: shot.x, ty: shot.y, speed: drawSpeed(shot.x) + 150, spin: 0,
             call: 'Takeout called — Aurora is coming for your shot stone.' };
  } else if (shot && shot.team === 'gold' && stonesLeft > 1 && guards.length < 2) {
    // Guard her own shot stone: park one short of the house on the centre line.
    plan = { kind: 'guard', tx: SHEET.houseX - 190, ty: SHEET.houseY + (shot.y - SHEET.houseY) * 0.4,
             speed: drawSpeed(SHEET.houseX - 190), spin: 0.6,
             call: 'Aurora throws a guard in front of her shot stone.' };
  } else if (shot && shot.team === 'red') {
    // Freeze / draw around: come to rest just in front of the shot stone.
    plan = { kind: 'draw', tx: shot.x - 42, ty: shot.y, speed: drawSpeed(shot.x - 42), spin: shot.y > SHEET.houseY ? -0.8 : 0.8,
             call: 'Aurora draws in against your stone.' };
  } else {
    // Open house: draw to the button, a touch off-centre to make you chase.
    const off = (Math.random() - 0.5) * 46;
    plan = { kind: 'draw', tx: SHEET.houseX + 6, ty: SHEET.houseY + off,
             speed: drawSpeed(SHEET.houseX + 6), spin: off > 0 ? -0.7 : 0.7,
             call: 'Aurora draws toward the button.' };
  }

  // Aim a little wide of the target to allow for the curl she puts on it.
  const curlAllowance = plan.spin * 34;
  const angle = Math.atan2(plan.ty - curlAllowance - SHEET.hackY, plan.tx - SHEET.hackX);
  const err = AI_LEVELS[level] || AI_LEVELS.pro;
  return {
    kind: plan.kind, call: plan.call,
    angle: angle + gauss() * err.angleErr,
    speed: plan.speed + gauss() * err.powerErr,
    spin: plan.spin,
    sweep: plan.kind !== 'takeout' && Math.random() < 0.75,
  };
}
