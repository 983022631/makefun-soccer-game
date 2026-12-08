// Meadow Cup's match: physics, rules, and both teams' brains. The world is a
// plain object stepped at a fixed 60 Hz; the renderer only reads it, and the
// screenshot stager drives it forward with an autopilot, so every scene the
// screenshots show is a real moment of a real match.
import { BALL, CROWD, FORMATION, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { angleTo, clamp, distance, lerp, makeRandom } from './random.js';

const IDLE = { moveX: 0, moveY: 0, sprint: false, shootHeld: 0, shootReleased: false, passPressed: false, passTarget: null };

function goalCenterX(team) {
  // The goal a team attacks: foxes attack right, herons attack left.
  return team === 'foxes' ? PITCH.right : PITCH.left;
}

function ownGoalCenterX(team) {
  return team === 'foxes' ? PITCH.left : PITCH.right;
}

function makePlayer(teamKey, index, def) {
  const team = TEAMS[teamKey];
  const home = FORMATION[index];
  // The Herons' formation mirrors across the pitch: they defend the right goal.
  const homeX = team.attack === 1
    ? PITCH.left + home.x * (PITCH.right - PITCH.left)
    : PITCH.right - home.x * (PITCH.right - PITCH.left);
  const homeY = PITCH.top + home.y * (PITCH.bottom - PITCH.top);
  return {
    team: teamKey,
    index,
    name: def.name,
    number: def.number,
    role: def.role,
    x: homeX,
    y: homeY,
    homeX,
    homeY,
    vx: 0,
    vy: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    shield: 0, // seconds after winning the ball during which nobody can tackle
    faceAngle: team.attack === 1 ? 0 : Math.PI,
    moving: false,
  };
}

export function createWorld(seed = 7) {
  const random = makeRandom(seed);
  const players = [];
  for (const teamKey of ['foxes', 'herons']) {
    TEAMS[teamKey].players.forEach((def, index) => players.push(makePlayer(teamKey, index, def)));
  }

  const world = {
    seed,
    players,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'foxes', loose: true },
    phase: 'title', // title | kickoff | play | goal | fulltime
    phaseTimer: 0,
    clock: MATCH_SECONDS,
    score: { foxes: 0, herons: 0 },
    controlled: 4, // Ash, the Foxes' number 9, is yours
    excitement: 0.15,
    banner: null, // { text, sub, team, timer }
    lastScorer: null,
    goalLog: [],
    events: [], // short text log the HUD can show
    time: 0,
    shots: { foxes: 0, herons: 0 },
    passes: { foxes: 0, herons: 0 },
    random,
  };

  function centerSpot() {
    return { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };
  }

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.shield = 0;
    }
    // The kick-off team lines up around the centre spot.
    const spot = centerSpot();
    const taker = players.find((p) => p.team === kickoffTeam && p.role === 'forward');
    const support = players.find((p) => p.team === kickoffTeam && p.role === 'midfield');
    if (taker) { taker.x = spot.x - 22 * TEAMS[kickoffTeam].attack; taker.y = spot.y; }
    if (support) { support.x = spot.x - 60 * TEAMS[kickoffTeam].attack; support.y = spot.y + 34; }
    world.ball.x = spot.x;
    world.ball.y = spot.y;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    world.ball.owner = taker ?? null;
    world.ball.lastTouch = kickoffTeam;
    world.ball.loose = false;
    world.controlled = players.indexOf(taker ?? players[4]);
  }

  function setBanner(text, sub, team, seconds) {
    world.banner = { text, sub, team, timer: seconds };
  }

  function log(text) {
    world.events.push(text);
    if (world.events.length > 5) world.events.shift();
  }

  function kickoff(team) {
    resetPositions(team);
    world.phase = 'kickoff';
    world.phaseTimer = 1.4;
    setBanner('KICK OFF', `${TEAMS[team].name} to start`, team, 1.4);
  }

  function startMatch() {
    world.score = { foxes: 0, herons: 0 };
    world.clock = MATCH_SECONDS;
    world.goalLog = [];
    world.events = [];
    world.shots = { foxes: 0, herons: 0 };
    world.passes = { foxes: 0, herons: 0 };
    kickoff('foxes');
    log('The Meadow Cup is under way.');
  }

  function goalScored(team) {
    world.score[team] += 1;
    const scorer = world.ball.lastTouchPlayer && world.ball.lastTouchPlayer.team === team
      ? world.ball.lastTouchPlayer
      : players.find((p) => p.team === team && p.role !== 'keeper');
    world.lastScorer = scorer ? scorer.name : TEAMS[team].name;
    world.goalLog.push({ team, at: MATCH_SECONDS - world.clock, scorer: world.lastScorer });
    world.phase = 'goal';
    world.phaseTimer = 3.0;
    world.excitement = 1;
    setBanner('GOAL!', `${TEAMS[team].name} — ${world.lastScorer} finds the net`, team, 3.0);
    log(`GOAL ${TEAMS[team].short} ${world.score.foxes}–${world.score.herons}`);
  }

  function fullTime() {
    world.phase = 'fulltime';
    world.phaseTimer = 0;
    const { foxes, herons } = world.score;
    const winner = foxes === herons ? null : foxes > herons ? 'foxes' : 'herons';
    setBanner(
      'FULL TIME',
      winner ? `${TEAMS[winner].name} take the Meadow Cup` : 'All square after two minutes',
      winner,
      0,
    );
    log('Full time.');
  }

  function restartAfterGoal(concededTeam) {
    kickoff(concededTeam);
  }

  function giveThrowIn(team, x, y) {
    const taker = nearestPlayer(team, x, y, (p) => p.role !== 'keeper');
    world.ball.x = clamp(x, PITCH.left + 4, PITCH.right - 4);
    world.ball.y = clamp(y, PITCH.top + 4, PITCH.bottom - 4);
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    if (taker) {
      taker.x = world.ball.x;
      taker.y = world.ball.y + (world.ball.y < (PITCH.top + PITCH.bottom) / 2 ? 24 : -24);
      world.ball.owner = taker;
      world.ball.loose = false;
    }
    world.ball.lastTouch = team;
    setBanner('THROW-IN', `${TEAMS[team].name} to restart`, team, 1.2);
    log(`Throw-in ${TEAMS[team].short}.`);
  }

  function giveGoalKick(team, side) {
    const keeper = players.find((p) => p.team === team && p.role === 'keeper');
    const gx = side === 'left' ? PITCH.left + 70 : PITCH.right - 70;
    world.ball.x = gx;
    world.ball.y = (PITCH.top + PITCH.bottom) / 2;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    if (keeper) {
      keeper.x = gx;
      keeper.y = world.ball.y;
      world.ball.owner = keeper;
      world.ball.loose = false;
    }
    world.ball.lastTouch = team;
    setBanner('GOAL KICK', `${TEAMS[team].name} to restart`, team, 1.2);
    log(`Goal kick ${TEAMS[team].short}.`);
  }

  function giveCorner(team, cornerX, cornerY) {
    const taker = nearestPlayer(team, cornerX, cornerY, (p) => p.role !== 'keeper');
    world.ball.x = cornerX;
    world.ball.y = cornerY;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;
    if (taker) {
      taker.x = cornerX + (cornerX < (PITCH.left + PITCH.right) / 2 ? 26 : -26);
      taker.y = cornerY + (cornerY < (PITCH.top + PITCH.bottom) / 2 ? 26 : -26);
      world.ball.owner = taker;
      world.ball.loose = false;
    }
    world.ball.lastTouch = team;
    setBanner('CORNER', `${TEAMS[team].name} swing it in`, team, 1.4);
    log(`Corner ${TEAMS[team].short}.`);
  }

  function nearestPlayer(team, x, y, filter) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (filter && !filter(p)) continue;
      const d = distance(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function nearestOpponentOf(team, x, y) {
    return nearestPlayer(team === 'foxes' ? 'herons' : 'foxes', x, y);
  }

  function movePlayer(p, tx, ty, dt, sprint) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      p.vx = lerp(p.vx, 0, Math.min(1, dt * 10));
      p.vy = lerp(p.vy, 0, Math.min(1, dt * 10));
      p.moving = false;
      return;
    }
    const wantSprint = sprint && p.stamina > 1;
    const top = (wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (p.stamina <= 1 ? PLAYER.tiredSpeed : 1);
    const targetVx = (dx / dist) * top;
    const targetVy = (dy / dist) * top;
    const k = Math.min(1, (PLAYER.accel / top) * dt);
    p.vx = lerp(p.vx, targetVx, k);
    p.vy = lerp(p.vy, targetVy, k);
    p.faceAngle = Math.atan2(p.vy, p.vx);
    p.moving = true;
    p.sprinting = wantSprint;
    if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }

  function integratePlayer(p, dt) {
    p.x = clamp(p.x + p.vx * dt, PITCH.left - 4, PITCH.right + 4);
    p.y = clamp(p.y + p.vy * dt, PITCH.top - 4, PITCH.bottom + 4);
    if (p.shield > 0) p.shield -= dt;
  }

  function ballOwner() {
    return world.ball.owner;
  }

  function passBall(from, targetX, targetY) {
    const b = world.ball;
    const angle = angleTo(from.x, from.y, targetX, targetY);
    const dist = distance(from.x, from.y, targetX, targetY);
    const speed = Math.min(BALL.passSpeed, 300 + dist * 0.9);
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.vz = 0;
    b.owner = null;
    b.loose = true;
    b.lastTouch = from.team;
    b.lastTouchPlayer = from;
    world.passes[from.team] += 1;
  }

  function choosePassTarget(from, aimX, aimY) {
    // Score each teammate: ahead of the play, open, and in the aimed direction.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== from.team || mate === from) continue;
      const d = distance(from.x, from.y, mate.x, mate.y);
      if (d < 30) continue;
      const angle = angleTo(from.x, from.y, mate.x, mate.y);
      const aimAngle = aimX === null ? from.faceAngle : angleTo(from.x, from.y, aimX, aimY);
      let diff = Math.abs(angle - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const forward = (mate.x - from.x) * TEAMS[from.team].attack;
      const nearestFoe = nearestOpponentOf(from.team, mate.x, mate.y);
      const openness = nearestFoe ? distance(mate.x, mate.y, nearestFoe.x, nearestFoe.y) : 120;
      const score = -diff * 140 + forward * 0.55 + Math.min(openness, 160) * 0.5 - d * 0.12;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  function shootBall(from, power) {
    const b = world.ball;
    const gx = goalCenterX(from.team);
    const gy = (PITCH.top + PITCH.bottom) / 2 + (from.y - (PITCH.top + PITCH.bottom) / 2) * 0.28;
    const angle = angleTo(from.x, from.y, gx, gy);
    const speed = lerp(BALL.shotMin, BALL.shotMax, clamp(power, 0, 1));
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    // A shot rises: the higher the power, the more lift, so it reads at speed.
    b.vz = 260 + power * 420;
    b.z = 2;
    b.owner = null;
    b.loose = true;
    b.lastTouch = from.team;
    b.lastTouchPlayer = from;
    world.shots[from.team] += 1;
  }

  function tryTackle(defender) {
    const owner = world.ball.owner;
    if (!owner || owner.team === defender.team || owner.shield > 0) return;
    if (distance(defender.x, defender.y, world.ball.x, world.ball.y) < PLAYER.tackleReach) {
      // A clean tackle knocks the ball loose toward the defender's goal.
      const angle = angleTo(owner.x, owner.y, defender.x, defender.y) + (random() - 0.5) * 0.8;
      world.ball.vx = Math.cos(angle) * 260;
      world.ball.vy = Math.sin(angle) * 260;
      world.ball.vz = 60;
      world.ball.owner = null;
      world.ball.loose = true;
      world.ball.lastTouch = defender.team;
      log(`${defender.name} wins it back.`);
    }
  }

  function checkGoalAndBounds() {
    const b = world.ball;
    const midY = (PITCH.top + PITCH.bottom) / 2;
    // Goals live on the left and right lines.
    if (b.x < PITCH.left - 2 && Math.abs(b.y - midY) < PITCH.goalHalf && b.z < PITCH.crossbar) {
      goalScored('herons');
      return 'goal';
    }
    if (b.x > PITCH.right + 2 && Math.abs(b.y - midY) < PITCH.goalHalf && b.z < PITCH.crossbar) {
      goalScored('foxes');
      return 'goal';
    }
    // Past the goal line but wide of the mouth: goal kick or corner.
    if (b.x < PITCH.left - 2 || b.x > PITCH.right + 2) {
      const attackingLeft = b.x < PITCH.left - 2;
      const attackers = attackingLeft ? 'herons' : 'foxes';
      const defenders = attackingLeft ? 'foxes' : 'herons';
      if (b.lastTouch === attackers) giveGoalKick(defenders, attackingLeft ? 'left' : 'right');
      else giveCorner(attackers, attackingLeft ? PITCH.left + 6 : PITCH.right - 6, b.y < midY ? PITCH.top + 6 : PITCH.bottom - 6);
      return 'restart';
    }
    // Over a touchline: a throw-in to the other side.
    if (b.y < PITCH.top - 2 || b.y > PITCH.bottom - 2) {
      const other = b.lastTouch === 'foxes' ? 'herons' : 'foxes';
      giveThrowIn(other, b.x, b.y < PITCH.top ? PITCH.top : PITCH.bottom);
      return 'restart';
    }
    return null;
  }

  function stepBall(dt) {
    const b = world.ball;
    if (b.owner) {
      // The ball rides at its owner's feet, just ahead of where they face.
      const ox = b.owner.x + Math.cos(b.owner.faceAngle) * 20;
      const oy = b.owner.y + Math.sin(b.owner.faceAngle) * 20;
      b.x = ox;
      b.y = oy;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      return;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z > 0) b.vz -= BALL.gravity * dt;
    if (b.z <= 0) { b.z = 0; b.vz = 0; }
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 0) {
      const next = Math.max(0, speed - BALL.friction * speed * dt - 14 * dt);
      b.vx = (b.vx / speed) * next;
      b.vy = (b.vy / speed) * next;
      if (next < BALL.stopSpeed) { b.vx = 0; b.vy = 0; }
    }
    // The posts: two small circles at each mouth that knock the ball away.
    const midY = (PITCH.top + PITCH.bottom) / 2;
    for (const gx of [PITCH.left, PITCH.right]) {
      for (const gy of [midY - PITCH.goalHalf, midY + PITCH.goalHalf]) {
        const d = distance(b.x, b.y, gx, gy);
        if (d < BALL.radius + 5 && b.z < PITCH.crossbar) {
          const a = angleTo(gx, gy, b.x, b.y);
          b.x = gx + Math.cos(a) * (BALL.radius + 6);
          b.y = gy + Math.sin(a) * (BALL.radius + 6);
          const sp = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(a) * Math.max(sp * 0.55, 120);
          b.vy = Math.sin(a) * Math.max(sp * 0.55, 120);
          world.postHit = true;
        }
      }
    }
  }

  function claimLooseBall() {
    const b = world.ball;
    if (b.owner || !b.loose) return;
    const speed = Math.hypot(b.vx, b.vy);
    for (const p of players) {
      if (distance(p.x, p.y, b.x, b.y) < PLAYER.kickReach && (speed < 430 || p.role === 'keeper')) {
        b.owner = p;
        b.loose = false;
        b.lastTouch = p.team;
        b.lastTouchPlayer = p;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.z = 0;
        p.shield = 0.35;
        world.passTarget = null;
        if (p.team === 'foxes') world.controlled = players.indexOf(p);
        return;
      }
    }
  }

  // --- The brains -----------------------------------------------------------
  function keeperTarget(p) {
    const b = world.ball;
    const gx = ownGoalCenterX(p.team);
    const midY = (PITCH.top + PITCH.bottom) / 2;
    const ballNear = distance(b.x, b.y, gx, midY) < 300;
    if (!b.owner && b.loose && ballNear && Math.hypot(b.vx, b.vy) < 500) {
      return { x: b.x, y: b.y, sprint: true }; // rush a loose ball in the box
    }
    const t = clamp((b.y - midY) / (PITCH.goalHalf * 2.4), -1, 1);
    const x = gx + (p.team === 'foxes' ? 14 : -14);
    return { x, y: midY + t * PITCH.goalHalf * 0.8, sprint: false };
  }

  function outfieldTarget(p) {
    const b = world.ball;
    const owner = b.owner;
    const myGoalX = ownGoalCenterX(p.team);
    const attackX = goalCenterX(p.team);
    // Shape: home position, shifted toward the ball like a real team shape.
    const shiftX = (b.x - (PITCH.left + PITCH.right) / 2) * 0.28;
    const shiftY = (b.y - (PITCH.top + PITCH.bottom) / 2) * 0.28;
    let tx = clamp(p.homeX + shiftX * (p.team === 'foxes' ? 1 : -1) * 0.4 + shiftX * 0.3, PITCH.left + 20, PITCH.right - 20);
    let ty = clamp(p.homeY + shiftY, PITCH.top + 20, PITCH.bottom - 20);
    let sprint = false;

    if (!owner && b.loose) {
      // The nearest outfield player of each side chases a loose ball.
      const nearest = nearestPlayer(p.team, b.x, b.y, (q) => q.role !== 'keeper');
      if (nearest === p) {
        tx = b.x + b.vx * 0.15;
        ty = b.y + b.vy * 0.15;
        sprint = true;
      }
      return { x: tx, y: ty, sprint };
    }

    if (owner && owner.team === p.team) {
      // We have it: offer a passing lane, spread wide and push forward.
      const isReceiver = world.passTarget === p;
      if (isReceiver) {
        tx = b.x + (attackX - b.x) * 0.35;
        ty = clamp(b.y + (p.homeY - b.y) * 0.5, PITCH.top + 30, PITCH.bottom - 30);
        sprint = true;
        return { x: tx, y: ty, sprint };
      }
      const forward = (attackX - b.x) * 0.25;
      tx = clamp(p.homeX + forward + shiftX * 0.3, PITCH.left + 20, PITCH.right - 20);
      ty = clamp(p.homeY + shiftY, PITCH.top + 20, PITCH.bottom - 20);
      return { x: tx, y: ty, sprint: false };
    }

    if (owner) {
      // They have it: the nearest player presses, the rest drop goal-side.
      const nearest = nearestPlayer(p.team, b.x, b.y, (q) => q.role !== 'keeper');
      if (nearest === p) {
        tx = b.x;
        ty = b.y;
        sprint = true;
      } else {
        tx = lerp(p.homeX, myGoalX, 0.18) + shiftX * 0.2;
        ty = clamp(p.homeY + shiftY * 0.6, PITCH.top + 20, PITCH.bottom - 20);
      }
      return { x: tx, y: ty, sprint };
    }
    return { x: tx, y: ty, sprint };
  }

  function carrierBrain(p, dt) {
    // An AI carrier dribbles upfield, passes when pressed, shoots in range.
    const b = world.ball;
    const gx = goalCenterX(p.team);
    const gy = (PITCH.top + PITCH.bottom) / 2;
    const distGoal = distance(p.x, p.y, gx, gy);
    const foe = nearestOpponentOf(p.team, p.x, p.y);
    const pressed = foe && distance(p.x, p.y, foe.x, foe.y) < 55;
    p.carrierTimer = (p.carrierTimer ?? 0) + dt;
    if (distGoal < 250 && p.carrierTimer > 0.5) {
      shootBall(p, 0.55 + random() * 0.4);
      p.carrierTimer = 0;
      return;
    }
    if (pressed && p.carrierTimer > 0.4 && random() < 0.6) {
      const mate = choosePassTarget(p, null, null);
      if (mate) {
        world.passTarget = mate;
        passBall(p, mate.x + (mate.x - p.x) * 0.1, mate.y + (mate.y - p.y) * 0.1);
        p.carrierTimer = 0;
        return;
      }
    }
    // Dribble: toward goal, steering around the nearest defender.
    let tx = gx;
    let ty = gy + (p.y - gy) * 0.4;
    if (foe && distance(p.x, p.y, foe.x, foe.y) < 90) {
      ty += foe.y > p.y ? -70 : 70;
    }
    movePlayer(p, tx, ty, dt, distGoal > 300);
  }

  function stepPlayers(dt, input, autopilot) {
    const owner = world.ball.owner;
    for (const p of players) {
      if (p === players[world.controlled] && !autopilot && world.phase === 'play') {
        // The human player: WASD/arrows, Shift to sprint.
        const mag = Math.hypot(input.moveX, input.moveY);
        if (mag > 0) {
          const nx = input.moveX / (mag || 1);
          const ny = input.moveY / (mag || 1);
          movePlayer(p, p.x + nx * 100, p.y + ny * 100, dt, input.sprint);
        } else {
          p.vx = lerp(p.vx, 0, Math.min(1, dt * 10));
          p.vy = lerp(p.vy, 0, Math.min(1, dt * 10));
          p.moving = false;
          p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
        }
        continue;
      }
      if (owner === p && p.team === 'herons') {
        carrierBrain(p, dt);
        continue;
      }
      if (owner === p && p.team === 'foxes' && autopilot) {
        carrierBrain(p, dt);
        continue;
      }
      const target = p.role === 'keeper' ? keeperTarget(p) : outfieldTarget(p);
      movePlayer(p, target.x, target.y, dt, target.sprint);
    }
    for (const p of players) integratePlayer(p, dt);
    // Tackles happen after everyone has moved.
    for (const p of players) tryTackle(p);
  }

  function stepHumanActions(input) {
    const me = players[world.controlled];
    if (!me || world.phase !== 'play') return;
    const owner = world.ball.owner;
    if (owner === me) {
      if (input.passPressed) {
        const mate = input.passTarget
          ? choosePassTarget(me, input.passTarget.x, input.passTarget.y)
          : choosePassTarget(me, null, null);
        if (mate) {
          world.passTarget = mate;
          const leadX = input.passTarget ? input.passTarget.x : mate.x;
          const leadY = input.passTarget ? input.passTarget.y : mate.y;
          passBall(me, leadX, leadY);
        }
      } else if (input.shootReleased) {
        const power = 0.35 + 0.65 * clamp(input.shootPower ?? 0.6, 0, 1);
        shootBall(me, power);
      }
    }
  }

  function step(dt, input = IDLE, autopilot = false) {
    world.time += dt;
    if (world.banner && world.banner.timer > 0) {
      world.banner.timer -= dt;
      if (world.banner.timer <= 0 && world.phase !== 'fulltime') world.banner = null;
    }
    world.excitement = Math.max(0.12, world.excitement - CROWD.excitementDecay * dt);

    if (world.phase === 'title') return;
    if (world.phase === 'kickoff') {
      world.phaseTimer -= dt;
      if (world.phaseTimer <= 0) {
        world.phase = 'play';
        world.banner = null;
      }
      return;
    }
    if (world.phase === 'goal') {
      world.phaseTimer -= dt;
      stepBall(dt);
      if (world.phaseTimer <= 0) {
        const conceded = world.goalLog.length ? world.goalLog[world.goalLog.length - 1].team : 'foxes';
        restartAfterGoal(conceded === 'foxes' ? 'herons' : 'foxes');
      }
      return;
    }
    if (world.phase === 'fulltime') return;

    // Play: the clock runs, the players move, the ball rolls.
    world.clock = Math.max(0, world.clock - dt);
    if (world.clock <= 0) {
      fullTime();
      return;
    }
    stepHumanActions(input);
    stepPlayers(dt, input, autopilot);
    stepBall(dt);
    claimLooseBall();
    const outcome = checkGoalAndBounds();
    if (outcome === 'goal') world.postHit = false;
    // The controlled Fox is the one nearest the ball when the Foxes chase it.
    if (!world.ball.owner || world.ball.owner.team === 'herons') {
      const nearest = nearestPlayer('foxes', world.ball.x, world.ball.y, (p) => p.role !== 'keeper');
      if (nearest && world.ball.owner !== players[world.controlled]) {
        world.controlled = players.indexOf(nearest);
      }
    }
  }

  // --- Autopilot: drives the human's Fox like a decent amateur, so staged
  // screenshots and unattended demos play a real match. ----------------------
  function autopilotInput() {
    const me = players[world.controlled];
    const b = world.ball;
    const input = { moveX: 0, moveY: 0, sprint: false, shootHeld: 0, shootReleased: false, passPressed: false, passTarget: null };
    if (!me || world.phase !== 'play') return input;
    const gx = goalCenterX('foxes');
    const gy = (PITCH.top + PITCH.bottom) / 2;
    if (b.owner === me) {
      const distGoal = distance(me.x, me.y, gx, gy);
      const foe = nearestOpponentOf('foxes', me.x, me.y);
      if (distGoal < 240) {
        input.shootReleased = true;
        return input;
      }
      if (foe && distance(me.x, me.y, foe.x, foe.y) < 55 && random() < 0.5) {
        input.passPressed = true;
        return input;
      }
      const dx = gx - me.x;
      const dy = gy - me.y + (me.y > gy ? -40 : 40);
      const mag = Math.hypot(dx, dy) || 1;
      input.moveX = dx / mag;
      input.moveY = dy / mag;
      input.sprint = distGoal > 320;
      return input;
    }
    const tx = b.x - me.x;
    const ty = b.y - me.y;
    const mag = Math.hypot(tx, ty) || 1;
    input.moveX = tx / mag;
    input.moveY = ty / mag;
    input.sprint = true;
    return input;
  }

  world.reset = () => {
    world.phase = 'title';
    world.clock = MATCH_SECONDS;
    world.score = { foxes: 0, herons: 0 };
    world.excitement = 0.15;
    world.banner = null;
    world.goalLog = [];
    world.events = [];
    world.passTarget = null;
    resetPositions('foxes');
  };
  world.startMatch = startMatch;
  world.kickoff = kickoff;
  world.step = step;
  world.autopilotInput = autopilotInput;
  world.centerSpot = centerSpot;
  world.nearestPlayer = nearestPlayer;
  world.goalCenterX = goalCenterX;
  world.ownGoalCenterX = ownGoalCenterX;

  world.reset();
  return world;
}
