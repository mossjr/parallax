// Audio probe for Parallax QA. Inject with Page.addScriptToEvaluateOnNewDocument BEFORE the page loads.
// It records every GainNode that is connected to the AudioContext destination (the master), samples
// that node's gain value every 5 ms, and taps the real output (PCM) so silence and clicks can be measured.
//   window.__au.masters     the master GainNodes
//   window.__au.pcm         [{t, wall, rms, maxStep, peak, g}] one entry per 1024-sample block (about 21 ms):
//                           t = audio clock seconds, g = master gain at that block, maxStep = largest sample-to-sample jump
//   (sampling is on the audio thread because page timers are throttled in a headless browser)
//   window.__au.mark(name)  adds a named timestamp to window.__au.marks
(() => {
  const au = (window.__au = { masters: [], gainLog: [], pcm: [], marks: {}, ctxs: [], busy: false });
  au.mark = (n) => { au.marks[n] = performance.now(); };
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = orig.call(this, dest, ...rest);
    try {
      if (dest instanceof AudioDestinationNode && !au.busy && !this.__tap) {
        au.busy = true;
        const ctx = this.context;
        if (!au.ctxs.includes(ctx)) au.ctxs.push(ctx);
        au.masters.push(this);
        const node = this;
        const sp = ctx.createScriptProcessor(1024, 2, 2);
        sp.__tap = true;
        let last = 0;
        sp.onaudioprocess = (e) => {
          const a = e.inputBuffer.getChannelData(0);
          let s = 0, ms = 0, pk = 0;
          for (let i = 0; i < a.length; i++) {
            s += a[i] * a[i];
            const d = Math.abs(a[i] - (i ? a[i - 1] : last));
            if (d > ms) ms = d;
            const p = Math.abs(a[i]); if (p > pk) pk = p;
          }
          last = a[a.length - 1];
          au.pcm.push({ t: e.playbackTime, wall: performance.now(), rms: Math.sqrt(s / a.length), maxStep: ms, peak: pk, g: node.gain.value });
          if (au.pcm.length > 20000) au.pcm.shift();
        };
        const sink = ctx.createGain(); sink.gain.value = 0; sink.__tap = true;
        orig.call(this, sp); orig.call(sp, sink); orig.call(sink, ctx.destination);
        au.busy = false;
      }
    } catch (e) { au.busy = false; au.err = String(e); }
    return r;
  };
})();
