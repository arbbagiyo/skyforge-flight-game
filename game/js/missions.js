// SKYFORGE — Missions: ring course, landing challenge, free flight. Classic script.
window.SKY = window.SKY || {};

SKY.MISSIONS = [
  {
    id: 'rings',
    title: 'RING COURSE',
    briefing: 'Fly through every glowing ring in order. Green is next, orange is upcoming, grey is done. Fastest time wins.'
  },
  {
    id: 'landing',
    title: 'LANDING CHALLENGE',
    briefing: 'Take off from the strip, climb above 150 m, then land back on the runway. Smooth touchdown, big score.'
  },
  {
    id: 'free',
    title: 'FREE FLIGHT',
    briefing: 'No fail state. Explore the island, practice approaches, and count your smooth landings.'
  }
];

function skyforgeMissionDef(id) {
  for (var i = 0; i < SKY.MISSIONS.length; i++) {
    if (SKY.MISSIONS[i].id === id) return SKY.MISSIONS[i];
  }
  return SKY.MISSIONS[2];
}

function readSkyforgeBest(id) {
  try {
    var raw = window.localStorage.getItem('skyforge_best_' + id);
    if (raw === null || raw === undefined) return null;
    var v = parseFloat(raw);
    return isFinite(v) ? v : null;
  } catch (err) { return null; }
}

function writeSkyforgeBest(id, value) {
  try { window.localStorage.setItem('skyforge_best_' + id, String(value)); } catch (err) { /* storage unavailable */ }
}

function runwaySpawnForWorld(world, airborne) {
  var r = (world && world.runway) ? world.runway : { x: 0, z: 0, heading: 0, length: 600, width: 30, elevation: 5 };
  var headingRad = (r.heading || 0) * Math.PI / 180;
  var back = (r.length || 600) * 0.38;
  var x = (r.x || 0) - Math.sin(headingRad) * back;
  var z = (r.z || 0) - Math.cos(headingRad) * back;
  return {
    position: (typeof THREE !== 'undefined') ? new THREE.Vector3(x, (r.elevation || 0) + 1.2, z) : { x: x, y: (r.elevation || 0) + 1.2, z: z },
    headingDeg: r.heading || 0,
    speed: airborne ? 45 : 0,
    throttle: airborne ? 0.7 : 0,
    altitudeM: airborne ? 120 : 0
  };
}

function checkRingPass(state, ring, prevPos) {
  if (!state || !state.position || !ring || !ring.position) return false;
  var p = state.position;
  var c = ring.position;
  var radius = ring.radius || 18;
  var dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
  var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist > radius * 1.6) return false;
  var n = ring.normal || { x: 0, y: 0, z: 1 };
  var nl = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z) || 1;
  var nx = n.x / nl, ny = n.y / nl, nz = n.z / nl;
  var sideNow = dx * nx + dy * ny + dz * nz;
  var radialSq = dist * dist - sideNow * sideNow;
  var radial = Math.sqrt(Math.max(0, radialSq));
  if (radial > radius) return false;
  if (prevPos) {
    var pdx = prevPos.x - c.x, pdy = prevPos.y - c.y, pdz = prevPos.z - c.z;
    var sidePrev = pdx * nx + pdy * ny + pdz * nz;
    if ((sidePrev <= 0 && sideNow >= 0) || (sidePrev >= 0 && sideNow <= 0)) return true;
    if (Math.abs(sideNow) < 4 && dist < radius) return true;
    return false;
  }
  return dist < radius;
}

function isOnRunway(state, world) {
  if (!state || !state.position || !world || !world.runway) return false;
  var r = world.runway;
  var headingRad = (r.heading || 0) * Math.PI / 180;
  var dx = state.position.x - (r.x || 0);
  var dz = state.position.z - (r.z || 0);
  var along = dx * Math.sin(headingRad) + dz * Math.cos(headingRad);
  var across = dx * Math.cos(headingRad) - dz * Math.sin(headingRad);
  var dy = state.position.y - (r.elevation || 0);
  return Math.abs(along) <= (r.length || 600) / 2 && Math.abs(across) <= (r.width || 30) / 2 + 6 && dy < 12;
}

