// Every sound in Meadow Cup is synthesized live with WebAudio: no audio files,
// no network, just oscillators and filtered noise. The context is created on the
// first user gesture, so a staged screenshot stays silent.
export function createSoundBank() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function thump(freq, seconds, gainValue) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.35), ctx.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  function whistleBlast(times) {
    if (!ensure() || muted) return;
    for (let i = 0; i < times; i += 1) {
      const start = ctx.currentTime + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.type = 'sine';
      lfo.frequency.value = 38;
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.setValueAtTime(0.12, start + 0.18);
      gain.gain.linearRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.26);
      lfo.start(start);
      lfo.stop(start + 0.26);
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    // A boot kicked: low thump, harder when struck with power.
    kick(power = 0.5) {
      thump(150 + power * 60, 0.12, 0.25 + power * 0.45);
    },
    // A pass: a soft, short tap.
    pass() {
      thump(190, 0.07, 0.2);
    },
    // The woodwork: a hollow knock.
    post() {
      if (!ensure() || muted) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.connect(gain).connect(master);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    },
    // Kick-off and full time: one long blast, three short ones.
    whistle(long = false) {
      whistleBlast(long ? 3 : 1);
    },
    // The crowd erupts: filtered noise swelling, then settling.
    cheer() {
      if (!ensure() || muted) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.6);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 1.6);
      src.connect(filter).connect(gain).connect(master);
      src.start();
      src.stop(t + 1.6);
    },
    // A goal horn: three rising sawtooth notes.
    horn() {
      if (!ensure() || muted) return;
      [220, 277, 330].forEach((freq, i) => {
        const start = ctx.currentTime + i * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
        osc.connect(gain).connect(master);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    },
  };
}
