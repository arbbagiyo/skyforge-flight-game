// SKYFORGE — Cockpit interior + live canvas gauges. Classic script, global THREE.
window.SKY = window.SKY || {};

function makeGaugeCanvas(size) {
  var canvas = document.createElement('canvas');
  canvas.width = size || 256;
  canvas.height = size || 256;
  return canvas;
}

function gaugeFaceBase(ctx, size, label) {
  var c = size / 2;
  ctx.clearRect(0, 0, size, size);
  // Amber backlight ring + bright face.
  var ring = ctx.createRadialGradient(c, c, size * 0.30, c, c, size * 0.50);
  ring.addColorStop(0, '#fff8e6');
  ring.addColorStop(0.78, '#fdf3d0');
  ring.addColorStop(0.92, '#ffb020');
  ring.addColorStop(1, '#7a4a00');
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.arc(c, c, size * 0.495, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2a1c00'; ctx.lineWidth = size * 0.012;
  ctx.beginPath(); ctx.arc(c, c, size * 0.495, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = '700 ' + Math.round(size * 0.07) + 'px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, c, c + size * 0.30);
}

function drawGaugeTicks(ctx, size, count, longEvery) {
  var c = size / 2;
  ctx.strokeStyle = '#222'; ctx.fillStyle = '#222';
  for (var i = 0; i < count; i++) {
    var a = (i / count) * Math.PI * 2 - Math.PI / 2;
    var long = (i % (longEvery || 5) === 0);
    var r1 = size * (long ? 0.36 : 0.40);
    var r2 = size * 0.455;
    ctx.lineWidth = long ? size * 0.014 : size * 0.007;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
    ctx.stroke();
  }
}

function drawGaugeNeedle(ctx, size, angleRad, color, lengthFrac) {
  var c = size / 2;
  var len = size * (lengthFrac || 0.40);
  ctx.strokeStyle = color || '#c62828';
  ctx.lineWidth = size * 0.018;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c - Math.cos(angleRad) * size * 0.06, c - Math.sin(angleRad) * size * 0.06);
  ctx.lineTo(c + Math.cos(angleRad) * len, c + Math.sin(angleRad) * len);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(c, c, size * 0.035, 0, Math.PI * 2); ctx.fill();
}

function drawAltimeterGauge(ctx, size, altFt) {
  gaugeFaceBase(ctx, size, 'ALTIMETER ft');
  drawGaugeTicks(ctx, size, 50, 5);
  var c = size / 2;
  ctx.fillStyle = '#222';
  ctx.font = '700 ' + Math.round(size * 0.075) + 'px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (var n = 0; n < 10; n++) {
    var a = (n / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(String(n), c + Math.cos(a) * size * 0.295, c + Math.sin(a) * size * 0.295);
  }
  var hundreds = ((altFt % 1000) / 1000) * Math.PI * 2 - Math.PI / 2;
  var thousands = ((altFt % 10000) / 10000) * Math.PI * 2 - Math.PI / 2;
  drawGaugeNeedle(ctx, size, thousands, '#333333', 0.28);
  drawGaugeNeedle(ctx, size, hundreds, '#c62828', 0.42);
  // Digital readout window.
  ctx.fillStyle = '#111';
  var w = size * 0.42, h = size * 0.13;
  ctx.fillRect(c - w / 2, c + size * 0.10, w, h);
  ctx.fillStyle = '#ffd75e';
  ctx.font = '800 ' + Math.round(size * 0.085) + 'px "Courier New", monospace';
  ctx.fillText(String(Math.max(0, Math.round(altFt))), c, c + size * 0.10 + h / 2);
}

function drawAirspeedGauge(ctx, size, speedKt) {
  gaugeFaceBase(ctx, size, 'AIRSPEED kt');
  var maxKt = 200;
  var startA = Math.PI * 0.75;           // 135° sweep start (lower-left)
  var sweep = Math.PI * 1.5;             // 270°
  var c = size / 2;
  // Coloured arcs: white 0-60, green 60-140, yellow 140-180, redline 180+.
  var arcs = [
    { from: 0, to: 60, color: '#e8e8e8' },
    { from: 60, to: 140, color: '#2e9e4f' },
    { from: 140, to: 180, color: '#f2c200' },
    { from: 180, to: 200, color: '#d32f2f' }
  ];
  ctx.lineWidth = size * 0.045;
  for (var i = 0; i < arcs.length; i++) {
    ctx.strokeStyle = arcs[i].color;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.415, startA + (arcs[i].from / maxKt) * sweep, startA + (arcs[i].to / maxKt) * sweep);
    ctx.stroke();
  }
  ctx.strokeStyle = '#222'; ctx.fillStyle = '#222';
  ctx.font = '700 ' + Math.round(size * 0.07) + 'px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (var v = 0; v <= maxKt; v += 10) {
    var a = startA + (v / maxKt) * sweep;
    var long = (v % 20 === 0);
    ctx.lineWidth = long ? size * 0.014 : size * 0.007;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * (long ? 0.345 : 0.375), c + Math.sin(a) * size * (long ? 0.345 : 0.375));
    ctx.lineTo(c + Math.cos(a) * size * 0.39, c + Math.sin(a) * size * 0.39);
    ctx.stroke();
    if (long) ctx.fillText(String(v), c + Math.cos(a) * size * 0.275, c + Math.sin(a) * size * 0.275);
  }
  var needleA = startA + (Math.max(0, Math.min(maxKt, speedKt)) / maxKt) * sweep;
  drawGaugeNeedle(ctx, size, needleA, '#c62828', 0.40);
}

