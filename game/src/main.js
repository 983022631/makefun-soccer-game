// Meadow Cup's front door: the loop, the screens, and the staged screenshot
// mode. Play it with `node serve.ts` and http://localhost:8080, or open
// game/index.html through any static server. Add ?shot=title|play|goal|fulltime
// (and ?seed=N) to stage one screenshot scene instead of playing.
import { STEP, VIEW } from './config.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';
import { createSoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const sounds = createSoundBank();
const input = createInput(canvas);
const world = createWorld(seed);

const status = document.getElementById('status');
function announce(text) {
  if (status) status.textContent = text;
}

let lastPhase = world.phase;
let lastScoreFoxes = 0;
let lastScoreHerons = 0;
let postWasHit = false;

function onPhaseChange() {
  if (world.phase === 'play' && lastPhase === 'kickoff') {
    sounds.whistle(false);
    announce('Kick-off. The match is under way.');
  }
  if (world.phase === 'goal' && lastPhase !== 'goal') {
    sounds.horn();
    sounds.cheer();
    announce(`Goal! ${world.score.foxes} to the Foxes, ${world.score.herons} to the Herons.`);
  }
  if (world.phase === 'fulltime' && lastPhase !== 'fulltime') {
    sounds.whistle(true);
    announce(`Full time. Foxes ${world.score.foxes}, Herons ${world.score.herons}.`);
  }
}

function frame(dt) {
  input.poll(dt);
  const state = input.state;
  if (state.mutePressed) {
    const muted = sounds.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  if (world.phase === 'title' && state.enterPressed) {
    sounds.unlock();
    sounds.whistle(false);
    world.startMatch();
    announce('Kick-off. The match is under way.');
  } else if (world.phase === 'fulltime' && state.restartPressed) {
    sounds.unlock();
    world.startMatch();
  } else if (world.phase === 'title' || world.phase === 'fulltime') {
    // Enter/R also restarts from full time; title needs Enter.
    if (world.phase === 'fulltime' && state.enterPressed) {
      sounds.unlock();
      world.startMatch();
    }
  }
  if (world.phase === 'play' || world.phase === 'kickoff' || world.phase === 'goal') {
    sounds.unlock();
  }
  // Sound effects follow what the simulation just did.
  const beforeOwner = world.ball.owner;
  world.step(dt, state, false);
  if (world.ball.owner !== beforeOwner && world.ball.owner && world.phase === 'play') {
    sounds.kick(0.3);
  }
  if (world.postHit && !postWasHit) sounds.post();
  postWasHit = world.postHit;
  if (world.score.foxes !== lastScoreFoxes || world.score.herons !== lastScoreHerons) {
    lastScoreFoxes = world.score.foxes;
    lastScoreHerons = world.score.herons;
  }
  onPhaseChange();
  lastPhase = world.phase;
  input.consume();
  drawWorld(ctx, world);
}

if (shot) {
  // Staged mode: one deterministic scene, drawn once, no loop.
  const shown = stageShot(shot, world);
  drawWorld(ctx, world);
  document.title = `Meadow Cup — ${shown} (seed ${seed})`;
  announce(`Meadow Cup screenshot scene: ${shown}.`);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  function loop(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    while (acc >= STEP) {
      frame(STEP);
      acc -= STEP;
    }
    requestAnimationFrame(loop);
  }
  drawWorld(ctx, world);
  requestAnimationFrame(loop);
}
