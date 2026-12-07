import { updatePlayers, nearestToBall, teammatesOf } from './players.js';
import { FIELD, mmss } from './state.js';
import { tryShoot, tryPass, switchActive } from './actions.js';

function doGoal(g, scoringTeam, sound) {
  const mates = teammatesOf(g.players, scoringTeam);
  const scorer = nearestToBall(mates, g.ball);
  const name = scorer ? scorer.name : (scoringTeam === 'ember' ? 'Blaze' : 'Gull');
  if (scoringTeam === 'ember') g.scoreEmber += 1;
  else g.scoreHeron += 1;
  g.scorers.push({ time: mmss(g.clockSeconds), name, team: scoringTeam });
  g.banner = {
    text: 'GOAL!',
    sub: name + ' scores for ' + (scoringTeam === 'ember' ? 'Ember Foxes' : 'Harbor Herons'),
    t0: g.time,
  };
  g.concedingTeam = scoringTeam === 'ember' ? 'heron' : 'ember';
  g.crowd.celebrate();
  sound.cheer();
  sound.horn();
  g.phase = 'goal';
  g.goalT = 2.5;
}

function doRestart(g) {
  const b = g.ball;
  const kind = g.pendingRestart || 'throw';
  g.pendingRestart = null;
  if (kind === 'throw') {
    const throwingTeam = g.lastTouch === 'ember' ? 'heron' : 'ember';
    const mates = teammatesOf(g.players, throwingTeam);
    const taker = nearestToBall(mates, b) || mates[0];
    const edgeY = b.y < FIELD.minY ? FIELD.minY + 6 : FIELD.maxY - 6;
    const px = Math.max(FIELD.minX + 10, Math.min(FIELD.maxX - 10, b.x));
    b.x = px;
    b.y = edgeY;
    b.vx = 0;
    b.vy = 0;
    b.z = 0;
    b.vz = 0;
    b.owner = taker || null;
    g.active = taker || null;
    g.lastTouch = throwingTeam;
  } else {
    const crossedMin = b.x < FIELD.minX;
    const defending = crossedMin
      ? (g.dirEmber > 0 ? 'ember' : 'heron')
      : (g.dirEmber > 0 ? 'heron' : 'ember');
    const mates = teammatesOf(g.players, defending);
    const gk = mates.find((p) => p.role === 'GK') || mates[0];
    const gx = crossedMin ? FIELD.minX + 120 : FIELD.maxX - 120;
    b.x = gx;
    b.y = FIELD.cy;
    b.vx = 0;
    b.vy = 0;
    b.z = 0;
    b.vz = 0;
    b.owner = gk || null;
    g.active = gk || null;
    g.lastTouch = defending;
  }
}

export function updatePlay(g, input, sound, dt) {
  g.clockSeconds += dt;

  let ix = ((input.isDown('KeyD') || input.isDown('ArrowRight')) ? 1 : 0)
    - ((input.isDown('KeyA') || input.isDown('ArrowLeft')) ? 1 : 0);
  let iy = ((input.isDown('KeyS') || input.isDown('ArrowDown')) ? 1 : 0)
    - ((input.isDown('KeyW') || input.isDown('ArrowUp')) ? 1 : 0);
  const len = Math.hypot(ix, iy);
  if (len > 0) {
    ix /= len;
    iy /= len;
  }
  const sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
  const inputVec = { x: ix, y: iy, sprint };
  g.inputVec = inputVec;
  g.heldCharge = input.charge();

  tryShoot(g, input, sound);
  tryPass(g, input, sound);
  switchActive(g);

  updatePlayers(g.players, g.ball, g.active, inputVec, dt, FIELD, g.dirEmber);

  const events = [];
  if (g.restartT > 0) {
    g.restartT -= dt;
    if (g.restartT <= 0) doRestart(g);
  } else {
    g.ball.update(dt, FIELD, g.players, events);
    if (events.includes('post')) sound.postClang();
  }
  g.crowd.update(dt);

  const b = g.ball;
  if (!b.owner) {
    const inMouth = b.y >= FIELD.goalTop && b.y <= FIELD.goalBottom;
    if (b.x - 9 < FIELD.minX && inMouth) {
      doGoal(g, 'heron', sound);
      return;
    }
    if (b.x + 9 > FIELD.maxX && inMouth) {
      doGoal(g, 'ember', sound);
      return;
    }
    if (b.y < FIELD.minY || b.y > FIELD.maxY || b.x < FIELD.minX || b.x > FIELD.maxX) {
      if (g.restartT <= 0) {
        g.restartT = 0.8;
        g.pendingRestart = (b.y < FIELD.minY || b.y > FIELD.maxY) ? 'throw' : 'goalkick';
      }
    }
  }

  if (g.clockSeconds >= 180) {
    g.phase = 'fulltime';
    sound.whistle();
    return;
  }
  if (g.clockSeconds >= 90 && g.half === 1) {
    g.phase = 'halftime';
    sound.whistle();
    return;
  }
  if (input.justPressed('KeyP') || input.justPressed('Escape')) {
    g.phase = 'paused';
    return;
  }
  if (input.justPressed('KeyM')) sound.toggleMute();
}