function drawHeadingGauge(ctx, size, headingDeg) {
  gaugeFaceBase(ctx, size, 'HEADING');
  var c = size / 2;
  var cardinals = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  ctx.fillStyle = '#222'; ctx.strokeStyle = '#222';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (var i = 0; i < 36; i++) {
    var deg = i * 10;
    var a = ((deg - headingDeg) * Math.PI / 180) - Math.PI / 2;
    var long = (i % 3 === 0);
    ctx.lineWidth = long ? size * 0.014 : size * 0.007;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * (long ? 0.35 : 0.39), c + Math.sin(a) * size * (long ? 0.35 : 0.39));
    ctx.lineTo(c + Math.cos(a) * size * 0.45, c + Math.sin(a) * size * 0.45);
    ctx.stroke();
    if (long) {
      ctx.font = '800 ' + Math.round(size * 0.085) + 'px Arial';
      ctx.fillStyle = (deg === 0) ? '#c62828' : '#222';
      ctx.fillText(cardinals[i / 3], c + Math.cos(a) * size * 0.275, c + Math.sin(a) * size * 0.275);
      ctx.fillStyle = '#222';
    }
  }
  // Fixed lubber line at top + miniature aircraft.
  ctx.fillStyle = '#c62828';
  ctx.beginPath();
  ctx.moveTo(c, c - size * 0.475);
  ctx.lineTo(c - size * 0.035, c - size * 0.40);
  ctx.lineTo(c + size * 0.035, c - size * 0.40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c200';
  ctx.fillRect(c - size * 0.16, c - size * 0.018, size * 0.32, size * 0.036);
  ctx.fillRect(c - size * 0.018, c - size * 0.11, size * 0.036, size * 0.22);
  ctx.fillStyle = '#111';
  var w = size * 0.34, h = size * 0.13;
  ctx.fillRect(c - w / 2, c + size * 0.14, w, h);
  ctx.fillStyle = '#ffd75e';
  ctx.font = '800 ' + Math.round(size * 0.085) + 'px "Courier New", monospace';
  var hdgStr = ('00' + (((Math.round(headingDeg) % 360) + 360) % 360)).slice(-3);
  ctx.fillText(hdgStr + '°', c, c + size * 0.14 + h / 2);
}