SKY.createMission = function createMission(id, world) {
  var def = skyforgeMissionDef(id);
  var rings = (world && Array.isArray(world.rings)) ? world.rings : [];
  var mission = {
    id: def.id,
    title: def.title,
    briefing: def.briefing,
    spawn: runwaySpawnForWorld(world, false),
    elapsed: 0,
    nextRingIndex: 0,
    ringCount: rings.length,
    finished: false,
    finalTime: null,
    best: readSkyforgeBest(def.id),
    tookOff: false,
    reachedAltitude: false,
    landings: 0,
    airtime: 0,
    wasAirborne: false,
    prevPos: null
  };

  mission.statusText = function statusText() {
    if (mission.id === 'rings') {
      if (mission.finished) return 'Course complete!';
      return 'Ring ' + Math.min(mission.nextRingIndex + 1, Math.max(1, mission.ringCount)) + ' of ' + mission.ringCount + ' — fly through the green ring';
    }
    if (mission.id === 'landing') {
      if (mission.finished) return 'Landing complete!';
      if (!mission.tookOff) return 'Take off from the runway';
      if (!mission.reachedAltitude) return 'Climb above 150 m';
      return 'Land back on the runway';
    }
    return 'Explore freely — smooth landings: ' + mission.landings;
  };

  mission.update = function update(state, dt) {
    var events = [];
    if (!state || mission.finished) return events;
    mission.elapsed += (typeof dt === 'number' ? dt : 0);
    if (state.airborne) mission.airtime += (typeof dt === 'number' ? dt : 0);

    if (mission.id === 'rings') {
      var ring = rings[mission.nextRingIndex];
      if (ring && checkRingPass(state, ring, mission.prevPos)) {
        mission.nextRingIndex++;
        events.push({ type: 'ring', index: mission.nextRingIndex - 1, total: rings.length });
        if (mission.nextRingIndex >= rings.length) {
          mission.finished = true;
          mission.finalTime = mission.elapsed;
          if (mission.best === null || mission.finalTime < mission.best) {
            mission.best = mission.finalTime;
            writeSkyforgeBest(mission.id, mission.best);
          }
          events.push({ type: 'complete', time: mission.finalTime, best: mission.best });
        }
      }
    } else if (mission.id === 'landing') {
      if (state.airborne && (state.speed || 0) > 20) mission.tookOff = true;
      if (mission.tookOff && (state.altitudeM || 0) > 150) mission.reachedAltitude = true;
      if (mission.reachedAltitude && state.landed && isOnRunway(state, world)) {
        mission.finished = true;
        var sc = mission.score(state);
        if (mission.best === null || sc > mission.best) {
          mission.best = sc;
          writeSkyforgeBest(mission.id, mission.best);
        }
        events.push({ type: 'complete', score: sc, best: mission.best, landingScore: state.landingScore || 0 });
      }
    } else {
      // Free flight: count smooth landings (airborne -> on ground without crash).
      if (mission.wasAirborne && !state.airborne && !state.crashed && (state.onGround || state.landed)) {
        mission.landings++;
        events.push({ type: 'landing', count: mission.landings, landingScore: state.landingScore || 0 });
      }
      var sc2 = mission.score(state);
      if (mission.best === null || sc2 > mission.best) {
        mission.best = sc2;
        writeSkyforgeBest(mission.id, mission.best);
      }
    }

    mission.wasAirborne = !!state.airborne;
    if (state.position) {
      mission.prevPos = { x: state.position.x, y: state.position.y, z: state.position.z };
    }
    return events;
  };

  mission.isComplete = function isComplete(state) {
    if (mission.id === 'free') return false;
    return mission.finished;
  };

  mission.score = function score(state) {
    if (mission.id === 'rings') {
      var t = mission.finished ? (mission.finalTime || mission.elapsed) : mission.elapsed;
      var ringBonus = mission.nextRingIndex * 250;
      var timeScore = Math.max(0, 10000 - t * 40);
      return Math.round(ringBonus + (mission.finished ? timeScore : timeScore * 0.25));
    }
    if (mission.id === 'landing') {
      var ls = (state && typeof state.landingScore === 'number') ? state.landingScore : 0;
      var progress = (mission.tookOff ? 200 : 0) + (mission.reachedAltitude ? 300 : 0);
      return Math.round(progress + (mission.finished ? ls : ls * 0.5));
    }
    var ls2 = (state && typeof state.landingScore === 'number') ? state.landingScore : 0;
    return Math.round(mission.airtime * 10 + mission.landings * 500 + Math.min(500, ls2));
  };

  return mission;
};
