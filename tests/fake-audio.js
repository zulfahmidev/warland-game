// AudioContext tiruan minimal yang meniru validasi penting Web Audio.
function param(v = 0) {
  const p = { value: v, events: 0 };
  const chk = (val, t) => { if (!Number.isFinite(val) || !Number.isFinite(t)) throw new TypeError('non-finite AudioParam value'); p.events++; return p; };
  p.setValueAtTime = (val, t) => chk(val, t);
  p.linearRampToValueAtTime = (val, t) => chk(val, t);
  p.exponentialRampToValueAtTime = (val, t) => { if (val <= 0) throw new RangeError('exponentialRamp to <= 0'); return chk(val, t); };
  p.setTargetAtTime = (val, t, k) => { if (!(k > 0)) throw new RangeError('timeConstant must be > 0'); return chk(val, t); };
  p.cancelScheduledValues = () => p;
  return p;
}
function makeFakeAC() {
  const stats = { started: 0, nodes: 0 };
  const node = extra => { stats.nodes++; return { connect(d) { if (!d) throw new Error('connect to undefined'); return d; }, disconnect() {}, ...extra }; };
  const src = extra => node({ start(t) { if (!Number.isFinite(t ?? 0)) throw new TypeError('bad start'); stats.started++; }, stop() {}, onended: null, ...extra });
  const ac = {
    stats, currentTime: 1, sampleRate: 44100, state: 'running', destination: node({}),
    createGain: () => node({ gain: param(1) }),
    createOscillator: () => src({ type: 'sine', frequency: param(440), detune: param(0) }),
    createBiquadFilter: () => node({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) }),
    createStereoPanner: () => node({ pan: param(0) }),
    createDynamicsCompressor: () => node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }),
    createBuffer: (ch, len, sr) => { const d = new Float32Array(len); return { length: len, sampleRate: sr, getChannelData: () => d }; },
    createBufferSource: () => src({ buffer: null, loop: false, playbackRate: param(1) }),
    resume() { this.state = 'running'; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
  };
  return ac;
}
module.exports = { makeFakeAC };
