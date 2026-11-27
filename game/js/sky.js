// sky.js — Daytime sky, lighting and drifting clouds for Skyforge Flight.
// Classic script. Uses global THREE. Public API on window.SKY.
// Deterministic cloud placement via seeded RNG (seed 1234).
(function () {
  'use strict';
  window.SKY = window.SKY || {};

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------------------
  // buildGradientSkyDome() — big inverted sphere with a vertical gradient
  // shader: deep blue at zenith, pale horizon, warm tint near the sun.
  // ---------------------------------------------------------------------------
  function buildGradientSkyDome() {
    var geo = new THREE.SphereGeometry(9000, 24, 16);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2f7fe0) },
        horizonColor: { value: new THREE.Color(0xcfe8ff) },
        bottomColor: { value: new THREE.Color(0x9fc8e8) },
        sunDirection: { value: new THREE.Vector3(0.45, 0.62, -0.35).normalize() },
        sunColor: { value: new THREE.Color(0xfff2cc) }
      },
      vertexShader: [
        'varying vec3 vWorldDirection;',
        'void main() {',
        '  vWorldDirection = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 topColor;',
        'uniform vec3 horizonColor;',
        'uniform vec3 bottomColor;',
        'uniform vec3 sunDirection;',
        'uniform vec3 sunColor;',
        'varying vec3 vWorldDirection;',
        'void main() {',
        '  float h = clamp(vWorldDirection.y, -1.0, 1.0);',
        '  vec3 col = h >= 0.0 ? mix(horizonColor, topColor, pow(h, 0.55))',
        '                      : mix(horizonColor, bottomColor, pow(-h, 0.6));',
        '  float sunAmount = pow(max(dot(normalize(vWorldDirection), sunDirection), 0.0), 220.0);',
        '  col += sunColor * sunAmount * 0.9;',
        '  float glow = pow(max(dot(normalize(vWorldDirection), sunDirection), 0.0), 6.0);',
        '  col += sunColor * glow * 0.12;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    var dome = new THREE.Mesh(geo, mat);
    dome.name = 'skyDome';
    dome.renderOrder = -10;
    return dome;
  }

  // ---------------------------------------------------------------------------
  // buildSunAndAmbientLights(scene) — bright midday sun + sky bounce.
  // ---------------------------------------------------------------------------
  function buildSunAndAmbientLights(scene) {
    var sun = new THREE.DirectionalLight(0xfff3d6, 1.35);
    sun.position.set(2600, 3600, -2000);
    sun.name = 'sunLight';
    scene.add(sun);

    var hemi = new THREE.HemisphereLight(0xbfe0ff, 0x7a9a5a, 0.75);
    hemi.name = 'hemisphereLight';
    scene.add(hemi);

    var ambient = new THREE.AmbientLight(0xffffff, 0.18);
    ambient.name = 'ambientLight';
    scene.add(ambient);
    return { sun: sun, hemisphere: hemi, ambient: ambient };
  }

  // ---------------------------------------------------------------------------
  // buildCloudField() — ~25 clouds, each a cluster of flattened white spheres.
  // Returns the group plus per-cloud drift speeds for the update loop.
  // ---------------------------------------------------------------------------
  function buildCloudField() {
    var rng = mulberry32(1234);
    var group = new THREE.Group();
    group.name = 'cloudField';
    var cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, opacity: 0.88, emissive: 0x555555
    });
    var sphereGeo = new THREE.SphereGeometry(1, 10, 8);
    var clouds = [];
    var cloudCount = 25;

    for (var i = 0; i < cloudCount; i++) {
      var cloud = new THREE.Group();
      var puffs = 4 + Math.floor(rng() * 4); // 4..7 puffs
      for (var p = 0; p < puffs; p++) {
        var puff = new THREE.Mesh(sphereGeo, cloudMat);
        var r = 45 + rng() * 85;
        puff.scale.set(r, r * (0.32 + rng() * 0.15), r * (0.7 + rng() * 0.4));
        puff.position.set((rng() - 0.5) * 260, (rng() - 0.5) * 26, (rng() - 0.5) * 150);
        cloud.add(puff);
      }
      cloud.position.set(
        (rng() * 2 - 1) * 5200,
        620 + rng() * 420,
        (rng() * 2 - 1) * 5200
      );
      cloud.userData.driftSpeed = 6 + rng() * 9; // m/s eastward
      group.add(cloud);
      clouds.push(cloud);
    }
    return { group: group, clouds: clouds };
  }

  // ---------------------------------------------------------------------------
  // SKY.buildSky(scene) — sky dome, lights, clouds, fog. Returns { update }.
  // update(dt, t) drifts clouds slowly eastward and wraps them around.
  // ---------------------------------------------------------------------------
  SKY.buildSky = function buildSky(scene) {
    scene.background = new THREE.Color(0x87bfe8);
    scene.fog = new THREE.Fog(0xcfe4f5, 3500, 11000);

    var dome = buildGradientSkyDome();
    scene.add(dome);
    var lights = buildSunAndAmbientLights(scene);
    var field = buildCloudField();
    scene.add(field.group);

    var wrap = 5600;
    function update(dt, t) {
      var i, cloud;
      for (i = 0; i < field.clouds.length; i++) {
        cloud = field.clouds[i];
        cloud.position.x += cloud.userData.driftSpeed * dt;
        // gentle bob so the sky never looks frozen
        cloud.position.y += Math.sin(t * 0.05 + i * 1.7) * dt * 1.2;
        if (cloud.position.x > wrap) cloud.position.x = -wrap;
      }
      // keep the dome centred on the origin (camera moves inside it)
      dome.position.set(0, 0, 0);
    }

    return { update: update, sun: lights.sun, clouds: field.clouds, dome: dome };
  };

  SKY._sky = {
    buildGradientSkyDome: buildGradientSkyDome,
    buildSunAndAmbientLights: buildSunAndAmbientLights,
    buildCloudField: buildCloudField
  };
})();