function drawHorizonGauge(ctx, size, pitchDeg, rollDeg) {
  var c = size / 2;
  ctx.clearRect(0, 0, size, size);
  // Amber bezel ring.
  ctx.fillStyle = '#ffb020';
  ctx.beginPath(); ctx.arc(c, c, size * 0.495, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2a1c00'; ctx.lineWidth = size * 0.012;
  ctx.beginPath(); ctx.arc(c, c, size * 0.495, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(c, c, size * 0.455, 0, Math.PI * 2); ctx.clip();
  ctx.translate(c, c);
  ctx.rotate(-rollDeg * Math.PI / 180);
  var pitchPx = pitchDeg * (size * 0.006);
  ctx.translate(0, pitchPx);
  // Sky / ground.
  ctx.fillStyle = '#3d8fd1';
  ctx.fillRect(-size, -size, size * 2, size);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-size, 0, size * 2, size);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-size, -size * 0.006, size * 2, size * 0.012);
  // Pitch ladder.
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  ctx.font = '700 ' + Math.round(size * 0.06) + 'px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  var steps = [-20, -10, 10, 20];
  for (var i = 0; i < steps.length; i++) {
    var y = -steps[i] * (size * 0.006);
    var halfW = size * (Math.abs(steps[i]) === 10 ? 0.16 : 0.10);
    ctx.lineWidth = size * 0.008;
    ctx.beginPath(); ctx.moveTo(-halfW, y); ctx.lineTo(halfW, y); ctx.stroke();
    ctx.fillText(String(Math.abs(steps[i])), -halfW - size * 0.055, y);
    ctx.fillText(String(Math.abs(steps[i])), halfW + size * 0.055, y);
  }
  ctx.restore();
  // Fixed aircraft symbol + roll pointer.
  ctx.strokeStyle = '#f2c200'; ctx.lineWidth = size * 0.016; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c - size * 0.26, c); ctx.lineTo(c - size * 0.07, c); ctx.lineTo(c - size * 0.07, c + size * 0.05);
  ctx.moveTo(c + size * 0.26, c); ctx.lineTo(c + size * 0.07, c); ctx.lineTo(c + size * 0.07, c + size * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#f2c200';
  ctx.beginPath(); ctx.arc(c, c, size * 0.016, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(-rollDeg * Math.PI / 180);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.44);
  ctx.lineTo(-size * 0.03, -size * 0.375);
  ctx.lineTo(size * 0.03, -size * 0.375);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = '700 ' + Math.round(size * 0.06) + 'px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', c, c + size * 0.40);
}

function drawFuelGauge(ctx, size, fuelPct) {
  gaugeFaceBase(ctx, size, 'FUEL');
  var c = size / 2;
  var startA = Math.PI * 0.75;
  var sweep = Math.PI * 1.5;
  // Red empty zone.
  ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = size * 0.045;
  ctx.beginPath(); ctx.arc(c, c, size * 0.415, startA, startA + sweep * 0.12); ctx.stroke();
  ctx.strokeStyle = '#2e9e4f';
  ctx.beginPath(); ctx.arc(c, c, size * 0.415, startA + sweep * 0.12, startA + sweep); ctx.stroke();
  ctx.fillStyle = '#222'; ctx.strokeStyle = '#222';
  ctx.font = '800 ' + Math.round(size * 0.09) + 'px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  var labels = [{ t: 'E', f: 0 }, { t: '1/4', f: 0.25 }, { t: '1/2', f: 0.5 }, { t: '3/4', f: 0.75 }, { t: 'F', f: 1 }];
  for (var i = 0; i < labels.length; i++) {
    var a = startA + labels[i].f * sweep;
    ctx.lineWidth = size * 0.014;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * size * 0.345, c + Math.sin(a) * size * 0.345);
    ctx.lineTo(c + Math.cos(a) * size * 0.39, c + Math.sin(a) * size * 0.39);
    ctx.stroke();
    ctx.fillStyle = (labels[i].t === 'E') ? '#c62828' : '#222';
    ctx.fillText(labels[i].t, c + Math.cos(a) * size * 0.26, c + Math.sin(a) * size * 0.26);
  }
  var needleA = startA + (Math.max(0, Math.min(100, fuelPct)) / 100) * sweep;
  drawGaugeNeedle(ctx, size, needleA, '#c62828', 0.40);
}

