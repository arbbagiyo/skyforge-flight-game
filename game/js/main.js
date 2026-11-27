// SKYFORGE — Main boot, game loop, rings, mission flow. Classic script, global THREE.
window.SKY = window.SKY || {};

function skyforgeQueryParam(name) {
  try {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search || '');
    return m ? decodeURIComponent(m[1]) : null;
  } catch (err) { return null; }
}

function buildFallbackWorld() {
  var rings = [];
  var i;
  for (i = 0; i < 8; i++) {
    var a = (i / 8) * Math.PI * 2;
    rings.push({
      position: (typeof THREE !== 'undefined')
        ? new THREE.Vector3(Math.sin(a) * 500, 110 + (i % 3) * 25, Math.cos(a) * 500)
        : { x: Math.sin(a) * 500, y: 110 + (i % 3) * 25, z: Math.cos(a) * 500 },
      radius: 18,
      normal: { x: Math.cos(a), y: 0, z: -Math.sin(a) }
    });
  }
  return {
    terrainHeightAt: function (x, z) { return 5; },
    runway: { x: 0, z: 0, heading: 0, length: 700, width: 30, elevation: 5 },
    rings: rings,
    bounds: 2500
  };
}

function createRingMeshes(scene, world) {
  var meshes = [];
  var rings = (world && Array.isArray(world.rings)) ? world.rings : [];
  for (var i = 0; i < rings.length; i++) {
    var ring = rings[i];
    var geo = new THREE.TorusGeometry(ring.radius || 18, 1.6, 12, 40);
    var mat = new THREE.MeshStandardMaterial({
      color: 0xff8c1a, emissive: 0xff6a00, emissiveIntensity: 1.4,
      roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.95
    });
    var mesh = new THREE.Mesh(geo, mat);
    if (ring.position) mesh.position.set(ring.position.x, ring.position.y, ring.position.z);
    var n = ring.normal || { x: 0, y: 0, z: 1 };
    var target = new THREE.Vector3(
      mesh.position.x + n.x, mesh.position.y + n.y, mesh.position.z + n.z
    );
    mesh.lookAt(target);
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

function colourRingMeshes(meshes, nextIndex, t) {
  for (var i = 0; i < meshes.length; i++) {
    var mat = meshes[i].material;
    if (i < nextIndex) {
      mat.color.setHex(0x8a949c); mat.emissive.setHex(0x2a2f33); mat.emissiveIntensity = 0.35; mat.opacity = 0.55;
    } else if (i === nextIndex) {
      mat.color.setHex(0x2eff7a); mat.emissive.setHex(0x00c853);
      mat.emissiveIntensity = 1.6 + Math.sin(t * 4) * 0.45; mat.opacity = 1;
    } else {
      mat.color.setHex(0xff8c1a); mat.emissive.setHex(0xff6a00); mat.emissiveIntensity = 1.25; mat.opacity = 0.95;
    }
  }
}

function bootSkyforge() {
  var canvas = document.getElementById('game-canvas');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 12000);

  // ---- World / sky / aircraft (defensive: other builders may be absent) ----
  var world = SKY.world || buildFallbackWorld();
  if (typeof SKY.buildWorld === 'function') {
    try { SKY.buildWorld(scene); } catch (err) { /* keep fallback ground below */ }
    if (SKY.world) world = SKY.world;
  }
  if (!scene.children.length) {
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000),
      new THREE.MeshStandardMaterial({ color: 0x3f7d4e, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
  }
  scene.add(new THREE.AmbientLight(0xbfd9e8, 0.75));
  var sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
  sun.position.set(600, 900, 400);
  sun.castShadow = true;
  scene.add(sun);

  var sky = null;
  if (typeof SKY.buildSky === 'function') {
    try { sky = SKY.buildSky(scene); } catch (err) { sky = null; }
  }

  var aircraft = null;
  if (typeof SKY.buildAircraft === 'function') {
    try { aircraft = SKY.buildAircraft(scene); } catch (err) { aircraft = null; }
  }
  if (!aircraft || !aircraft.group) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 7), new THREE.MeshStandardMaterial({ color: 0xe8e8e8 }));
    var wing = new THREE.Mesh(new THREE.BoxGeometry(10, 0.18, 1.6), new THREE.MeshStandardMaterial({ color: 0xd23c2a }));
    wing.position.set(0, 0.35, 0.4);
    g.add(body); g.add(wing);
    scene.add(g);
    aircraft = { group: g, propeller: null, update: function () {} };
  }

  var cockpit = null;
  if (typeof SKY.createCockpit === 'function') {
    try { cockpit = SKY.createCockpit(aircraft.group); } catch (err) { cockpit = null; }
  }

  var ringMeshes = createRingMeshes(scene, world);

  // ---- Flight state / input / camera / audio / hud ----
  var state = null;
  if (typeof SKY.createFlightState === 'function') {
    try { state = SKY.createFlightState(); } catch (err) { state = null; }
  }
  if (!state) {
    state = {
      position: new THREE.Vector3(0, 6, 260), velocity: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(), throttle: 0, speed: 0, fuel: 100,
      airborne: false, onGround: true, crashed: false, landed: false,
      landingScore: 0, headingDeg: 0, altitudeM: 0, verticalSpeed: 0, stalled: false
    };
  }

  var input = null;
  if (typeof SKY.createInput === 'function') {
    try { input = SKY.createInput(); if (input && typeof input.attach === 'function') input.attach(); } catch (err) { input = null; }
  }
  if (!input) {
    input = { read: function () { return { pitch: 0, roll: 0, throttleDelta: 0, brake: false, cameraToggle: false, pause: false, reset: false }; } };
  }

  var cameraRig = null;
  if (typeof SKY.createCameraRig === 'function') {
    try { cameraRig = SKY.createCameraRig(camera); } catch (err) { cameraRig = null; }
  }
  if (!cameraRig) {
    cameraRig = {
      mode: 'chase',
      toggle: function () { this.mode = (this.mode === 'chase') ? 'cockpit' : 'chase'; },
      update: function (st, grp) {
        if (!grp) return;
        var back = new THREE.Vector3(0, 3.2, 11).applyQuaternion(grp.quaternion);
        camera.position.copy(grp.position).add(back);
        camera.lookAt(grp.position.x, grp.position.y + 1, grp.position.z);
      }
    };
  }

  var audio = null;
  if (typeof SKY.createAudio === 'function') {
    try { audio = SKY.createAudio(); } catch (err) { audio = null; }
  }
  var audioStarted = false;
  function startAudioOnce() {
    if (audioStarted || !audio) return;
    audioStarted = true;
    try { if (typeof audio.start === 'function') audio.start(); } catch (err) { /* audio optional */ }
  }
  window.addEventListener('pointerdown', startAudioOnce);
  window.addEventListener('keydown', startAudioOnce);

  var hud = (typeof SKY.createHud === 'function') ? SKY.createHud() : null;

  // ---- Mission flow ----
  var mission = null;
  var missionId = 'free';
  var paused = false;
  var ended = false;
  var shotCtx = { freeze: false, shotFrames: 0 };

  function resetToSpawn(spawn) {
    if (typeof SKY.resetFlight === 'function') {
      try { SKY.resetFlight(state, spawn); return; } catch (err) { /* fall through */ }
    }
    if (spawn && spawn.position && state.position) {
      if (typeof state.position.set === 'function') state.position.set(spawn.position.x, spawn.position.y, spawn.position.z);
      else { state.position.x = spawn.position.x; state.position.y = spawn.position.y; state.position.z = spawn.position.z; }
    }
    state.throttle = 0; state.speed = 0; state.fuel = 100;
    state.airborne = false; state.onGround = true;
    state.crashed = false; state.landed = false; state.stalled = false;
    state.headingDeg = (spawn && spawn.headingDeg) || 0;
    state.altitudeM = 0; state.verticalSpeed = 0; state.landingScore = 0;
    if (state.velocity && typeof state.velocity.set === 'function') state.velocity.set(0, 0, 0);
    if (state.quaternion && typeof THREE !== 'undefined') {
      state.quaternion.setFromEuler(new THREE.Euler(0, state.headingDeg * Math.PI / 180, 0, 'YXZ'));
    }
  }

  function setMission(id) {
    missionId = id;
    if (typeof SKY.createMission === 'function') {
      try { mission = SKY.createMission(id, world); } catch (err) { mission = null; }
    }
    if (!mission) {
      mission = { id: id, title: 'FREE FLIGHT', briefing: '', spawn: null, elapsed: 0, nextRingIndex: 0,
        update: function () { return []; }, isComplete: function () { return false; }, score: function () { return 0; },
        statusText: function () { return ''; } };
    }
    resetToSpawn(mission.spawn);
    ended = false;
    paused = false;
    if (hud) {
      if (!/[?&]shot=/.test(location.search)) hud.showMessage(mission.title + ' — ' + (mission.briefing || ''), 4200);
    }
  }

  function endFlight(kind) {
    if (ended) return;
    ended = true;
    var score = (mission && typeof mission.score === 'function') ? Math.round(mission.score(state)) : 0;
    var best = (mission && typeof mission.best === 'number') ? mission.best : null;
    var html = '';
    if (kind === 'crash') {
      if (hud) hud.setEndTitles('CRASHED', 'THE ISLAND WINS THIS ROUND');
      html = 'Your aircraft is out of action.<span class="big-score">Score ' + score + '</span>' +
        (best !== null ? '<span class="best">Best: ' + Math.round(best) + '</span>' : '');
      if (audio && typeof audio.thud === 'function') { try { audio.thud(); } catch (err) {} }
    } else if (kind === 'complete') {
      if (hud) hud.setEndTitles('MISSION COMPLETE', mission ? mission.title : 'DEBRIEF');
      var timeLine = (mission && mission.id === 'rings' && mission.finalTime)
        ? 'Time: ' + mission.finalTime.toFixed(1) + ' s<br>' : '';
      html = timeLine + 'Landing score: ' + Math.round(state.landingScore || 0) +
        '<span class="big-score">Score ' + score + '</span>' +
        (best !== null ? '<span class="best">Best: ' + (mission && mission.id === 'rings' ? best.toFixed(1) + ' s' : Math.round(best)) + '</span>' : '');
      if (audio && typeof audio.chime === 'function') { try { audio.chime(); } catch (err) {} }
    } else {
      if (hud) hud.setEndTitles('FLIGHT ENDED', 'DEBRIEF');
      html = '<span class="big-score">Score ' + score + '</span>';
    }
    if (hud) {
      hud.showEnd(html, function () { setMission(missionId); }, function () {
        hud.showTitle(function (picked) { setMission(picked); });
      });
    }
  }

  function handleMissionEvents(events) {
    if (!events || !events.length) return;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'ring') {
        if (hud) hud.showMessage('Ring ' + (ev.index + 1) + ' / ' + ev.total + ' ✓', 1600);
        if (audio && typeof audio.beep === 'function') { try { audio.beep(880, 0.12); } catch (err) {} }
      } else if (ev.type === 'landing') {
        if (hud) hud.showMessage('Smooth landing #' + ev.count + ' — +' + Math.round(ev.landingScore || 0), 2400);
        if (audio && typeof audio.chime === 'function') { try { audio.chime(); } catch (err) {} }
      } else if (ev.type === 'complete') {
        endFlight('complete');
      }
    }
  }

  // ---- Shot mode / title ----
  var shotName = skyforgeQueryParam('shot');
  var shotMode = !!shotName;
  setMission('free');
  if (shotMode) {
    if (hud) hud.hideOverlays();
    shotCtx.state = state;
    shotCtx.cameraRig = cameraRig;
    shotCtx.world = world;
    shotCtx.setMission = function (id) { setMission(id); shotCtx.mission = mission; };
    shotCtx.mission = mission;
    if (typeof SKY.applyShot === 'function') {
      try { SKY.applyShot(shotName, shotCtx); } catch (err) { shotCtx.freeze = true; }
    } else {
      shotCtx.freeze = true;
    }
    shotCtx.mission = mission;
    // Re-apply staging pose after setMission inside applyShot reset the state.
    if (typeof SKY.applyShot === 'function') {
      try { SKY.applyShot(shotName, shotCtx); } catch (err) { /* staging best-effort */ }
      shotCtx.mission = mission;
    }
    if (hud) hud.hideOverlays();
    window.__shotReady = false;
  } else if (hud) {
    hud.showTitle(function (picked) { setMission(picked); });
  }

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---- Loop: fixed-step physics, render every frame ----
  var FIXED_DT = 1 / 60;
  var accumulator = 0;
  var lastMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var elapsedT = 0;
  var wasLanded = false;

  function frame() {
    requestAnimationFrame(frame);
    var nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    var frameDt = Math.min(0.25, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    elapsedT += frameDt;

    var inp = { pitch: 0, roll: 0, throttleDelta: 0, brake: false, cameraToggle: false, pause: false, reset: false };
    try { inp = input.read() || inp; } catch (err) { /* keep neutral input */ }

    if (inp.cameraToggle && cameraRig && typeof cameraRig.toggle === 'function') cameraRig.toggle();
    if (inp.pause && !shotMode) {
      paused = !paused;
      if (hud) {
        if (paused) hud.showPause(function () { paused = false; }, function () { paused = false; setMission(missionId); });
        else hud.hidePause();
      }
    }
    if (inp.reset && !shotMode) setMission(missionId);

    var frozen = shotMode && shotCtx.freeze;
    if (!paused && !ended && !frozen) {
      accumulator += frameDt;
      var guard = 0;
      while (accumulator >= FIXED_DT && guard < 20) {
        if (typeof SKY.stepFlight === 'function') {
          try { SKY.stepFlight(state, inp, FIXED_DT, world); } catch (err) { break; }
        }
        if (mission && typeof mission.update === 'function') {
          var evs = [];
          try { evs = mission.update(state, FIXED_DT) || []; } catch (err) { evs = []; }
          handleMissionEvents(evs);
        }
        accumulator -= FIXED_DT;
        guard++;
      }
      if (guard >= 20) accumulator = 0;
    }

    // Sync aircraft + cockpit + camera.
    if (aircraft.group && state.position) {
      aircraft.group.position.set(state.position.x, state.position.y, state.position.z);
      if (state.quaternion) aircraft.group.quaternion.copy(state.quaternion);
    }
    if (aircraft && typeof aircraft.update === 'function') {
      try { aircraft.update(frameDt, state.throttle || 0); } catch (err) { /* visual only */ }
    }
    if (sky && typeof sky.update === 'function') {
      try { sky.update(frameDt, elapsedT); } catch (err) { /* visual only */ }
    }
    if (cockpit && typeof cockpit.update === 'function') {
      try { cockpit.update(state); } catch (err) { /* visual only */ }
    }
    colourRingMeshes(ringMeshes, mission ? (mission.nextRingIndex || 0) : 0, elapsedT);
    if (cameraRig && typeof cameraRig.update === 'function') {
      try { cameraRig.update(state, aircraft.group, frameDt); } catch (err) { /* camera optional */ }
      // Hide the canopy glass from inside so the cockpit view stays clear.
      try {
        var canopyMesh = aircraft.group && aircraft.group.getObjectByName('canopy');
        if (canopyMesh) canopyMesh.visible = cameraRig.mode !== 'cockpit';
      } catch (err) { /* canopy optional */ }
    }

    // Crash / landing handling.
    if (!shotMode && !ended) {
      if (state.crashed) {
        endFlight('crash');
      } else if (mission && typeof mission.isComplete === 'function' && mission.isComplete(state)) {
        endFlight('complete');
      }
      if (state.landed && !wasLanded) {
        state.fuel = 100; // refuel on successful landing
        if (mission && mission.id !== 'landing') {
          if (hud) hud.showMessage('Landed — refuelled to 100%', 2400);
        }
      }
    }
    wasLanded = !!state.landed;

    if (audio && typeof audio.setEngine === 'function' && audioStarted) {
      try { audio.setEngine(state.throttle || 0, state.speed || 0); } catch (err) { /* audio optional */ }
    }
    if (hud) {
      hud.update(state, {
        title: mission ? mission.title : 'SKYFORGE',
        statusText: (mission && typeof mission.statusText === 'function') ? mission.statusText() : '',
        elapsed: mission ? (mission.elapsed || 0) : 0,
        score: (mission && typeof mission.score === 'function') ? mission.score(state) : 0
      });
    }

    renderer.render(scene, camera);

    if (shotMode) {
      shotCtx.shotFrames = (shotCtx.shotFrames || 0) + 1;
      if (shotCtx.shotFrames >= 30) window.__shotReady = true;
    }
  }
  requestAnimationFrame(frame);
}

SKY.boot = bootSkyforge;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootSkyforge);
} else {
  bootSkyforge();
}
