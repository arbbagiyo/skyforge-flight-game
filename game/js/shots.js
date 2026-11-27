// SKYFORGE — Deterministic screenshot staging (?shot=cover|cockpit|rings|landing&seed=1).
// Classic script, global THREE.
window.SKY = window.SKY || {};

function shotRunway(world) {
  return (world && world.runway) ? world.runway : { x: 0, z: 0, heading: 0, length: 600, width: 30, elevation: 5 };
}

function shotSetState(state, opts) {
  if (!state) return;
  if (opts.position && state.position) {
    if (typeof state.position.set === 'function') state.position.set(opts.position.x, opts.position.y, opts.position.z);
    else { state.position.x = opts.position.x; state.position.y = opts.position.y; state.position.z = opts.position.z; }
  }
  if (typeof opts.headingDeg === 'number') state.headingDeg = opts.headingDeg;
  if (typeof opts.speed === 'number') state.speed = opts.speed;
  if (typeof opts.throttle === 'number') state.throttle = opts.throttle;
  if (typeof opts.altitudeM === 'number') state.altitudeM = opts.altitudeM;
  if (typeof opts.verticalSpeed === 'number') state.verticalSpeed = opts.verticalSpeed;
  if (typeof opts.fuel === 'number') state.fuel = opts.fuel;
  if (typeof opts.airborne === 'boolean') state.airborne = opts.airborne;
  if (typeof opts.onGround === 'boolean') state.onGround = opts.onGround;
  state.crashed = false;
  state.landed = false;
  state.stalled = false;
  // Orientation: heading about Y, optional pitch about local X.
  if (state.quaternion && typeof THREE !== 'undefined') {
    var yaw = (opts.headingDeg || 0) * Math.PI / 180;
    var pitch = (opts.pitchDeg || 0) * Math.PI / 180;
    var roll = (opts.rollDeg || 0) * Math.PI / 180;
    var q = new THREE.Quaternion();
    q.setFromEuler(new THREE.Euler(-pitch, yaw, -roll, 'YXZ'));
    state.quaternion.copy(q);
  }
  // Velocity along heading (forward = -Z rotated by yaw, matching flight model convention).
  if (state.velocity && typeof state.velocity.set === 'function') {
    var yaw2 = (opts.headingDeg || 0) * Math.PI / 180;
    var sp = opts.speed || 0;
    var vs = opts.verticalSpeed || 0;
    state.velocity.set(-Math.sin(yaw2) * sp, vs, -Math.cos(yaw2) * sp);
  }
}

function shotSetCameraMode(cameraRig, modeName) {
  if (!cameraRig) return;
  var wanted = modeName;
  // cameraRig.mode may be a string or index; toggle until it matches (max 6 tries).
  for (var i = 0; i < 6; i++) {
    var cur = String(cameraRig.mode || '').toLowerCase();
    if (cur.indexOf(wanted) !== -1) return;
    if (typeof cameraRig.toggle === 'function') cameraRig.toggle();
    else return;
  }
}

function shotHeadingToward(from, to) {
  var dx = to.x - from.x;
  var dz = to.z - from.z;
  // Heading 0 = north (-Z), clockwise. Forward vector = (-sin h, -cos h).
  var h = Math.atan2(-dx, -dz) * 180 / Math.PI;
  return ((h % 360) + 360) % 360;
}

function stageCoverShot(ctx) {
  var world = ctx.world;
  var r = shotRunway(world);
  var heading = (r.heading || 0) + 180; // fly toward the runway/island centre
  var rad = heading * Math.PI / 180;
  var dist = 900;
  var cx = r.x || 0, cz = r.z || 0;
  // Place plane behind the runway so island + strip sit ahead-below in chase view.
  var px = cx - Math.sin(rad) * -dist * -1; // behind relative to travel direction
  var pz = cz - Math.cos(rad) * -dist * -1;
  // Simpler explicit placement: offset opposite the heading by `dist`.
  px = cx + Math.sin(rad) * dist;
  pz = cz + Math.cos(rad) * dist;
  var alt = (r.elevation || 0) + 180;
  shotSetState(ctx.state, {
    position: { x: px, y: alt, z: pz },
    headingDeg: heading, pitchDeg: -2, rollDeg: 0,
    speed: 55, throttle: 0.75, altitudeM: 180, verticalSpeed: 0, fuel: 92,
    airborne: true, onGround: false
  });
  shotSetCameraMode(ctx.cameraRig, 'chase');
  return { position: { x: px, y: alt, z: pz }, headingDeg: heading, speed: 55, throttle: 0.75, camera: 'chase' };
}

