// Skyforge input — keyboard + mouse-steer + touch. Classic script.
// Flight-sim convention: ArrowDown / S = pull (nose UP), ArrowUp / W = push
// (nose DOWN), like a real stick. read() returns pitch>0 for nose up.
(function () {
  'use strict';
  var SKY = (window.SKY = window.SKY || {});

  SKY.INPUT_HELP =
    'Controls: S / Down = nose up (pull), W / Up = nose down (push), ' +
    'A/D or Left/Right = roll, Shift or R = throttle up, Ctrl/X or F = throttle down, ' +
    'Space = brake (ground), C = camera, P/Esc = pause, Backspace = reset. ' +
    'Mouse: hold button and move to steer. Touch: drag left/right half to roll, up/down to pitch.';

  function createInput() {
    var keys = {};
    var edges = { cameraToggle: false, pause: false, reset: false };
    var mouse = { down: false, dx: 0, dy: 0 };
    var touch = { active: false, x: 0, y: 0 };
    var attached = false;

    function onKeyDown(e) {
      var k = e.key;
      if (keys[k]) return;
      keys[k] = true;
      if (k === 'c' || k === 'C') edges.cameraToggle = true;
      if (k === 'p' || k === 'P' || k === 'Escape') edges.pause = true;
      if (k === 'Backspace') { edges.reset = true; e.preventDefault(); }
      // Prevent page scroll on arrows/space.
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(k) >= 0) e.preventDefault();
    }
    function onKeyUp(e) { keys[e.key] = false; }

    function onPointerDown(e) { mouse.down = true; mouse.dx = 0; mouse.dy = 0; }
    function onPointerUp() { mouse.down = false; }
    function onPointerMove(e) {
      if (!mouse.down) return;
      mouse.dx += (e.movementX || 0);
      mouse.dy += (e.movementY || 0);
    }
    function onTouchStart(e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      touch.active = true; touch.x = t.clientX; touch.y = t.clientY;
    }
    function onTouchMove(e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      touch.x = t.clientX; touch.y = t.clientY;
      e.preventDefault();
    }
    function onTouchEnd() { touch.active = false; }

    function attach() {
      if (attached) return api;
      attached = true;
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('touchstart', onTouchStart, { passive: true });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
      return api;
    }

    function clamp(v) { return Math.max(-1, Math.min(1, v)); }

    function read() {
      var pitch = 0, roll = 0, throttleDelta = 0;
      // Pitch: S/Down = nose up (+1), W/Up = nose down (-1).
      if (keys['s'] || keys['S'] || keys['ArrowDown']) pitch += 1;
      if (keys['w'] || keys['W'] || keys['ArrowUp']) pitch -= 1;
      // Roll: D/Right = roll right (+1), A/Left = roll left (-1).
      if (keys['d'] || keys['D'] || keys['ArrowRight']) roll += 1;
      if (keys['a'] || keys['A'] || keys['ArrowLeft']) roll -= 1;
      // Throttle.
      if (keys['Shift'] || keys['r'] || keys['R']) throttleDelta += 1;
      if (keys['Control'] || keys['x'] || keys['X'] || keys['f'] || keys['F']) throttleDelta -= 1;

      // Mouse steer while held: move down = pull up, move right = roll right.
      if (mouse.down) {
        roll += clamp(mouse.dx * 0.02);
        pitch += clamp(mouse.dy * 0.02);
      }
      mouse.dx *= 0.5; mouse.dy *= 0.5; // decay so it eases back to center

      // Touch: position relative to screen center steers.
      if (touch.active) {
        var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
        roll += clamp((touch.x - cx) / cx);
        pitch += clamp((touch.y - cy) / cy); // finger low = pull up
      }

      var out = {
        pitch: clamp(pitch),
        roll: clamp(roll),
        throttleDelta: clamp(throttleDelta),
        brake: !!keys[' '],
        cameraToggle: edges.cameraToggle,
        pause: edges.pause,
        reset: edges.reset
      };
      edges.cameraToggle = false; edges.pause = false; edges.reset = false;
      return out;
    }

    var api = { read: read, attach: attach };
    return api;
  }

  SKY.createInput = createInput;
})();
