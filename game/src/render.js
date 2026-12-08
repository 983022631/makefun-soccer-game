// Meadow Cup's look: a striped meadow pitch, two goals with nets, a crowd that
// jumps when the ball crosses the line, and a scoreboard that never leaves the
// top of the screen. Everything is drawn with canvas paths — no images.
import { CROWD, PITCH, TEAMS, VIEW } from './config.js';
import { clamp, lerp } from './random.js';

const MID_X = (PITCH.left + PITCH.right) / 2;
const MID_Y = (PITCH.top + PITCH.bottom) / 2;
const PITCH_W = PITCH.right - PITCH.left;
const PITCH_H = PITCH.bottom - PITCH.top;

// The crowd is seeded once per page load, so the stands look the same in every
// staged screenshot of a scene.
const CROWD_DOTS = [];
{
  let s = 1234567;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const palette = ['#fca5a5', '#fcd34d', '#93c5fd', '#86efac', '#f9a8d4', '#e7e5e4', '#fdba74'];
  for (const side of ['top', 'bottom', 'left', 'right']) {
    for (let i = 0; i < 260; i += 1) {
      let x = 0;
      let y = 0;
      if (side === 'top') { x = 40 + rnd() * (VIEW.width - 80); y = 44 + rnd() * 34; }
      if (side === 'bottom') { x = 40 + rnd() * (VIEW.width - 80); y = VIEW.height - 78 + rnd() * 34; }
      if (side === 'left') { x = 26 + rnd() * 34; y = 110 + rnd() * (VIEW.height - 220); }
      if (side === 'right') { x = VIEW.width - 60 + rnd() * 34; y = 110 + rnd() * (VIEW.height - 220); }
      CROWD_DOTS.push({ x, y, color: palette[Math.floor(rnd() * palette.length)], phase: rnd() * Math.PI * 2, size: 2.4 + rnd() * 2.2 });
    }
  }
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

function drawCrowd(ctx, world) {
  ctx.fillStyle = '#1e3a2f';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const jump = world.excitement * CROWD.jumpHeight;
  for (const dot of CROWD_DOTS) {
    const lift = Math.abs(Math.sin(world.time * 6 + dot.phase)) * jump;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // The stand boards carry the match name, so the screenshots name the game.
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('M E A D O W   C U P', MID_X, 30);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  // Sits above the hint bar the play screen draws along the bottom edge.
  ctx.fillText('Amber Foxes  ·  Teal Herons  ·  a two-minute friendly under the floodlights', MID_X, VIEW.height - 38);
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 11; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#378f45';
    ctx.fillRect(PITCH.left + (i * PITCH_W) / 11, PITCH.top, PITCH_W / 11 + 1, PITCH_H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH_W, PITCH_H);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(MID_X, PITCH.top);
  ctx.lineTo(MID_X, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(MID_X, MID_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.left : PITCH.right;
    const dir = side === -1 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 148), MID_Y - 138, 148, 276);
    ctx.strokeRect(Math.min(gx, gx + dir * 58), MID_Y - 76, 58, 152);
    ctx.beginPath();
    ctx.arc(gx + dir * 108, MID_Y, 66, side === -1 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1, side === -1 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.top, PITCH.bottom]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Penalty spots.
  ctx.beginPath();
  ctx.arc(PITCH.left + 104, MID_Y, 3.5, 0, Math.PI * 2);
  ctx.arc(PITCH.right - 104, MID_Y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.left : PITCH.right;
    const x0 = side === -1 ? gx - PITCH.goalDepth : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, MID_Y - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = MID_Y - PITCH.goalHalf + (i * PITCH.goalHalf * 2) / 4;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + PITCH.goalDepth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i += 1) {
      const x = x0 + (i * PITCH.goalDepth) / 3;
      ctx.beginPath();
      ctx.moveTo(x, MID_Y - PITCH.goalHalf);
      ctx.lineTo(x, MID_Y + PITCH.goalHalf);
      ctx.stroke();
    }
    // Frame.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gx, MID_Y - PITCH.goalHalf);
    ctx.lineTo(x0 + (side === -1 ? 0 : PITCH.goalDepth), MID_Y - PITCH.goalHalf);
    ctx.moveTo(gx, MID_Y + PITCH.goalHalf);
    ctx.lineTo(x0 + (side === -1 ? 0 : PITCH.goalDepth), MID_Y + PITCH.goalHalf);
    ctx.moveTo(gx, MID_Y - PITCH.goalHalf);
    ctx.lineTo(gx, MID_Y + PITCH.goalHalf);
    ctx.stroke();
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const lift = b.z * 0.35;
  const scale = 1 + b.z / 220;
  // Shadow stays on the turf; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 6, 9 * scale, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = b.x;
  const by = b.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 9 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Pentagon patches, so the ball reads even at speed.
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(bx, by, 3 * scale, 0, Math.PI * 2);
  ctx.fill();
  for (const a of [0.5, 1.9, 3.3, 4.7, 5.9]) {
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * 6.4 * scale, by + Math.sin(a) * 6.4 * scale, 1.6 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Speed streak when the ball flies.
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - (b.vx / speed) * 26, by - (b.vy / speed) * 26);
    ctx.lineTo(bx - (b.vx / speed) * 8, by - (b.vy / speed) * 8);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, p, index) {
  const team = TEAMS[p.team];
  const isControlled = index === world.controlled && world.phase === 'play';
  // Selection ring and facing tick for the player you control.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', p.x, p.y - 30);
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 11, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Kit: shirt circle, trim ring, number.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.team === 'foxes' ? '#431407' : '#042f2e';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  ctx.textBaseline = 'alphabetic';
  // Keeper gloves: a white dot; sprinters lean into a short motion line.
  if (p.role === 'keeper') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x - 10, p.y + 8, 3, 0, Math.PI * 2);
    ctx.arc(p.x + 10, p.y + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.moving) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(p.faceAngle) * 18, p.y - Math.sin(p.faceAngle) * 18);
    ctx.lineTo(p.x - Math.cos(p.faceAngle) * 12, p.y - Math.sin(p.faceAngle) * 12);
    ctx.stroke();
  }
  // Name tag for the controlled player and the ball carrier.
  if (isControlled || world.ball.owner === p) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = p.name;
    const w = ctx.measureText(label).width + 12;
    roundRect(ctx, p.x - w / 2, p.y + 20, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(label, p.x, p.y + 32);
  }
}

