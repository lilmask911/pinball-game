// Input: keyboard flippers and plunger, plus mouse / touch.
// Left flipper: Z, ArrowLeft, or the left half of the table.
// Right flipper: M, ArrowRight, or the right half of the table.
// Plunger: hold Space (or hold the mouse on the plunger) to charge, release
// to launch. Enter / click starts the game and restarts after game over.
export const ACTION_LEFT = 1;
export const ACTION_RIGHT = 2;
export const ACTION_LAUNCH = 4;
export const ACTION_START = 8;
export const ACTION_MUTE = 16;

export function createInput(canvas) {
  const keys = new Set();
  let mouseLeft = false;
  let mouseRight = false;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;

  function key(e) {
    return e.code;
  }

  function onKeyDown(e) {
    if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(key(e));
  }
  function onKeyUp(e) {
    keys.delete(key(e));
  }
  function onBlur() {
    keys.clear();
    mouseLeft = false;
    mouseRight = false;
    mouseDown = false;
  }
  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
    mouseDown = true;
    if (mouseX < rect.width / 2) mouseLeft = true;
    else mouseRight = true;
  }
  function onPointerUp() {
    mouseDown = false;
    mouseLeft = false;
    mouseRight = false;
  }
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);

  // For the play-test driver and the screenshot autopilot.
  function press(code) {
    keys.add(code);
  }
  function release(code) {
    keys.delete(code);
  }

  return {
    /** Bitmask of the actions held right now. */
    actions() {
      let a = 0;
      if (keys.has('KeyZ') || keys.has('ArrowLeft') || mouseLeft) a |= ACTION_LEFT;
      if (keys.has('KeyM') || keys.has('ArrowRight') || mouseRight) a |= ACTION_RIGHT;
      if (keys.has('Space') || mouseDown) a |= ACTION_LAUNCH;
      if (keys.has('Enter')) a |= ACTION_START;
      if (keys.has('KeyQ')) a |= ACTION_MUTE;
      return a;
    },
    /** True on the frame the key went down (edge trigger). */
    pressed(code) {
      return keys.has(code);
    },
    press,
    release,
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
  };
}
