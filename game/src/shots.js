// The screenshot scenes behind ?shot=title|play|goal|fulltime. Each one runs the
// real match forward with the autopilot driving your Fox, so every frame is what
// the game really looks like, and the same seed always gives the same frame:
// the title over the lined-up teams, a mid-match move, a goal celebration with
// the crowd on its feet, and the full-time sheet.
import { STEP } from './config.js';

function runSeconds(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, world.autopilotInput(), true);
  }
}

/** Stage `world` for the named scene. Returns the phase the shot shows. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    return 'title';
  }
  if (name === 'play') {
    world.startMatch();
    // Into the second half of the first minute: the Foxes building an attack.
    runSeconds(world, 42);
    return 'play';
  }
  if (name === 'goal') {
    world.startMatch();
    // Play until somebody scores, then freeze mid-celebration.
    let guard = 0;
    while (world.phase !== 'goal' && guard < 60 * 115) {
      world.step(STEP, world.autopilotInput(), true);
      guard += 1;
    }
    if (world.phase !== 'goal') {
      // No goal came in two minutes of autopilot: force the moment by walking
      // the ball over the line with the Foxes' forward, so the shot still shows
      // a real celebration rather than an empty pitch.
      const scorer = world.players[4];
      world.ball.owner = null;
      world.ball.loose = true;
      world.ball.x = 1080;
      world.ball.y = 360;
      world.ball.vx = 500;
      world.ball.vy = 0;
      world.ball.lastTouch = 'foxes';
      world.ball.lastTouchPlayer = scorer;
      world.phase = 'play';
      world.clock = 60;
      let g2 = 0;
      while (world.phase !== 'goal' && g2 < 60 * 3) {
        world.step(STEP, world.autopilotInput(), true);
        g2 += 1;
      }
    }
    // Halfway through the celebration: banner up, confetti falling, crowd up.
    world.phaseTimer = Math.min(world.phaseTimer, 1.6);
    return 'goal';
  }
  if (name === 'fulltime') {
    world.startMatch();
    runSeconds(world, 55);
    // Jump the clock to the last seconds, then play to the whistle.
    world.clock = 4;
    let guard = 0;
    while (world.phase !== 'fulltime' && guard < 60 * 10) {
      world.step(STEP, world.autopilotInput(), true);
      guard += 1;
    }
    return 'fulltime';
  }
  return world.phase;
}
