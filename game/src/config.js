// Meadow Cup: every number that shapes the match lives here, so tuning the game
// never means hunting through the physics or the renderer.
export const VIEW = { width: 1280, height: 720 };

// The pitch, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = {
  left: 96,
  top: 96,
  right: 1184,
  bottom: 624,
  goalHalf: 76, // half the height of a goal mouth
  goalDepth: 26, // how deep the net sticks out past the line
  crossbar: 30, // a ball higher than this sails over the bar
};

export const MATCH_SECONDS = 120; // a two-minute match
export const STEP = 1 / 60; // fixed simulation step, seconds

export const BALL = {
  radius: 9,
  friction: 0.55, // velocity lost per second while rolling
  stopSpeed: 6,
  maxSpeed: 980,
  passSpeed: 520,
  shotMin: 560,
  shotMax: 940,
  gravity: 1500, // pulls a lifted ball back to the turf
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 215,
  sprintSpeed: 315,
  accel: 1500,
  staminaMax: 100,
  sprintDrain: 26, // per second while sprinting
  staminaRegen: 13, // per second while not sprinting
  tiredSpeed: 0.82, // speed factor when stamina is spent
  kickReach: 30, // how close a player must be to win the ball
  tackleReach: 34,
};

// Two original clubs, invented for this game. The Amber Foxes attack right,
// the Teal Herons attack left.
export const TEAMS = {
  foxes: {
    key: 'foxes',
    name: 'Amber Foxes',
    short: 'FOX',
    shirt: '#f59e0b',
    shorts: '#7c2d12',
    socks: '#fbbf24',
    trim: '#fff7ed',
    attack: 1, // attacks the right-hand goal
    players: [
      { name: 'Moss', number: 1, role: 'keeper' },
      { name: 'Bramble', number: 4, role: 'defender' },
      { name: 'Fern', number: 2, role: 'defender' },
      { name: 'Clover', number: 8, role: 'midfield' },
      { name: 'Ash', number: 9, role: 'forward' },
    ],
  },
  herons: {
    key: 'herons',
    name: 'Teal Herons',
    short: 'HER',
    shirt: '#14b8a6',
    shorts: '#134e4a',
    socks: '#5eead4',
    trim: '#f0fdfa',
    attack: -1, // attacks the left-hand goal
    players: [
      { name: 'Marsh', number: 1, role: 'keeper' },
      { name: 'Reed', number: 5, role: 'defender' },
      { name: 'Alder', number: 3, role: 'defender' },
      { name: 'Wren', number: 7, role: 'midfield' },
      { name: 'Sorrel', number: 10, role: 'forward' },
    ],
  },
};

// Home positions as fractions of the pitch, from each team's own left-to-right
// view (the renderer mirrors the Herons). Keeper, defenders, midfield, forward.
export const FORMATION = [
  { x: 0.06, y: 0.5 },
  { x: 0.24, y: 0.24 },
  { x: 0.24, y: 0.76 },
  { x: 0.48, y: 0.5 },
  { x: 0.68, y: 0.5 },
];

export const CROWD = {
  rows: 3,
  gap: 13,
  excitementDecay: 0.25, // per second after a goal
  jumpHeight: 9,
};
