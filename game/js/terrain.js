// terrain.js — Procedural island world for Skyforge Flight.
// Classic script. Uses global THREE. All public API lives on window.SKY.
// Deterministic: seeded RNG (seed 1234) so screenshots are reproducible.
(function () {
  'use strict';
  window.SKY = window.SKY || {};

  // ---------------------------------------------------------------------------
  // Seeded RNG (mulberry32) — deterministic across runs.
  // ---------------------------------------------------------------------------
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rng = mulberry32(1234);

  // Value-noise with a seeded permutation table (deterministic, tileable-ish).
  var perm = new Uint8Array(512);
  (function initPermutation() {
    var p = new Uint8Array(256);
    var i, j, tmp;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) {
      j = Math.floor(rng() * (i + 1));
      tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();

  function hash2(ix, iz) {
    return perm[(perm[ix & 255] + iz) & 255] / 255;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function valueNoise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var sx = smooth(fx), sz = smooth(fz);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }
  function fbm(x, z, octaves) {
    var sum = 0, amp = 0.5, freq = 1, norm = 0, i;
    for (i = 0; i < octaves; i++) {
      sum += valueNoise(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.5; freq *= 2.03;
    }
    return sum / norm; // 0..1
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------------------------------------------------------------------------
  // World layout constants.
  // Coordinate system: X east, Z south (so -Z is north), Y up. Sea level y=0.
  // Runway heading: yaw in radians; 0 = takeoff toward -Z (north), matching
  // the aircraft model whose nose points -Z at zero yaw.
  // ---------------------------------------------------------------------------
  var RUNWAY = {
    x: 0,
    z: 1050,
    heading: 0,
    length: 900,
    width: 45,
    elevation: 12
  };

  var BOUNDS = { minX: -4000, maxX: 4000, minZ: -4000, maxZ: 4000, ceiling: 1200 };

  // Runway endpoints (centreline), used for terrain flattening.
  function runwayEndpoints() {
    var dx = Math.sin(RUNWAY.heading);
    var dz = -Math.cos(RUNWAY.heading);
    var hl = RUNWAY.length / 2;
    return {
      ax: RUNWAY.x - dx * hl, az: RUNWAY.z - dz * hl,
      bx: RUNWAY.x + dx * hl, bz: RUNWAY.z + dz * hl
    };
  }

  function distanceToRunwaySegment(x, z) {
    var e = runwayEndpoints();
    var abx = e.bx - e.ax, abz = e.bz - e.az;
    var len2 = abx * abx + abz * abz;
    var t = len2 > 0 ? ((x - e.ax) * abx + (z - e.az) * abz) / len2 : 0;
    t = clamp(t, 0, 1);
    var px = e.ax + abx * t, pz = e.az + abz * t;
    var ddx = x - px, ddz = z - pz;
    return Math.sqrt(ddx * ddx + ddz * ddz);
  }

  // ---------------------------------------------------------------------------
  // terrainHeightAt(x, z) — analytic height in metres. The terrain mesh is
  // displaced with exactly this function, so physics and visuals agree.
  // ---------------------------------------------------------------------------
  function terrainHeightAt(x, z) {
    var dist = Math.sqrt(x * x + z * z);
    // Island falloff: full height inside ~1500 m, sinking to seabed by 3200 m.
    var falloff = clamp(1 - (dist - 1400) / 1800, 0, 1);
    falloff = falloff * falloff * (3 - 2 * falloff);

    // Mountain massif toward the north-west, gentler hills elsewhere.
    var ridge = fbm(x * 0.00045 + 7.3, z * 0.00045 + 2.9, 5);
    var hills = fbm(x * 0.0016 + 1.7, z * 0.0016 + 4.2, 4);
    var detail = fbm(x * 0.008 + 9.1, z * 0.008 + 0.4, 3);

    var peakBias = clamp(1 - Math.sqrt((x + 700) * (x + 700) + (z + 900) * (z + 900)) / 2600, 0, 1);
    var mountains = Math.pow(ridge, 2.2) * 420 * (0.35 + 0.65 * peakBias);
    var rolling = hills * 55;
    var micro = (detail - 0.5) * 6;

    var h = (mountains + rolling + micro) * falloff;
    // Seabed below sea level away from the island.
    h = lerp(-28, h, clamp(falloff * 1.6, 0, 1));
    if (dist < 1400 && h < 2) h = 2 + hills * 4; // keep island interior dry

    // Flatten an apron around the runway so the strip sits level.
    var dRun = distanceToRunwaySegment(x, z);
    var flatInner = RUNWAY.width * 0.5 + 60;
    var flatOuter = flatInner + 260;
    if (dRun < flatOuter) {
      var t = clamp((dRun - flatInner) / (flatOuter - flatInner), 0, 1);
      t = t * t * (3 - 2 * t);
      h = lerp(RUNWAY.elevation, h, t);
    }
    return h;
  }

  // Ring course: 8 rings looping over the island, normals facing along travel.
  function buildRingCourse() {
    var defs = [
      { x: 0,     y: 140, z: 150,   r: 30 },
      { x: -650,  y: 220, z: -350,  r: 28 },
      { x: -1150, y: 330, z: -1100, r: 26 },
      { x: -250,  y: 430, z: -1750, r: 26 },
      { x: 750,   y: 360, z: -1450, r: 28 },
      { x: 1250,  y: 240, z: -550,  r: 28 },
      { x: 950,   y: 160, z: 450,   r: 30 },
      { x: 350,   y: 120, z: 950,   r: 32 }
    ];
    var rings = defs.map(function (d) {
      return { position: new THREE.Vector3(d.x, d.y, d.z), radius: d.r, normal: new THREE.Vector3(0, 0, 1) };
    });
    for (var i = 0; i < rings.length; i++) {
      var next = rings[(i + 1) % rings.length].position;
      rings[i].normal.copy(next).sub(rings[i].position).normalize();
    }
    return rings;
  }

  SKY.world = {
    terrainHeightAt: terrainHeightAt,
    runway: RUNWAY,
    rings: buildRingCourse(),
    bounds: BOUNDS
  };

  // ---------------------------------------------------------------------------
  // buildIslandTerrain() — heightfield mesh with vertex colours.
  // ---------------------------------------------------------------------------
  function buildIslandTerrain() {
    var size = 8000;
    var segments = 180;
    var geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var sand = new THREE.Color(0xd9c28a);
    var grass = new THREE.Color(0x5da24a);
    var forest = new THREE.Color(0x3d7a38);
    var rock = new THREE.Color(0x8a8578);
    var snow = new THREE.Color(0xf4f7fa);
    var seabed = new THREE.Color(0x9a8f6a);
    var c = new THREE.Color();
    var i, x, z, h, hx, hz, slope;

    for (i = 0; i < pos.count; i++) {
      x = pos.getX(i); z = pos.getZ(i);
      h = terrainHeightAt(x, z);
      pos.setY(i, h);
    }
    geo.computeVertexNormals();
    var nrm = geo.attributes.normal;
    for (i = 0; i < pos.count; i++) {
      x = pos.getX(i); z = pos.getZ(i); h = pos.getY(i);
      slope = 1 - nrm.getY(i); // 0 flat, 1 vertical
      if (h < 0.5) c.copy(seabed);
      else if (h < 4) c.copy(sand);
      else if (h < 70) c.copy(grass).lerp(forest, clamp(fbm(x * 0.004, z * 0.004, 3), 0, 1));
      else if (h < 240) c.copy(forest).lerp(rock, clamp((h - 70) / 170, 0, 1));
      else c.copy(rock).lerp(snow, clamp((h - 240) / 90, 0, 1));
      if (slope > 0.45 && h > 4) c.lerp(rock, clamp((slope - 0.45) * 2.2, 0, 0.85));
      if (h > 300) c.lerp(snow, 0.6);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'islandTerrain';
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // buildSea() — flat ocean plane at sea level.
  // ---------------------------------------------------------------------------
  function buildSea() {
    var geo = new THREE.PlaneGeometry(24000, 24000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshPhongMaterial({
      color: 0x1f6fb4, specular: 0x99ccff, shininess: 90, transparent: true, opacity: 0.92
    });
    var sea = new THREE.Mesh(geo, mat);
    sea.position.y = 0;
    sea.name = 'sea';
    return sea;
  }

  // ---------------------------------------------------------------------------
  // buildRunwayStrip() — asphalt strip with painted markings (canvas texture).
  // ---------------------------------------------------------------------------
  function makeRunwayTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 1024;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3a3f45'; ctx.fillRect(0, 0, 256, 1024);
    // subtle asphalt noise
    var r = mulberry32(77);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (var i = 0; i < 900; i++) ctx.fillRect(r() * 256, r() * 1024, 2, 2);
    // edge lines
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(10, 0, 6, 1024); ctx.fillRect(240, 0, 6, 1024);
    // threshold piano keys (both ends)
    var k;
    for (k = 0; k < 6; k++) {
      ctx.fillRect(28 + k * 36, 18, 20, 90);
      ctx.fillRect(28 + k * 36, 1024 - 108, 20, 90);
    }
    // centreline dashes
    for (var y = 140; y < 1024 - 140; y += 90) ctx.fillRect(122, y, 12, 52);
    // runway numbers
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('36', 128, 190);
    ctx.save();
    ctx.translate(128, 1024 - 150); ctx.rotate(Math.PI);
    ctx.fillText('18', 0, 40);
    ctx.restore();
    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }

  function buildRunwayStrip() {
    var group = new THREE.Group();
    group.name = 'runway';
    var geo = new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshLambertMaterial({ map: makeRunwayTexture() });
    var strip = new THREE.Mesh(geo, mat);
    strip.position.set(RUNWAY.x, RUNWAY.elevation + 0.15, RUNWAY.z);
    strip.rotation.y = -RUNWAY.heading;
    group.add(strip);

    // Threshold marker cones + windsock for a readable airfield.
    var coneGeo = new THREE.ConeGeometry(1.2, 2.6, 8);
    var coneMat = new THREE.MeshLambertMaterial({ color: 0xff7722 });
    var e = runwayEndpoints();
    var offs = [-RUNWAY.width / 2 - 4, RUNWAY.width / 2 + 4];
    var px = Math.cos(RUNWAY.heading), pz = Math.sin(RUNWAY.heading);
    [e, { ax: e.bx, az: e.bz }].forEach(function (end, idx) {
      var cx = idx === 0 ? end.ax : end.ax, cz = idx === 0 ? end.az : end.az;
      offs.forEach(function (o) {
        var cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(cx + px * o, RUNWAY.elevation + 1.3, cz + pz * o);
        group.add(cone);
      });
    });

    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 9, 6),
      new THREE.MeshLambertMaterial({ color: 0xdddddd })
    );
    pole.position.set(RUNWAY.x + 70, RUNWAY.elevation + 4.5, RUNWAY.z - 120);
    group.add(pole);
    var sock = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 4.2, 8),
      new THREE.MeshLambertMaterial({ color: 0xff8833 })
    );
    sock.rotation.z = Math.PI / 2;
    sock.position.set(RUNWAY.x + 72.4, RUNWAY.elevation + 8.4, RUNWAY.z - 120);
    group.add(sock);
    return group;
  }

  // ---------------------------------------------------------------------------
  // scatterTreesAndBuildings() — cheap instanced props (seeded placement).
  // ---------------------------------------------------------------------------
  function scatterTreesAndBuildings(scene) {
    var localRng = mulberry32(1234);
    var dummy = new THREE.Object3D();

    // --- Trees: instanced trunk + canopy cones ---
    var treeCount = 650;
    var trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.2, 5);
    trunkGeo.translate(0, 1.6, 0);
    var canopyGeo = new THREE.ConeGeometry(3.2, 8.5, 7);
    canopyGeo.translate(0, 7.2, 0);
    var trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), treeCount);
    var canopies = new THREE.InstancedMesh(canopyGeo, new THREE.MeshLambertMaterial({ color: 0x2f7a33 }), treeCount);
    var placed = 0, guard = 0;
    while (placed < treeCount && guard < treeCount * 30) {
      guard++;
      var tx = (localRng() * 2 - 1) * 2900;
      var tz = (localRng() * 2 - 1) * 2900;
      var th = terrainHeightAt(tx, tz);
      if (th < 4 || th > 210) continue;
      if (distanceToRunwaySegment(tx, tz) < 120) continue;
      var s = 0.8 + localRng() * 0.9;
      dummy.position.set(tx, th - 0.3, tz);
      dummy.rotation.set(0, localRng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.9 + localRng() * 0.4), s);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      canopies.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed; canopies.count = placed;
    scene.add(trunks); scene.add(canopies);

    // --- Buildings: instanced boxes, a small town near the runway + farms ---
    var buildingCount = 90;
    var boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0);
    var buildings = new THREE.InstancedMesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), buildingCount);
    var palette = [0xe8e0d0, 0xd9c9a8, 0xc4d4e0, 0xe0b8a0, 0xf0f0f0, 0xb8c8b0].map(function (hex) { return new THREE.Color(hex); });
    var bPlaced = 0; guard = 0;
    while (bPlaced < buildingCount && guard < buildingCount * 40) {
      guard++;
      var inTown = bPlaced < 55;
      var bx = inTown ? 180 + (localRng() * 2 - 1) * 340 : (localRng() * 2 - 1) * 2200;
      var bz = inTown ? RUNWAY.z + (localRng() * 2 - 1) * 420 : (localRng() * 2 - 1) * 2200;
      var bh = terrainHeightAt(bx, bz);
      if (bh < 3 || bh > 120) continue;
      if (distanceToRunwaySegment(bx, bz) < 90) continue;
      var w = 10 + localRng() * 18, d = 10 + localRng() * 16, ht = 6 + localRng() * (inTown ? 26 : 10);
      dummy.position.set(bx, bh - 0.4, bz);
      dummy.rotation.set(0, Math.floor(localRng() * 4) * Math.PI / 2 + (localRng() - 0.5) * 0.3, 0);
      dummy.scale.set(w, ht, d);
      dummy.updateMatrix();
      buildings.setMatrixAt(bPlaced, dummy.matrix);
      buildings.setColorAt(bPlaced, palette[Math.floor(localRng() * palette.length)]);
      bPlaced++;
    }
    buildings.count = bPlaced;
    scene.add(buildings);

    // --- Hangars by the runway ---
    var hangarMat = new THREE.MeshLambertMaterial({ color: 0x9fb4c4 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0x5a6b7a });
    [-260, -120, 40].forEach(function (dz) {
      var hangar = new THREE.Group();
      var body = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 26), hangarMat);
      body.position.y = 5.5;
      var roof = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 34, 12, 1, false, 0, Math.PI), roofMat);
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
      roof.position.y = 11;
      hangar.add(body); hangar.add(roof);
      hangar.position.set(RUNWAY.x - 85, RUNWAY.elevation, RUNWAY.z + dz);
      scene.add(hangar);
    });
  }

  // ---------------------------------------------------------------------------
  // buildRingMeshes() — visible torus gates for the course (flight logic in
  // other files reads SKY.world.rings; these are just the visuals).
  // ---------------------------------------------------------------------------
  function buildRingMeshes() {
    var group = new THREE.Group();
    group.name = 'ringCourse';
    SKY.world.rings.forEach(function (ring, i) {
      var geo = new THREE.TorusGeometry(ring.radius, 1.6, 10, 40);
      var mat = new THREE.MeshBasicMaterial({ color: i === 0 ? 0x33ff88 : 0xffcc33 });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(ring.position);
      mesh.lookAt(ring.position.clone().add(ring.normal));
      mesh.userData.ringIndex = i;
      group.add(mesh);
    });
    return group;
  }

  // ---------------------------------------------------------------------------
  // SKY.buildWorld(scene) — assemble terrain, sea, runway, props, rings.
  // ---------------------------------------------------------------------------
  SKY.buildWorld = function buildWorld(scene) {
    scene.add(buildIslandTerrain());
    scene.add(buildSea());
    scene.add(buildRunwayStrip());
    scatterTreesAndBuildings(scene);
    scene.add(buildRingMeshes());
    return SKY.world;
  };

  // Expose helpers for the judge outline / debugging.
  SKY._terrain = {
    buildIslandTerrain: buildIslandTerrain,
    buildSea: buildSea,
    buildRunwayStrip: buildRunwayStrip,
    scatterTreesAndBuildings: scatterTreesAndBuildings,
    buildRingMeshes: buildRingMeshes
  };
})();
