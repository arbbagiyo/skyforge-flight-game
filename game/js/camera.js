// Skyforge camera rig — chase / cockpit / tower. Classic script, global THREE.
(function () {
  'use strict';
  var SKY = (window.SKY = window.SKY || {});
  var MODES = ['chase', 'cockpit', 'tower'];

  function createCameraRig(camera, options) {
    options = options || {};
    var towerPos = options.towerPosition
      ? options.towerPosition.clone()
      : new THREE.Vector3(70, 28, 70);
    var modeIndex = 0;
    var smoothPos = null;
    var smoothLook = new THREE.Vector3();
    var _desired = new THREE.Vector3();
    var _look = new THREE.Vector3();
    var _fwd = new THREE.Vector3();
    var _offset = new THREE.Vector3();
    var _q = new THREE.Quaternion();
    var _e = new THREE.Euler();

    function toggle() {
      modeIndex = (modeIndex + 1) % MODES.length;
      smoothPos = null; // snap on next update to avoid a long swing
      return MODES[modeIndex];
    }

    function updateChaseCamera(state, aircraftGroup, dt) {
      // Follow behind/above using yaw+pitch only (ignore roll) so the
      // horizon stays readable and the camera never fights the pilot.
      _e.setFromQuaternion(state.quaternion, 'YXZ');
      _e.z = 0;
      _q.setFromEuler(_e);
      _offset.set(0, 3.2, 11).applyQuaternion(_q);
      _desired.copy(state.position).add(_offset);
      // Keep camera above ground a touch.
      _desired.y = Math.max(_desired.y, state.position.y - 1.5);
      if (!smoothPos) { smoothPos = _desired.clone(); }
      var k = 1 - Math.exp(-4.5 * dt); // frame-rate independent smoothing
      smoothPos.lerp(_desired, k);
      camera.position.copy(smoothPos);
      // Look ahead of velocity, slightly above the nose line.
      _fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
      _look.copy(state.position).addScaledVector(_fwd, 14);
      _look.y += 1.2;
      smoothLook.lerp(_look, 1 - Math.exp(-6 * dt));
      camera.lookAt(smoothLook);
    }

    function updateCockpitCamera(state, aircraftGroup, dt) {
      // Pilot head: local offset inside the aircraft group, inside the canopy.
      _desired.set(0, 1.08, 0.30);
      if (aircraftGroup) {
        aircraftGroup.updateMatrixWorld();
        _desired.applyMatrix4(aircraftGroup.matrixWorld);
      } else {
        _desired.applyQuaternion(state.quaternion).add(state.position);
      }
      camera.position.copy(_desired);
      _fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
      _look.copy(camera.position).addScaledVector(_fwd, 20);
      _look.y -= 2.8; // tilt down ~8 degrees so the instrument panel sits in frame
      camera.lookAt(_look);
      smoothPos = null;
    }

    function updateTowerCamera(state, aircraftGroup, dt) {
      camera.position.copy(towerPos);
      smoothLook.lerp(state.position, 1 - Math.exp(-8 * dt));
      camera.lookAt(smoothLook);
      smoothPos = null;
    }

    function update(state, aircraftGroup, dt) {
      if (!camera || !state) return;
      dt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
      var mode = MODES[modeIndex];
      if (mode === 'chase') updateChaseCamera(state, aircraftGroup, dt);
      else if (mode === 'cockpit') updateCockpitCamera(state, aircraftGroup, dt);
      else updateTowerCamera(state, aircraftGroup, dt);
    }

    return {
      get mode() { return MODES[modeIndex]; },
      set mode(m) {
        var i = MODES.indexOf(m);
        if (i >= 0) { modeIndex = i; smoothPos = null; }
      },
      toggle: toggle,
      update: update,
      setTowerPosition: function (v) { towerPos.copy(v); }
    };
  }

  SKY.createCameraRig = createCameraRig;
  SKY.CAMERA_MODES = MODES.slice();
})();
