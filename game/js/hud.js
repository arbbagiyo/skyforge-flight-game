// SKYFORGE — HUD (DOM readouts + overlays). Classic script, global THREE.
window.SKY = window.SKY || {};

function skyforgeHudEl(id) {
  return document.getElementById(id);
}

function formatHudTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  var m = Math.floor(seconds / 60);
  var s = seconds - m * 60;
  var ss = s.toFixed(1);
  if (s < 10) ss = '0' + ss;
  return m + ':' + ss;
}

function updateHudReadouts(hud, state, missionInfo) {
  if (!state) return;
  var altM = (typeof state.altitudeM === 'number') ? state.altitudeM
    : (state.position ? state.position.y : 0);
  var altFt = Math.max(0, Math.round(altM * 3.28084));
  var spdMs = (typeof state.speed === 'number') ? state.speed : 0;
  var spdKt = Math.round(spdMs * 1.94384);
  var hdg = (typeof state.headingDeg === 'number') ? state.headingDeg : 0;
  hdg = ((Math.round(hdg) % 360) + 360) % 360;
  var hdgStr = ('00' + hdg).slice(-3);
  var vsFpm = Math.round(((typeof state.verticalSpeed === 'number') ? state.verticalSpeed : 0) * 196.85);
  var throttlePct = Math.round(Math.max(0, Math.min(1, state.throttle || 0)) * 100);
  var fuelPct = Math.round(Math.max(0, Math.min(100, (typeof state.fuel === 'number') ? state.fuel : 100)));

  if (hud.altEl) hud.altEl.textContent = String(altFt);
  if (hud.spdEl) hud.spdEl.textContent = String(spdKt);
  if (hud.hdgEl) hud.hdgEl.textContent = hdgStr;
  if (hud.vsEl) hud.vsEl.textContent = 'VS ' + (vsFpm >= 0 ? '+' : '') + vsFpm + ' ft/min';
  if (hud.throttleFill) hud.throttleFill.style.width = throttlePct + '%';
  if (hud.throttlePct) hud.throttlePct.textContent = throttlePct + '%';
  if (hud.fuelFill) {
    hud.fuelFill.style.width = fuelPct + '%';
    if (fuelPct <= 20) hud.fuelFill.classList.add('low'); else hud.fuelFill.classList.remove('low');
  }
  if (hud.fuelPct) hud.fuelPct.textContent = fuelPct + '%';
  if (hud.stallEl) hud.stallEl.style.display = state.stalled ? 'block' : 'none';

  if (missionInfo) {
    if (hud.missionTitleEl && missionInfo.title) hud.missionTitleEl.textContent = missionInfo.title;
    if (hud.missionStatusEl && typeof missionInfo.statusText === 'string') hud.missionStatusEl.textContent = missionInfo.statusText;
    if (hud.timeEl) hud.timeEl.textContent = formatHudTime(missionInfo.elapsed || 0);
    if (hud.scoreEl) {
      var sc = (typeof missionInfo.score === 'number') ? Math.round(missionInfo.score) : 0;
      hud.scoreEl.textContent = 'Score ' + sc;
    }
  }
}

function showHudMessage(hud, text, ms) {
  if (!hud.messageEl) return;
  hud.messageEl.textContent = text;
  hud.messageEl.classList.add('show');
  if (hud.messageTimer) clearTimeout(hud.messageTimer);
  hud.messageTimer = setTimeout(function () {
    hud.messageEl.classList.remove('show');
  }, (typeof ms === 'number' && ms > 0) ? ms : 2600);
}

function hideAllHudOverlays(hud) {
  if (hud.titleOverlay) hud.titleOverlay.classList.add('hidden');
  if (hud.pauseOverlay) hud.pauseOverlay.classList.add('hidden');
  if (hud.endOverlay) hud.endOverlay.classList.add('hidden');
}

