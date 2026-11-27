// aircraft.js — Low-poly propeller aeroplane + cockpit interior.
// Classic script. Uses global THREE. Public API on window.SKY.
// Aircraft convention: nose points -Z, origin at centre of mass,
// wingspan ~11 m, length ~8 m. Bright red/white original paint.
(function () {
  'use strict';
  window.SKY = window.SKY || {};

  var PAINT_RED = 0xd92b2b;
  var PAINT_WHITE = 0xf5f2ea;
  var PAINT_DARK = 0x2b2f36;
  var GLASS = 0x9fd4e8;

  function lambert(color) {
    return new THREE.MeshLambertMaterial({ color: color });
  }

  // ---------------------------------------------------------------------------
  // buildFuselage() — tapered body: wide at the cabin, narrow at the tail.
  // Built from a lathe-like stack of cylinders along the Z axis.
  // ---------------------------------------------------------------------------
  function buildFuselage() {
    var group = new THREE.Group();
    group.name = 'fuselage';
    var white = lambert(PAINT_WHITE);
    var red = lambert(PAINT_RED);

    // Nose cowling (red) — front of the plane, around z = -3.4 .. -2.2
    var nose = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.5, 12), red);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = -2.9;
    group.add(nose);

    // Cabin section (white) — widest part, z = -2.2 .. 0.6
    var cabin = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 2.8, 12), white);
    cabin.rotation.x = Math.PI / 2;
    cabin.position.z = -0.8;
    group.add(cabin);

    // Red cheatline stripe along the cabin sides.
    [-1, 1].forEach(function (side) {
      var stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 2.6), red);
      stripe.position.set(side * 0.84, -0.08, -0.8);
      group.add(stripe);
    });

    // Tapered tail cone (white) — z = 0.6 .. 3.6
    var tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.8, 3.0, 10), white);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 2.1;
    group.add(tail);

    // Red tail tip cap.
    var tip = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.35, 10), red);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 3.7;
    group.add(tip);

    return group;
  }

  // ---------------------------------------------------------------------------
  // buildMainWing() — low wing with red tips and hinged ailerons.
  // Returns { group, aileronL, aileronR } so controls can deflect them.
  // ---------------------------------------------------------------------------
  function buildMainWing() {
    var group = new THREE.Group();
    group.name = 'mainWing';
    var white = lambert(PAINT_WHITE);
    var red = lambert(PAINT_RED);

    var wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.22, 1.7), white);
    wing.position.set(0, -0.55, -0.55);
    group.add(wing);

    [-1, 1].forEach(function (side) {
      var tipCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 1.72), red);
      tipCap.position.set(side * 5.0, -0.55, -0.55);
      group.add(tipCap);
    });

    // Ailerons: thin trailing-edge panels pivoting on their front edge.
    function makeAileron(side) {
      var pivot = new THREE.Group();
      var panel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.55), red);
      panel.position.z = 0.28;
      pivot.add(panel);
      pivot.position.set(side * 3.6, -0.55, 0.3);
      group.add(pivot);
      return pivot;
    }
    var aileronL = makeAileron(-1);
    var aileronR = makeAileron(1);
    return { group: group, aileronL: aileronL, aileronR: aileronR };
  }

  // ---------------------------------------------------------------------------
  // buildTailUnit() — vertical fin + rudder, horizontal stabiliser + elevator.
  // Returns { group, rudder, elevator } for control deflection.
  // ---------------------------------------------------------------------------
  function buildTailUnit() {
    var group = new THREE.Group();
    group.name = 'tailUnit';
    var white = lambert(PAINT_WHITE);
    var red = lambert(PAINT_RED);

    // Horizontal stabiliser.
    var stab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 1.0), white);
    stab.position.set(0, 0.12, 3.35);
    group.add(stab);

    var elevatorPivot = new THREE.Group();
    var elevator = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 0.5), red);
    elevator.position.z = 0.26;
    elevatorPivot.add(elevator);
    elevatorPivot.position.set(0, 0.12, 3.85);
    group.add(elevatorPivot);

    // Vertical fin (swept look via a rotated box) + rudder.
    var fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 1.3), red);
    fin.position.set(0, 0.95, 3.2);
    fin.rotation.x = -0.18;
    group.add(fin);

    var rudderPivot = new THREE.Group();
    var rudder = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.6), white);
    rudder.position.z = 0.3;
    rudderPivot.add(rudder);
    rudderPivot.position.set(0, 0.9, 3.85);
    group.add(rudderPivot);

    return { group: group, rudder: rudderPivot, elevator: elevatorPivot };
  }

  // ---------------------------------------------------------------------------
  // buildPropeller() — spinner cone + two blades + translucent blur disc.
  // Spins around the Z axis (facing -Z). Disc fades in with throttle.
  // ---------------------------------------------------------------------------
  function buildPropeller() {
    var group = new THREE.Group();
    group.name = 'propeller';
    var dark = lambert(PAINT_DARK);

    var spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), lambert(PAINT_RED));
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.3;
    group.add(spinner);

    var blades = new THREE.Group();
    blades.name = 'propellerBlades';
    [-1, 1].forEach(function (side) {
      var blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.15, 0.06), dark);
      blade.position.y = side * 0.62;
      blade.rotation.x = 0.35; // pitch twist hint
      blades.add(blade);
      var tipPaint = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.07), lambert(0xffcc33));
      tipPaint.position.y = side * 1.12;
      blades.add(tipPaint);
    });
    group.add(blades);

    var disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.28, 24),
      new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.0, side: THREE.DoubleSide })
    );
    disc.name = 'propellerDisc';
    group.add(disc);

    group.position.z = -3.85;
    return { group: group, blades: blades, disc: disc };
  }

  // ---------------------------------------------------------------------------
  // buildLandingGear() — fixed tricycle gear: two mains + nose wheel.
  // Wheel bottoms sit at y = -1.35 so the parked plane rests on the runway.
  // ---------------------------------------------------------------------------
  function buildLandingGear() {
    var group = new THREE.Group();
    group.name = 'landingGear';
    var strutMat = lambert(0x8a9199);
    var tyreMat = lambert(0x1c1e22);
    var hubMat = lambert(0xd8dde2);

    function wheel(x, y, z, radius) {
      var w = new THREE.Group();
      var tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.22, 12), tyreMat);
      tyre.rotation.z = Math.PI / 2;
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, 0.24, 8), hubMat);
      hub.rotation.z = Math.PI / 2;
      w.add(tyre); w.add(hub);
      w.position.set(x, y, z);
      return w;
    }

    [-1, 1].forEach(function (side) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 6), strutMat);
      strut.position.set(side * 1.35, -0.85, -0.35);
      strut.rotation.z = side * 0.25;
      group.add(strut);
      group.add(wheel(side * 1.5, -1.05, -0.35, 0.3));
    });

    var noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), strutMat);
    noseStrut.position.set(0, -0.9, -2.75);
    group.add(noseStrut);
    group.add(wheel(0, -1.12, -2.75, 0.23));

    return group;
  }

  // ---------------------------------------------------------------------------
  // buildCanopy() — bubble canopy over the cabin.
  // ---------------------------------------------------------------------------
  function buildCanopy() {
    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.78, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshPhongMaterial({ color: GLASS, transparent: true, opacity: 0.55, shininess: 120, specular: 0xffffff })
    );
    canopy.scale.set(0.95, 0.8, 1.7);
    canopy.position.set(0, 0.55, -0.95);
    canopy.name = 'canopy';
    return canopy;
  }

  // ---------------------------------------------------------------------------
  // buildPropellerPlane() — assemble the whole aeroplane.
  // Returns control-surface refs used by setControlsVisual / update.
  // ---------------------------------------------------------------------------
  function buildPropellerPlane() {
    var group = new THREE.Group();
    group.name = 'aircraft';

    group.add(buildFuselage());
    var wing = buildMainWing();
    group.add(wing.group);
    var tail = buildTailUnit();
    group.add(tail.group);
    var prop = buildPropeller();
    group.add(prop.group);
    group.add(buildLandingGear());
    group.add(buildCanopy());

    // Wing struts (high-wing look is avoided; small fairings at the roots).
    [-1, 1].forEach(function (side) {
      var fairing = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 1.9), lambert(PAINT_RED));
      fairing.position.set(side * 0.9, -0.55, -0.55);
      group.add(fairing);
    });

    return {
      group: group,
      propeller: prop.group,
      propellerBlades: prop.blades,
      propellerDisc: prop.disc,
      aileronL: wing.aileronL,
      aileronR: wing.aileronR,
      elevator: tail.elevator,
      rudder: tail.rudder
    };
  }

  // ---------------------------------------------------------------------------
  // SKY.buildAircraft(scene) — add the plane to the scene.
  // Returns { group, propeller, setControlsVisual, update }.
  //   setControlsVisual(pitchInput, rollInput): inputs in -1..1; deflects
  //     elevator/ailerons so the player sees their inputs on the airframe.
  //   update(dt, throttle): throttle 0..1; spins the propeller, fades the
  //     blur disc in as RPM rises.
  // ---------------------------------------------------------------------------
  SKY.buildAircraft = function buildAircraft(scene) {
    var plane = buildPropellerPlane();
    scene.add(plane.group);

    var propAngle = 0;
    var pitchVis = 0, rollVis = 0;

    function setControlsVisual(pitchInput, rollInput) {
      pitchVis = THREE.MathUtils.clamp(pitchInput || 0, -1, 1);
      rollVis = THREE.MathUtils.clamp(rollInput || 0, -1, 1);
    }

    function update(dt, throttle) {
      var thr = THREE.MathUtils.clamp(throttle || 0, 0, 1);
      // Smooth control surfaces toward the commanded deflection.
      var k = Math.min(1, dt * 10);
      var targetElevator = -pitchVis * 0.45;
      var targetAileron = rollVis * 0.5;
      plane.elevator.rotation.x += (targetElevator - plane.elevator.rotation.x) * k;
      plane.aileronL.rotation.x += (-targetAileron - plane.aileronL.rotation.x) * k;
      plane.aileronR.rotation.x += (targetAileron - plane.aileronR.rotation.x) * k;
      plane.rudder.rotation.y += (rollVis * 0.25 - plane.rudder.rotation.y) * k;

      // Propeller: idle creep + throttle-driven spin (rad/s).
      propAngle += dt * (4 + thr * 160);
      plane.propellerBlades.rotation.z = propAngle;
      plane.propellerDisc.material.opacity = thr * 0.28;
      plane.propellerBlades.visible = thr < 0.85;
    }

    return {
      group: plane.group,
      propeller: plane.propeller,
      setControlsVisual: setControlsVisual,
      update: update
    };
  };

  // ---------------------------------------------------------------------------
  // buildCockpitInterior() — panel, gauges, yoke, glareshield, windshield frame.
  // Gauge faces are blank 256x256 CanvasTextures; cockpit.js redraws them.
  // group.userData.gauges = { alt, spd, hdg, horizon, fuel } (meshes).
  // ---------------------------------------------------------------------------
  function makeGaugeFace(name) {
    var canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 248);
    var tex = new THREE.CanvasTexture(canvas);
    var mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.19, 0.19),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    mesh.name = name;
    mesh.userData.canvas = canvas;
    mesh.userData.texture = tex;
    return mesh;
  }

  function buildCockpitInterior() {
    var group = new THREE.Group();
    group.name = 'cockpitInterior';
    var panelMat = lambert(0x23262c);
    var trimMat = lambert(PAINT_RED);

    // Main instrument panel (faces the pilot, +Z toward viewer when seated).
    var panel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.52, 0.08), panelMat);
    panel.position.set(0, -0.08, -0.62);
    panel.name = 'instrumentPanel';
    group.add(panel);

    // Glareshield on top of the panel.
    var glare = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.3), lambert(0x17191e));
    glare.position.set(0, 0.2, -0.55);
    glare.name = 'glareshield';
    group.add(glare);

    // Red trim strip.
    var trim = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.02), trimMat);
    trim.position.set(0, -0.3, -0.575);
    group.add(trim);

    // Five gauges: horizon centre, altimeter + airspeed flanking, heading
    // below centre, fuel on the right.
    var gauges = {
      horizon: makeGaugeFace('gaugeHorizon'),
      alt: makeGaugeFace('gaugeAlt'),
      spd: makeGaugeFace('gaugeSpd'),
      hdg: makeGaugeFace('gaugeHdg'),
      fuel: makeGaugeFace('gaugeFuel')
    };
    gauges.horizon.position.set(0, 0.02, -0.575);
    gauges.alt.position.set(0.26, 0.02, -0.575);
    gauges.spd.position.set(-0.26, 0.02, -0.575);
    gauges.hdg.position.set(0, -0.22, -0.575);
    gauges.fuel.position.set(0.44, -0.2, -0.575);
    gauges.fuel.scale.set(0.7, 0.7, 1);
    Object.keys(gauges).forEach(function (key) { group.add(gauges[key]); });
    group.userData.gauges = gauges;

    // Yoke: column + two-horn wheel in front of the panel.
    var yoke = new THREE.Group();
    yoke.name = 'yoke';
    var column = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), panelMat);
    column.rotation.x = Math.PI / 2.6;
    column.position.z = -0.12;
    yoke.add(column);
    var wheelMat = lambert(0x111318);
    var hub = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), wheelMat);
    yoke.add(hub);
    [-1, 1].forEach(function (side) {
      var horn = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.045), wheelMat);
      horn.position.set(side * 0.14, 0.02, 0);
      horn.rotation.z = side * -0.25;
      yoke.add(horn);
      var grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.045), wheelMat);
      grip.position.set(side * 0.23, 0.06, 0);
      yoke.add(grip);
    });
    yoke.position.set(0, -0.28, -0.38);
    group.add(yoke);
    group.userData.yoke = yoke;

    // Windshield frame: two posts + top bar (glass itself is the canopy).
    var frameMat = lambert(0x2e3238);
    [-1, 1].forEach(function (side) {
      var post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.05), frameMat);
      post.position.set(side * 0.55, 0.32, -0.72);
      post.rotation.x = 0.35;
      group.add(post);
    });
    var topBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.05), frameMat);
    topBar.position.set(0, 0.6, -0.82);
    group.add(topBar);
    var centrePost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.04), frameMat);
    centrePost.position.set(0, 0.34, -0.78);
    centrePost.rotation.x = 0.35;
    group.add(centrePost);

    // Seat back hint + floor so the cockpit does not look hollow from inside.
    var floor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 1.4), lambert(0x2a2d33));
    floor.position.set(0, -0.62, -0.1);
    group.add(floor);

    return group;
  }

  SKY.buildCockpitInterior = buildCockpitInterior;

  SKY._aircraft = {
    buildFuselage: buildFuselage,
    buildMainWing: buildMainWing,
    buildTailUnit: buildTailUnit,
    buildPropeller: buildPropeller,
    buildLandingGear: buildLandingGear,
    buildCanopy: buildCanopy,
    buildPropellerPlane: buildPropellerPlane,
    buildCockpitInterior: buildCockpitInterior
  };
})();
