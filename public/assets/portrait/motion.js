import { mountPortrait } from './portrait.js';

const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
const REST = { yaw: 0, pitch: 0, scroll: 0 };

export function startPortrait(viewer) {
  const stage = viewer.querySelector('#portrait-model');
  const dock = viewer.querySelector('.portrait-dock');
  const toggle = viewer.querySelector('.motion-toggle');
  const model = mountPortrait(stage);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lifetime = new AbortController();
  const passive = { signal: lifetime.signal, passive: true };
  let paused = reduced.matches;
  let visible = true;
  let frame = 0;
  let previousTime = 0;
  let pointer = null;
  let keyboardLook = null;
  let state = { ...REST };
  let desired = { ...REST };

  function draw() {
    model.pose(state.yaw, state.pitch, state.scroll);
    viewer.style.setProperty('--scroll-lift', (state.scroll * 15).toFixed(2) + 'px');
    viewer.style.setProperty('--halo-shift', (-state.scroll * 22).toFixed(2) + 'px');
    viewer.style.setProperty('--halo-scale', (1 + state.scroll * .075).toFixed(4));
  }

  function tick(time) {
    frame = 0;
    const elapsed = previousTime ? Math.min(time - previousTime, 50) : 16;
    previousTime = time;
    const mix = 1 - Math.exp(-elapsed / 88);
    let moving = false;
    for (const key of Object.keys(REST)) {
      const difference = desired[key] - state[key];
      if (Math.abs(difference) < .0002) {
        state[key] = desired[key];
      } else {
        state[key] += difference * mix;
        moving = true;
      }
    }
    draw();
    if (moving && visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
    else previousTime = 0;
  }

  function update() {
    if (paused || !visible || document.hidden) return;
    const box = viewer.getBoundingClientRect();
    const stageHeight = stage.clientHeight;
    const stageWidth = stage.clientWidth;
    const imageHeight = Math.min(stageHeight, stageWidth * 1402 / 1122);
    // Center vertical tracking on the photographed eye line, including contain-fit margins.
    const eyeY = box.top + stage.offsetTop + (stageHeight - imageHeight) / 2 + imageHeight * .315;
    const eyeX = box.left + box.width / 2;
    const scrollY = Math.max(0, window.scrollY);
    const range = Math.max(140, box.bottom + scrollY - Math.min(125, window.innerHeight * .15));
    const scroll = clamp(scrollY / range, 0, 1);
    let yaw = 0, pitch = 0;
    if (keyboardLook) {
      ({ yaw, pitch } = keyboardLook);
    } else if (pointer) {
      const dx = (pointer.x - eyeX) / Math.max(150, box.width * .50);
      const dy = (eyeY - pointer.y) / Math.max(130, box.height * .54);
      yaw = .23 * Math.tanh(dx * 1.45);
      pitch = .085 * Math.tanh(dy * 1.45);
    } else {
      yaw = -.055 * scroll;
      pitch = .025 * scroll;
    }
    desired = { yaw, pitch, scroll };
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function followPointer(event) {
    if (!event.isPrimary || paused || !visible) return;
    if (event.pointerType === 'touch' && !viewer.contains(event.target)) return;
    pointer = { x: event.clientX, y: event.clientY };
    keyboardLook = null;
    update();
  }

  function leavePointer() { pointer = null; update(); }

  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  }

  function setPaused(value) {
    paused = value;
    const label = paused ? 'Resume portrait motion' : 'Pause portrait motion';
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    if (paused) stopFrame();
    else update();
  }

  function keydown(event) {
    if (paused || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
    event.preventDefault();
    keyboardLook = keyboardLook ?? { yaw: desired.yaw, pitch: desired.pitch };
    if (event.key === 'Home') keyboardLook = { yaw: 0, pitch: 0 };
    if (event.key === 'ArrowLeft') keyboardLook.yaw = clamp(keyboardLook.yaw - .065, -.23, .23);
    if (event.key === 'ArrowRight') keyboardLook.yaw = clamp(keyboardLook.yaw + .065, -.23, .23);
    if (event.key === 'ArrowUp') keyboardLook.pitch = clamp(keyboardLook.pitch + .03, -.085, .085);
    if (event.key === 'ArrowDown') keyboardLook.pitch = clamp(keyboardLook.pitch - .03, -.085, .085);
    update();
  }

  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) update();
    else stopFrame();
  });
  observer.observe(viewer);
  window.addEventListener('pointermove', followPointer, passive);
  stage.addEventListener('pointerdown', followPointer, passive);
  document.documentElement.addEventListener('pointerleave', leavePointer, passive);
  window.addEventListener('blur', leavePointer, passive);
  window.addEventListener('scroll', update, passive);
  window.addEventListener('resize', update, passive);
  document.addEventListener('visibilitychange', () => document.hidden ? stopFrame() : update(), passive);
  stage.addEventListener('keydown', keydown, { signal: lifetime.signal });
  toggle.addEventListener('click', () => setPaused(!paused), { signal: lifetime.signal });
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      pointer = null;
      keyboardLook = null;
      state = { ...REST };
      desired = { ...REST };
      draw();
    }
    setPaused(reduced.matches);
  }, { signal: lifetime.signal });
  setPaused(paused);

  model.ready.then(mode => {
    if (mode === 'poster') {
      dock.hidden = true;
      stage.removeAttribute('tabindex');
      viewer.querySelector('.viewer-label').textContent = 'Portrait';
      setPaused(true);
    } else {
      dock.hidden = false;
      draw();
      update();
    }
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) { stopFrame(); return; }
    lifetime.abort();
    observer.disconnect();
    stopFrame();
    model.destroy();
  }, { signal: lifetime.signal });
  window.addEventListener('pageshow', update, passive);
}