function buildFallbackCockpitPanel() {
  var group = new THREE.Group();
  group.name = 'skyforge-fallback-cockpit';
  var panelMat = new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: 0.85, metalness: 0.15 });
  var panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 0.08), panelMat);
  panel.position.set(0, 0, 0);
  group.add(panel);
  var glareMat = new THREE.MeshStandardMaterial({ color: 0x11171d, roughness: 0.95 });
  var glare = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 0.34), glareMat);
  glare.position.set(0, 0.34, 0.10);
  group.add(glare);
  var names = ['spd', 'horizon', 'alt', 'hdg', 'fuel'];
  var gauges = {};
  for (var i = 0; i < names.length; i++) {
    var canvas = makeGaugeCanvas(256);
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.MeshBasicMaterial({ map: tex });
    var mesh = new THREE.Mesh(new THREE.CircleGeometry(0.115, 32), mat);
    mesh.position.set(-0.56 + i * 0.28, (i === 1 || i === 2) ? 0.10 : 0.02, 0.045);
    group.add(mesh);
    gauges[names[i]] = mesh;
  }
  group.userData.gauges = gauges;
  return group;
}

function cockpitPitchRollFromState(state) {
  var pitchDeg = 0, rollDeg = 0;
  if (state && state.quaternion && typeof THREE !== 'undefined') {
    var e = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
    pitchDeg = -e.x * 180 / Math.PI;
    rollDeg = e.z * 180 / Math.PI;
  }
  return { pitchDeg: pitchDeg, rollDeg: rollDeg };
}

SKY.createCockpit = function createCockpit(aircraftGroup) {
  var group = null;
  if (typeof SKY.buildCockpitInterior === 'function') {
    try { group = SKY.buildCockpitInterior(); } catch (err) { group = null; }
  }
  if (!group || !group.userData || !group.userData.gauges) {
    group = buildFallbackCockpitPanel();
  }
  if (aircraftGroup && typeof aircraftGroup.add === 'function') {
    group.position.set(0, 0.85, -0.15); // panel close under the canopy, in the pilot's view
    aircraftGroup.add(group);
  }
  var gauges = group.userData.gauges || {};
  var lastDrawMs = 0;

  function redrawGauges(state) {
    var altM = (typeof state.altitudeM === 'number') ? state.altitudeM : (state.position ? state.position.y : 0);
    var altFt = Math.max(0, altM * 3.28084);
    var speedKt = ((typeof state.speed === 'number') ? state.speed : 0) * 1.94384;
    var hdg = (typeof state.headingDeg === 'number') ? state.headingDeg : 0;
    var fuel = (typeof state.fuel === 'number') ? state.fuel : 100;
    var pr = cockpitPitchRollFromState(state);
    var drawers = {
      alt: function (ctx, s) { drawAltimeterGauge(ctx, s, altFt); },
      spd: function (ctx, s) { drawAirspeedGauge(ctx, s, speedKt); },
      hdg: function (ctx, s) { drawHeadingGauge(ctx, s, hdg); },
      horizon: function (ctx, s) { drawHorizonGauge(ctx, s, pr.pitchDeg, pr.rollDeg); },
      fuel: function (ctx, s) { drawFuelGauge(ctx, s, fuel); }
    };
    for (var key in drawers) {
      var mesh = gauges[key];
      if (!mesh || !mesh.material || !mesh.material.map || !mesh.material.map.image) continue;
      var canvas = mesh.material.map.image;
      var ctx = canvas.getContext('2d');
      if (!ctx) continue;
      drawers[key](ctx, canvas.width || 256);
      mesh.material.map.needsUpdate = true;
    }
  }

  return {
    group: group,
    update: function update(state) {
      if (!state) return;
      var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (now - lastDrawMs < 100) return;
      lastDrawMs = now;
      redrawGauges(state);
    }
  };
};
