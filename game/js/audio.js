// Skyforge audio — WebAudio oscillators only. Classic script.
// Lazy-init on start() (call from a user gesture). Never throws.
(function () {
  'use strict';
  var SKY = (window.SKY = window.SKY || {});

  function createAudio() {
    var ctx = null;
    var master = null;
    var engineOsc = null, engineSub = null, engineFilter = null, engineGain = null;
    var windSrc = null, windFilter = null, windGain = null;
    var muted = false;
    var started = false;

    function makeNoiseBuffer() {
      var len = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    function start() {
      try {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return api;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : 0.7;
          master.connect(ctx.destination);

          // Engine: sawtooth + sub sine through a lowpass.
          engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
          engineSub = ctx.createOscillator(); engineSub.type = 'sine'; engineSub.frequency.value = 28;
          engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 400;
          engineGain = ctx.createGain(); engineGain.gain.value = 0;
          engineOsc.connect(engineFilter); engineSub.connect(engineFilter);
          engineFilter.connect(engineGain); engineGain.connect(master);
          engineOsc.start(); engineSub.start();

          // Wind: looped noise through a bandpass.
          windSrc = ctx.createBufferSource(); windSrc.buffer = makeNoiseBuffer(); windSrc.loop = true;
          windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
          windGain = ctx.createGain(); windGain.gain.value = 0;
          windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
          windSrc.start();
        }
        if (ctx.state === 'suspended') ctx.resume();
        started = true;
      } catch (e) { /* audio is optional — swallow */ }
      return api;
    }

    function setEngine(throttle, speed) {
      if (!ctx || !started) return;
      try {
        var t = Math.max(0, Math.min(1, throttle || 0));
        var s = Math.max(0, speed || 0);
        var now = ctx.currentTime;
        var freq = 50 + t * 130 + s * 0.4;
        engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
        engineSub.frequency.setTargetAtTime(freq * 0.5, now, 0.08);
        engineFilter.frequency.setTargetAtTime(300 + t * 900, now, 0.1);
        engineGain.gain.setTargetAtTime(0.02 + t * 0.14, now, 0.1);
        windFilter.frequency.setTargetAtTime(400 + s * 12, now, 0.15);
        windGain.gain.setTargetAtTime(Math.min(0.22, s * 0.0035), now, 0.15);
      } catch (e) { /* ignore */ }
    }

    function beep(freq, dur) {
      if (!ctx || !started) return;
      try {
        var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq || 880;
        var g = ctx.createGain();
        var now = ctx.currentTime;
        var d = dur || 0.12;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.25, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + d);
        o.connect(g); g.connect(master);
        o.start(now); o.stop(now + d + 0.05);
      } catch (e) { /* ignore */ }
    }

    function chime() {
      beep(880, 0.12);
      setTimeout(function () { beep(1318, 0.18); }, 110);
    }

    function thud() {
      if (!ctx || !started) return;
      try {
        var now = ctx.currentTime;
        var o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(120, now);
        o.frequency.exponentialRampToValueAtTime(35, now + 0.25);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.5, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        o.connect(g); g.connect(master);
        o.start(now); o.stop(now + 0.35);
        // Noise burst for impact texture.
        var src = ctx.createBufferSource(); src.buffer = makeNoiseBuffer();
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(0.3, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        src.connect(f); f.connect(ng); ng.connect(master);
        src.start(now); src.stop(now + 0.2);
      } catch (e) { /* ignore */ }
    }

    function setMuted(m) {
      muted = !!m;
      if (master && ctx) {
        try { master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05); } catch (e) {}
      }
    }

    var api = {
      start: start, setEngine: setEngine, beep: beep,
      chime: chime, thud: thud, setMuted: setMuted
    };
    return api;
  }

  SKY.createAudio = createAudio;
})();
