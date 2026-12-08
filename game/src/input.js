// Keyboard and mouse input. Arrows or WASD move, Shift sprints, X or J passes,
// Space or K shoots (hold to charge), Enter starts, R restarts, M mutes.
// Clicking the pitch passes the ball toward that spot.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    shootHeld: 0,
    shootPower: 0, // charge kept from the release, 0..1
    shootReleased: false,
    passPressed: false,
    passTarget: null, // {x, y} in canvas pixels when the mouse aimed a pass
    enterPressed: false,
    restartPressed: false,
    mutePressed: false,
  };

  let shootWasDown = false;

  function updateMove() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    state.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    state.moveY = (down ? 1 : 0) - (up ? 1 : 0);
    state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyX' || event.code === 'KeyJ') state.passPressed = true;
    if (event.code === 'Enter') state.enterPressed = true;
    if (event.code === 'KeyR') state.restartPressed = true;
    if (event.code === 'KeyM') state.mutePressed = true;
    updateMove();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    updateMove();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    updateMove();
  });

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.passTarget = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    state.passPressed = true;
  });

  return {
    state,
    /** Call once per frame with the frame time: tracks the shoot charge. */
    poll(dt) {
      const shootDown = keys.has('Space') || keys.has('KeyK');
      if (shootDown) {
        state.shootHeld = Math.min(state.shootHeld + dt, 0.7);
      } else if (shootWasDown) {
        state.shootReleased = true;
        state.shootPower = Math.min(state.shootHeld / 0.7, 1);
        state.shootHeld = 0;
      }
      shootWasDown = shootDown;
    },
    /** Clear one-frame presses after the world has read them. */
    consume() {
      state.passPressed = false;
      state.passTarget = null;
      state.shootReleased = false;
      state.shootPower = 0;
      state.enterPressed = false;
      state.restartPressed = false;
      state.mutePressed = false;
    },
  };
}
