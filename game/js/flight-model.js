// Skyforge flight model — arcade-but-credible fixed-wing physics.
// Classic script, global THREE. Exposes window.SKY flight API.
// Control convention (see input.js): input.pitch > 0 = nose up (pull),
// input.roll > 0 = roll right. Throttle is integrated by the caller from
// throttleDelta, or directly here via state.throttle if caller sets it.
(function () {
  'use strict';
  var SKY = (window.SKY = window.SKY || {});

  var GRAVITY = 9.81;
  var STALL_SPEED = 22;      // m/s — below this the wing stalls
  var TAKEOFF_SPEED = 28;    // m/s — rotation speed
  var MAX_TOUCHDOWN_VS = -6; // m/s — harder than this on runway = crash
  var GEAR_HEIGHT = 1.2;     // m above terrain when on gear
  var FUEL_FULL_SECONDS = 360; // ~6 min endurance at full throttle

  var _fwd = null, _up = null, _right = null, _tmpV = null, _tmpQ = null, _euler = null;
  function ensureTemps() {
    if (!_fwd) {
      _fwd = new THREE.Vector3(); _up = new THREE.Vector3();
      _right = new THREE.Vector3(); _tmpV = new THREE.Vector3();
      _tmpQ = new THREE.Quaternion(); _euler = new THREE.Euler();
    }
  }

  function createFlightState() {
    ensureTemps();
    return {
      position: new THREE.Vector3(0, GEAR_HEIGHT, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      quaternion: new THREE.Quaternion(),
      throttle: 0,
      speed: 0,
      fuel: 100,
      airborne: false,
      onGround: true,
      crashed: false,
      landed: false,
      landingScore: 0,
      stalled: false,
      outOfBounds: false,
      headingDeg: 0,
      altitudeM: 0,
      verticalSpeed: 0,
      pitchRate: 0,
      rollRate: 0,
      yawRate: 0,
      _wasAirborne: false
    };
  }

  function resetFlight(state, spawn) {
    ensureTemps();
    var p = (spawn && spawn.position) || new THREE.Vector3(0, GEAR_HEIGHT, 0);
    var h = (spawn && typeof spawn.headingRad === 'number') ? spawn.headingRad : 0;
    state.position.copy(p);
    state.velocity.set(0, 0, 0);
    _euler.set(0, h, 0, 'YXZ');
    state.quaternion.setFromEuler(_euler);
    state.throttle = 0;
    state.speed = 0;
    state.fuel = 100;
    state.airborne = false;
    state.onGround = true;
    state.crashed = false;
    state.landed = false;
    state.landingScore = 0;
    state.stalled = false;
    state.outOfBounds = false;
    state.pitchRate = 0; state.rollRate = 0; state.yawRate = 0;
    state._wasAirborne = false;
    updateDerived(state);
    return state;
  }

  function updateDerived(state) {
    ensureTemps();
    _fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
    state.headingDeg = (Math.atan2(-_fwd.x, -_fwd.z) * 180 / Math.PI + 360) % 360;
    state.altitudeM = state.position.y;
    state.verticalSpeed = state.velocity.y;
    state.speed = state.velocity.length();
  }

  function terrainHeight(world, x, z) {
    if (world && typeof world.terrainHeightAt === 'function') {
      var h = world.terrainHeightAt(x, z);
      return (typeof h === 'number' && isFinite(h)) ? h : 0;
    }
    return 0;
  }

  function isOverRunway(world, x, z) {
    if (!world || !world.runway) return false;
    var r = world.runway;
    return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
  }

  function applyLiftAndDrag(state, dt) {
    ensureTemps();
    _fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
    _up.set(0, 1, 0).applyQuaternion(state.quaternion);
    var speed = state.velocity.length();
    var effThrottle = state.fuel > 0 ? state.throttle : 0;

    // Thrust along nose.
    var thrustAccel = effThrottle * 14.0;
    state.velocity.addScaledVector(_fwd, thrustAccel * dt);

    // Quadratic drag opposite velocity.
    if (speed > 0.01) {
      var dragAccel = 0.0022 * speed * speed;
      _tmpV.copy(state.velocity).normalize();
      state.velocity.addScaledVector(_tmpV, -dragAccel * dt);
    }

    // Lift along wing-up, grows with speed^2. Reduced in stall.
    var liftCoeff = 0.011;
    var liftAccel = liftCoeff * speed * speed;
    if (state.stalled) liftAccel *= 0.35;
    // Cap lift so loops don't explode.
    liftAccel = Math.min(liftAccel, 40);
    if (!state.onGround) {
      state.velocity.addScaledVector(_up, liftAccel * dt);
    }

    // Gravity.
    state.velocity.y -= GRAVITY * dt;

    // Arcade directional stability: damp velocity perpendicular to nose
    // so the plane mostly goes where it points (credible, not slippery).
    if (!state.onGround && speed > 1) {
      var fwdSpeed = state.velocity.dot(_fwd);
      _tmpV.copy(_fwd).multiplyScalar(fwdSpeed);
      var lat = new THREE.Vector3().copy(state.velocity).sub(_tmpV);
      state.velocity.addScaledVector(lat, -Math.min(1, 2.2 * dt));
    }
  }

  function stepFlightModel(state, input, dt, world) {
    ensureTemps();
    if (state.crashed) { updateDerived(state); return state; }
    input = input || { pitch: 0, roll: 0, throttleDelta: 0, brake: false };

    // Throttle integration (caller may also set state.throttle directly).
    if (typeof input.throttleDelta === 'number' && input.throttleDelta !== 0) {
      state.throttle = THREE.MathUtils.clamp(state.throttle + input.throttleDelta * 1.0 * dt, 0, 1);
    }
    if (typeof input.throttle === 'number') {
      state.throttle = THREE.MathUtils.clamp(input.throttle, 0, 1);
    }

    // Fuel burn: full throttle empties in ~6 minutes; small idle burn.
    var burn = (state.throttle / FUEL_FULL_SECONDS) * 100 + 0.002;
    if (state.throttle > 0.01) state.fuel = Math.max(0, state.fuel - burn * dt);

    // --- Attitude control ---
    var speed = state.velocity.length();
    var controlAuthority = state.onGround ? 0.35 : THREE.MathUtils.clamp(speed / 30, 0.25, 1.2);
    var targetPitchRate = -input.pitch * 0.9 * controlAuthority; // pitch>0 nose up = rotate -X? see below
    var targetRollRate = -input.roll * 1.6 * controlAuthority;
    // Note: THREE forward is -Z; nose-up is negative rotation about local X
    // when using right-handed coords with Y up. We integrate rates then apply.
    state.pitchRate += (targetPitchRate - state.pitchRate) * Math.min(1, 6 * dt);
    state.rollRate += (targetRollRate - state.rollRate) * Math.min(1, 6 * dt);

    // Stall: nose drops on its own.
    state.stalled = state.airborne && speed < STALL_SPEED;
    if (state.stalled) state.pitchRate += 0.55 * dt * 3; // push nose down

    // Coordinated turn: bank produces yaw.
    _up.set(0, 1, 0).applyQuaternion(state.quaternion);
    _right.set(1, 0, 0).applyQuaternion(state.quaternion);
    var bank = Math.asin(THREE.MathUtils.clamp(_right.y, -1, 1)); // + = right wing down-ish
    var turnRate = state.airborne ? -bank * 0.55 * THREE.MathUtils.clamp(speed / 40, 0.3, 1.4) : 0;
    // Ground steering: roll input yaws slowly on ground.
    if (state.onGround) turnRate = -input.roll * 0.5 * THREE.MathUtils.clamp(speed / 15, 0, 1);
    state.yawRate += (turnRate - state.yawRate) * Math.min(1, 4 * dt);

    // Apply rotations in local space: pitch about X, yaw about Y, roll about Z.
    _euler.set(state.pitchRate * dt, state.yawRate * dt, state.rollRate * dt, 'YXZ');
    _tmpQ.setFromEuler(_euler);
    state.quaternion.multiply(_tmpQ).normalize();

    // On ground, keep wings level-ish and nose near flat unless rotating.
    if (state.onGround && speed < TAKEOFF_SPEED) {
      _euler.setFromQuaternion(state.quaternion, 'YXZ');
      _euler.z *= Math.max(0, 1 - 8 * dt);
      if (input.pitch <= 0.15) _euler.x *= Math.max(0, 1 - 8 * dt);
      state.quaternion.setFromEuler(_euler);
    }

    applyLiftAndDrag(state, dt);

    // Brake on ground.
    if (input.brake && state.onGround) {
      var sp = state.velocity.length();
      if (sp > 0.1) {
        _tmpV.copy(state.velocity).normalize();
        state.velocity.addScaledVector(_tmpV, -Math.min(sp, 8 * dt));
      }
    }

    // Integrate position.
    state.position.addScaledVector(state.velocity, dt);

    // --- Ground / takeoff / landing / crash ---
    var groundY = terrainHeight(world, state.position.x, state.position.z);
    var waterY = (world && typeof world.waterLevel === 'number') ? world.waterLevel : -Infinity;
    var floorY = Math.max(groundY, waterY);
    var wasAirborne = state.airborne;
    var vs = state.velocity.y;
    speed = state.velocity.length();

    if (state.position.y <= floorY + GEAR_HEIGHT) {
      var overRunway = isOverRunway(world, state.position.x, state.position.z);
      var overWater = waterY > groundY;
      _euler.setFromQuaternion(state.quaternion, 'YXZ');
      var roughlyLevel = Math.abs(_euler.z) < 0.35 && Math.abs(_euler.x) < 0.45;

      if (wasAirborne) {
        if (overWater) {
          state.crashed = true;
        } else if (overRunway && vs > MAX_TOUCHDOWN_VS && speed < 45 && roughlyLevel) {
          state.landed = true;
          var smooth = THREE.MathUtils.clamp(100 + vs * (100 / 6), 0, 100);
          var speedBonus = THREE.MathUtils.clamp(100 - Math.max(0, speed - 30) * 2, 40, 100);
          state.landingScore = Math.round(smooth * 0.7 + speedBonus * 0.3);
        } else if (vs <= MAX_TOUCHDOWN_VS || !roughlyLevel || speed >= 55) {
          state.crashed = true;
        } else if (!overRunway && vs <= -3.5) {
          state.crashed = true; // hard off-field arrival
        }
      }
      state.position.y = floorY + GEAR_HEIGHT;
      if (state.velocity.y < 0) state.velocity.y = 0;
      state.onGround = true;
      state.airborne = false;
      // Rolling friction.
      var hSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      if (hSpeed > 0.01) {
        var f = Math.max(0, hSpeed - 1.2 * dt) / hSpeed;
        state.velocity.x *= f; state.velocity.z *= f;
      }
      // Takeoff: fast enough + pull up.
      if (!state.crashed && speed > TAKEOFF_SPEED && input.pitch > 0.15) {
        state.onGround = false;
        state.airborne = true;
        state.landed = false;
        state.velocity.y = Math.max(state.velocity.y, 2.5);
      }
    } else {
      state.onGround = false;
      state.airborne = true;
    }
    state._wasAirborne = state.airborne;

    // World bounds: soft warning flag only (caller decides response).
    var b = (world && world.bounds) || { minX: -4000, maxX: 4000, minZ: -4000, maxZ: 4000 };
    state.outOfBounds = state.position.x < b.minX || state.position.x > b.maxX ||
      state.position.z < b.minZ || state.position.z > b.maxZ;

    updateDerived(state);
    return state;
  }

  function stepFlight(state, input, dt, world) {
    if (!state || !(dt > 0)) return state;
    dt = Math.min(dt, 0.1);
    var maxStep = 1 / 60;
    var steps = Math.max(1, Math.ceil(dt / maxStep));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) stepFlightModel(state, input, h, world);
    return state;
  }

  SKY.createFlightState = createFlightState;
  SKY.resetFlight = resetFlight;
  SKY.stepFlight = stepFlight;
  SKY.FLIGHT_CONSTANTS = {
    STALL_SPEED: STALL_SPEED, TAKEOFF_SPEED: TAKEOFF_SPEED,
    MAX_TOUCHDOWN_VS: MAX_TOUCHDOWN_VS, GEAR_HEIGHT: GEAR_HEIGHT
  };
})();