function stageCockpitShot(ctx) {
  var world = ctx.world;
  var r = shotRunway(world);
  var heading = r.heading || 0;
  var rad = heading * Math.PI / 180;
  var dist = 700;
  // On final-ish alignment: behind the threshold, runway straight ahead through the windscreen.
  var px = (r.x || 0) + Math.sin(rad) * dist;
  var pz = (r.z || 0) + Math.cos(rad) * dist;
  var alt = (r.elevation || 0) + 90;
  shotSetState(ctx.state, {
    position: { x: px, y: alt, z: pz },
    headingDeg: heading, pitchDeg: -3, rollDeg: 0,
    speed: 38, throttle: 0.45, altitudeM: 90, verticalSpeed: -2, fuel: 88,
    airborne: true, onGround: false
  });
  shotSetCameraMode(ctx.cameraRig, 'cockpit');
  return { position: { x: px, y: alt, z: pz }, headingDeg: heading, speed: 38, throttle: 0.45, camera: 'cockpit' };
}

function stageRingsShot(ctx) {
  var world = ctx.world;
  var rings = (world && Array.isArray(world.rings) && world.rings.length) ? world.rings : [];
  var ring = rings[0] || { position: { x: 0, y: 120, z: -400 }, radius: 18, normal: { x: 0, y: 0, z: 1 } };
  var n = ring.normal || { x: 0, y: 0, z: 1 };
  var nl = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) || 1;
  var back = 140;
  var px = ring.position.x - (n.x / nl) * back;
  var py = ring.position.y - (n.y / nl) * back;
  var pz = ring.position.z - (n.z / nl) * back;
  var heading = shotHeadingToward({ x: px, z: pz }, ring.position);
  shotSetState(ctx.state, {
    position: { x: px, y: py, z: pz },
    headingDeg: heading, pitchDeg: 0, rollDeg: 0,
    speed: 48, throttle: 0.7, altitudeM: Math.max(0, py - 5), verticalSpeed: 0, fuel: 95,
    airborne: true, onGround: false
  });
  if (ctx.mission) {
    ctx.mission.nextRingIndex = 0;
    ctx.mission.elapsed = 12.4;
  }
  shotSetCameraMode(ctx.cameraRig, 'chase');
  return { position: { x: px, y: py, z: pz }, headingDeg: heading, speed: 48, throttle: 0.7, camera: 'chase', ringIndex: 0 };
}

function stageLandingShot(ctx) {
  var world = ctx.world;
  var r = shotRunway(world);
  var heading = r.heading || 0;
  var rad = heading * Math.PI / 180;
  var dist = 550;
  // Short final: aligned with centreline, gentle descent, gear-down attitude (level, slow).
  var px = (r.x || 0) + Math.sin(rad) * dist;
  var pz = (r.z || 0) + Math.cos(rad) * dist;
  var alt = (r.elevation || 0) + 55;
  shotSetState(ctx.state, {
    position: { x: px, y: alt, z: pz },
    headingDeg: heading, pitchDeg: 2, rollDeg: 0,
    speed: 30, throttle: 0.35, altitudeM: 55, verticalSpeed: -2.5, fuel: 74,
    airborne: true, onGround: false
  });
  if (ctx.mission) {
    ctx.mission.tookOff = true;
    ctx.mission.reachedAltitude = true;
    ctx.mission.elapsed = 96.0;
  }
  shotSetCameraMode(ctx.cameraRig, 'chase');
  return { position: { x: px, y: alt, z: pz }, headingDeg: heading, speed: 30, throttle: 0.35, camera: 'chase' };
}

SKY.applyShot = function applyShot(name, ctx) {
  ctx = ctx || {};
  var shot = String(name || 'cover').toLowerCase();
  // Mission first so staging can tweak mission state.
  if (typeof ctx.setMission === 'function') {
    if (shot === 'rings') ctx.setMission('rings');
    else if (shot === 'landing' || shot === 'cockpit') ctx.setMission('landing');
    else ctx.setMission('free');
  }
  var info = null;
  if (shot === 'cockpit') info = stageCockpitShot(ctx);
  else if (shot === 'rings') info = stageRingsShot(ctx);
  else if (shot === 'landing') info = stageLandingShot(ctx);
  else info = stageCoverShot(ctx);
  ctx.freeze = true;
  ctx.shotInfo = info;
  ctx.shotFrames = 0;
  window.__shotReady = false;
  return info;
};