SKY.createHud = function createHud() {
  var hud = {
    altEl: skyforgeHudEl('hud-alt'),
    spdEl: skyforgeHudEl('hud-spd'),
    hdgEl: skyforgeHudEl('hud-hdg'),
    vsEl: skyforgeHudEl('hud-vs'),
    throttleFill: skyforgeHudEl('throttle-fill'),
    throttlePct: skyforgeHudEl('throttle-pct'),
    fuelFill: skyforgeHudEl('fuel-fill'),
    fuelPct: skyforgeHudEl('fuel-pct'),
    missionTitleEl: skyforgeHudEl('mission-title'),
    missionStatusEl: skyforgeHudEl('mission-status'),
    timeEl: skyforgeHudEl('hud-time'),
    scoreEl: skyforgeHudEl('hud-score'),
    messageEl: skyforgeHudEl('message-centre'),
    stallEl: skyforgeHudEl('stall-warning'),
    helpBarEl: skyforgeHudEl('help-bar'),
    titleOverlay: skyforgeHudEl('title-overlay'),
    pauseOverlay: skyforgeHudEl('pause-overlay'),
    endOverlay: skyforgeHudEl('end-overlay'),
    endTitleEl: skyforgeHudEl('end-title'),
    endSubtitleEl: skyforgeHudEl('end-subtitle'),
    endContentEl: skyforgeHudEl('end-content'),
    messageTimer: null
  };

  var fallbackHelp = 'W/S pitch · A/D roll · Shift/Ctrl throttle · Space brake · C camera · P pause · R reset';
  var helpText = (typeof SKY.INPUT_HELP === 'string' && SKY.INPUT_HELP) ? SKY.INPUT_HELP : fallbackHelp;
  if (hud.helpBarEl) hud.helpBarEl.textContent = helpText;
  var titleHelp = skyforgeHudEl('title-help');
  if (titleHelp) titleHelp.textContent = helpText;
  var pauseHelp = skyforgeHudEl('pause-help');
  if (pauseHelp) pauseHelp.textContent = helpText;

  hud.update = function update(state, missionInfo) {
    updateHudReadouts(hud, state, missionInfo);
  };
  hud.showMessage = function showMessage(text, ms) {
    showHudMessage(hud, text, ms);
  };
  hud.showTitle = function showTitle(onPick) {
    hideAllHudOverlays(hud);
    if (hud.titleOverlay) hud.titleOverlay.classList.remove('hidden');
    var wire = function (id, missionId) {
      var btn = skyforgeHudEl(id);
      if (!btn) return;
      btn.onclick = function () {
        hideAllHudOverlays(hud);
        if (typeof onPick === 'function') onPick(missionId);
      };
    };
    wire('btn-rings', 'rings');
    wire('btn-landing', 'landing');
    wire('btn-free', 'free');
  };
  hud.showEnd = function showEnd(html, onRestart, onTitle) {
    hideAllHudOverlays(hud);
    if (hud.endContentEl) hud.endContentEl.innerHTML = html || '';
    if (hud.endOverlay) hud.endOverlay.classList.remove('hidden');
    var again = skyforgeHudEl('btn-fly-again');
    if (again) again.onclick = function () {
      hideAllHudOverlays(hud);
      if (typeof onRestart === 'function') onRestart();
    };
    var toTitle = skyforgeHudEl('btn-to-title');
    if (toTitle) toTitle.onclick = function () {
      hideAllHudOverlays(hud);
      if (typeof onTitle === 'function') onTitle();
      else if (typeof onRestart === 'function') onRestart();
    };
  };
  hud.showPause = function showPause(onResume, onRestart) {
    if (hud.pauseOverlay) hud.pauseOverlay.classList.remove('hidden');
    var resume = skyforgeHudEl('btn-resume');
    if (resume) resume.onclick = function () {
      if (hud.pauseOverlay) hud.pauseOverlay.classList.add('hidden');
      if (typeof onResume === 'function') onResume();
    };
    var restart = skyforgeHudEl('btn-restart-pause');
    if (restart) restart.onclick = function () {
      if (hud.pauseOverlay) hud.pauseOverlay.classList.add('hidden');
      if (typeof onRestart === 'function') onRestart();
    };
  };
  hud.hidePause = function hidePause() {
    if (hud.pauseOverlay) hud.pauseOverlay.classList.add('hidden');
  };
  hud.hideOverlays = function hideOverlays() {
    hideAllHudOverlays(hud);
  };
  hud.setEndTitles = function setEndTitles(title, subtitle) {
    if (hud.endTitleEl && title) hud.endTitleEl.textContent = title;
    if (hud.endSubtitleEl && subtitle) hud.endSubtitleEl.textContent = subtitle;
  };

  return hud;
};