function drawConfetti(ctx, world) {
  if (world.phase !== 'goal') return;
  const t = 3.0 - world.phaseTimer;
  for (let i = 0; i < 90; i += 1) {
    const seed = i * 137.5;
    const x = (seed * 7.3) % VIEW.width;
    const y = ((seed * 3.1) % 240) + t * 260;
    const colors = ['#f59e0b', '#14b8a6', '#f8fafc', '#facc15'];
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y % (VIEW.height + 40) - 20, 6, 4);
  }
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawScoreboard(ctx, world) {
  const w = 460;
  const x = (VIEW.width - w) / 2;
  const y = 44;
  ctx.fillStyle = 'rgba(2,20,12,0.82)';
  roundRect(ctx, x, y, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.foxes.shirt;
  ctx.fillText('FOX', x + 66, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.score.foxes}  –  ${world.score.herons}`, x + w / 2, y + 24);
  ctx.fillStyle = TEAMS.herons.shirt;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('HER', x + w - 66, y + 24);
  // The clock sits in its own chip, right of the score.
  ctx.fillStyle = world.clock <= 15 && world.phase === 'play' ? '#ef4444' : '#0f172a';
  roundRect(ctx, x + w + 10, y, 76, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, monospace';
  ctx.fillText(formatClock(world.clock), x + w + 48, y + 24);
  ctx.textBaseline = 'alphabetic';
  // Stamina bar for the player you control, under the scoreboard.
  const me = world.players[world.controlled];
  if (me && world.phase === 'play') {
    const bw = 180;
    const bx = (VIEW.width - bw) / 2;
    const by = y + 54;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, bx - 2, by - 2, bw + 4, 12, 6);
    ctx.fill();
    ctx.fillStyle = me.stamina > 25 ? '#4ade80' : '#facc15';
    const sw = (bw * me.stamina) / 100;
    if (sw > 0) {
      roundRect(ctx, bx, by, sw, 8, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('STAMINA — hold Shift to sprint', bx + bw / 2, by + 24);
  }
}

function drawBanner(ctx, world) {
  const b = world.banner;
  // The full-time screen carries its own heading; the banner would sit on it.
  if (!b || world.phase === 'fulltime') return;
  const alpha = b.timer > 0 ? clamp(b.timer / 0.6, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(2,20,12,0.72)';
  roundRect(ctx, VIEW.width / 2 - 260, 250, 520, 108, 16);
  ctx.fill();
  ctx.fillStyle = b.team ? TEAMS[b.team].shirt : '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(b.text, VIEW.width / 2, 306);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(b.sub ?? '', VIEW.width / 2, 338);
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(2,20,12,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('MEADOW CUP', VIEW.width / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Amber Foxes  vs  Teal Herons  ·  a two-minute friendly', VIEW.width / 2, 296);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('You are Ash, number 9. Move with WASD or arrows — Shift sprints,', VIEW.width / 2, 350);
  ctx.fillText('X passes, hold Space to charge a shot, click the pitch to pass there.', VIEW.width / 2, 376);
  ctx.fillText('Score more than the Herons before the clock runs out.', VIEW.width / 2, 402);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press Enter to kick off', VIEW.width / 2, 460);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Passing, pressing, shooting and stamina reward shaping a move — not chasing the ball.', VIEW.width / 2, 500);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(2,20,12,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const { foxes, herons } = world.score;
  const winner = foxes === herons ? null : foxes > herons ? 'foxes' : 'herons';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 220);
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.foxes.shirt;
  ctx.fillText(`FOX ${foxes}`, VIEW.width / 2 - 170, 300);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('–', VIEW.width / 2, 300);
  ctx.fillStyle = TEAMS.herons.shirt;
  ctx.fillText(`${herons} HER`, VIEW.width / 2 + 170, 300);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(
    winner ? `${TEAMS[winner].name} win the Meadow Cup.` : 'Honours even — a draw under the floodlights.',
    VIEW.width / 2,
    352,
  );
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  const goals = world.goalLog.map((g) => `${TEAMS[g.team].short} ${g.scorer} ${Math.floor(g.at / 60)}:${String(Math.floor(g.at % 60)).padStart(2, '0')}`);
  ctx.fillText(goals.length ? `Goals: ${goals.join('  ·  ')}` : 'No goals — defences on top.', VIEW.width / 2, 392);
  ctx.fillText(`Shots  FOX ${world.shots.foxes} – ${world.shots.herons} HER      Passes  FOX ${world.passes.foxes} – ${world.passes.herons} HER`, VIEW.width / 2, 422);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R for a rematch', VIEW.width / 2, 478);
}

function drawHint(ctx, world) {
  if (world.phase !== 'play' && world.phase !== 'kickoff') return;
  // A dark bar keeps the hint readable over the crowd.
  ctx.fillStyle = 'rgba(2,20,12,0.78)';
  roundRect(ctx, 12, VIEW.height - 30, VIEW.width - 24, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move · Shift sprint · X pass · Space shoot · Click pitch to pass · M mute', 24, VIEW.height - 19);
  ctx.textAlign = 'right';
  const events = world.events.slice(-1).join('   ');
  ctx.fillText(events, VIEW.width - 24, VIEW.height - 19);
  ctx.textBaseline = 'alphabetic';
}

export function drawWorld(ctx, world) {
  drawCrowd(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players furthest up the pitch draw first, so nearer players overlap them.
  const order = [...world.players].map((p, i) => ({ p, i })).sort((a, b) => a.p.y - b.p.y);
  for (const { p, i } of order) drawPlayer(ctx, world, p, i);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  drawBanner(ctx, world);
  drawHint(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
}
