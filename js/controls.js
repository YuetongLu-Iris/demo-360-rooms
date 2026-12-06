const directions = new Map([
  ['w', [0, 1]], ['s', [0, -1]], ['a', [-1, 0]], ['d', [1, 0]],
]);
const arrows = new Map([['arrowup', 'w'], ['arrowdown', 's'], ['arrowleft', 'a'], ['arrowright', 'd']]);
const inputKey = event => event.key.toLowerCase();
export const isEditingText = target => Boolean(target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName));

export function installControls(dispatch, getState) {
  const joystick = document.getElementById('move-joystick');
  const knob = document.getElementById('move-knob');
  const look = document.getElementById('look-pad');
  const dot = document.getElementById('look-dot');
  let strafe = 0;
  let forward = 0;
  let yaw = 0;
  let pitch = 0;
  const held = new Set();
  const transform = (node, x, y) => { node.style.transform = `translate(${x}px, ${y}px)`; };

  function capture(element, start, move, end) {
    let id = null;
    function release() {
      if (id === null) return;
      const pointer = id;
      id = null;
      if (element.hasPointerCapture(pointer)) element.releasePointerCapture(pointer);
      element.classList.remove('active');
      end();
    }
    element.addEventListener('pointerdown', event => {
      if (id !== null || event.button !== 0 || !start(event)) return;
      event.preventDefault();
      id = event.pointerId;
      element.setPointerCapture(id);
      element.classList.add('active');
    });
    element.addEventListener('pointermove', event => {
      if (event.pointerId === id) move(event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, event => { if (event.pointerId === id) release(); });
    }
    return { active: () => id !== null, release };
  }

  function setMove(event) {
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * .31;
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    const scale = Math.max(radius, Math.hypot(x, y));
    strafe = x / scale;
    forward = -y / scale;
    transform(knob, strafe * radius, -forward * radius);
    return true;
  }
  const move = capture(joystick, setMove, setMove, () => {
    strafe = forward = 0;
    transform(knob, 0, 0);
  });
  let lastX;
  let lastY;
  const drag = capture(look, event => {
    if (getState()?.fixedAngle) return false;
    lastX = event.clientX;
    lastY = event.clientY;
    return true;
  }, event => {
    if (getState()?.fixedAngle) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    const sensitivity = .0065 * 140 / Math.max(64, look.clientWidth);
    yaw -= dx * sensitivity;
    pitch -= dy * sensitivity;
    const reach = look.clientHeight * .19;
    transform(dot, Math.max(-reach, Math.min(reach, dx)), Math.max(-reach, Math.min(reach, dy)));
  }, () => transform(dot, 0, 0));

  const toggleFixed = () => dispatch({ type: 'fixed-angle' });
  const fixed = document.getElementById('fixed-angle');
  fixed.addEventListener('click', toggleFixed);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || isEditingText(event.target)) return;
    const key = inputKey(event);
    if (directions.has(key) || arrows.has(key)) held.add(key);
    else if (!event.repeat && key === 'f') toggleFixed();
    else if (!event.repeat && (key === 'q' || key === 'e')) dispatch({ type: 'turn', yaw: (key === 'q' ? 1 : -1) * Math.PI / 4 });
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', event => held.delete(inputKey(event)));
  window.addEventListener('focusin', event => { if (isEditingText(event.target)) held.clear(); });
  window.addEventListener('blur', () => {
    held.clear();
    move.release();
    drag.release();
    yaw = pitch = 0;
  });

  let lastFrame = performance.now();
  function frame(time) {
    requestAnimationFrame(frame);
    if (time - lastFrame < 30) return;
    const dt = Math.min((time - lastFrame) / 1000, .065);
    lastFrame = time;
    let x = strafe;
    let y = forward;
    for (const key of new Set([...held].map(key => arrows.get(key) ?? key))) {
      const [strafe, forward] = directions.get(key);
      x += strafe;
      y += forward;
    }
    if (Math.hypot(x, y) > .07 || drag.active() || yaw || pitch) {
      dispatch({ type: 'navigate', strafe: x, forward: y, dt, yaw, pitch });
      yaw = pitch = 0;
    }
  }
  requestAnimationFrame(frame);

  return state => {
    const locked = Boolean(state.fixedAngle);
    if (locked) {
      drag.release();
      yaw = pitch = 0;
    }
    fixed.textContent = `Fixed: ${locked ? 'On' : 'Off'}`;
    fixed.setAttribute('aria-pressed', String(locked));
    look.setAttribute('aria-disabled', String(locked));
  };
}
