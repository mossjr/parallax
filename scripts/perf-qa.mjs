// QA performance and leak check for Parallax. Drives a REAL Chrome (headless=new, GPU on) over CDP. Node 22+ only, no dependencies.
//   node scripts/perf-qa.mjs http://localhost:5190/            (preview of a built snapshot)
// Reports frame times (median, p95, p99, fps) for several scenes and a memory/leak check over 20 menu <-> demo round trips.
// Uses its own Chrome profile and CDP port (9392), kills only the Chrome it started. No network except the page under test.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:5190/";
const PORT = 9392;
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const dir = mkdtempSync(join(process.env.PX_TMP ?? tmpdir(), "px-perf-"));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, "--headless=new", "--mute-audio", "--no-first-run", "--window-size=1440,900", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const done = (code) => {
  try { chrome.kill("SIGTERM"); } catch {}
  setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(code); }, 800);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, id = 0;
const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const t = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = t.find((x) => x.type === "page");
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch {}
    await sleep(200);
  }
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
}
const send = (method, params = {}, timeoutMs = 60000) => new Promise((res, rej) => { const i = ++id; const t = setTimeout(() => { pending.delete(i); rej(new Error(`CDP timeout: ${method}`)); }, timeoutMs); pending.set(i, (d) => { clearTimeout(t); res(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, 90000);
  if (r.error) throw new Error(JSON.stringify(r.error));
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text).slice(0, 300));
  return r.result?.result?.value;
}
const clickText = (txt, sel = "button,a") => ev(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.getBoundingClientRect().width>0).find(b=>b.textContent.trim().startsWith(${JSON.stringify(txt)}));if(!b)return false;b.click();return true})()`);
const frames = (ms) => ev(`new Promise(res=>{const d=[];let last=performance.now();const t0=last;const f=t=>{d.push(t-last);last=t;if(t-t0<${ms})requestAnimationFrame(f);else res(d)};requestAnimationFrame(f)})`);
const stats = (d) => {
  const a = d.slice(5).sort((x, y) => x - y);
  const q = (p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  return { n: a.length, fps: +(1000 / mean).toFixed(1), median_ms: +q(0.5).toFixed(1), p95_ms: +q(0.95).toFixed(1), p99_ms: +q(0.99).toFixed(1), worst_ms: +a[a.length - 1].toFixed(1) };
};
const memory = () => ev(`(()=>{const s=window.__parallax?.stage;const i=s?.renderer?.info;return {heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(1):null,geometries:i?.memory.geometries,textures:i?.memory.textures,programs:i?.programs?.length,drawCalls:i?.render.calls,domNodes:document.getElementsByTagName('*').length,audioEls:document.querySelectorAll('audio').length}})()`);
const setRange = (labelPart, frac) => ev(`(()=>{const rs=[...document.querySelectorAll('.panel input[type=range]')];const r=rs.find(x=>(x.closest('.field')?.textContent||'').includes(${JSON.stringify(labelPart)}));if(!r)return 'no slider';const v=+r.min+(+r.max-+r.min)*${frac};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,v);r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}));return r.value+'/'+r.max})()`);

const out = { base: BASE, scenes: {}, leak: {} };
try {
  await connect();
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.bringToFront");
  const goto = async (url) => { await send("Page.navigate", { url }); await sleep(6000); };

  if (process.env.CONTROL) {
    // Control: a trivial canvas page in this same browser. If it is also ~24 fps, the numbers below are the test browser's limit, not the app's.
    const html = `<canvas id=c width=1440 height=900></canvas><script>const x=document.getElementById('c').getContext('2d');let n=0;function f(){x.fillStyle='hsl('+(n++%360)+',50%,40%)';x.fillRect(0,0,1440,900);requestAnimationFrame(f)}requestAnimationFrame(f)</script>`;
    await goto("data:text/html," + encodeURIComponent(html));
    out.control_blank_canvas = stats(await frames(10000));
    out.gpu = "not applicable (2D canvas)";
    console.log(JSON.stringify(out, null, 1));
    done(0);
    await sleep(5000);
  }

  for (const perf of ["off", "on"]) {
    await goto(`${BASE}?perf=${perf}`);
    out.gpu = await ev(`(()=>{const g=window.__parallax?.stage?.renderer?.getContext?.();if(!g)return 'no renderer yet';const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'n/a'})()`);
    out.visibility = await ev("document.visibilityState");
    const S = (name, d) => (out.scenes[`${name} [perf=${perf}]`] = stats(d));
    S("title orbit", await frames(15000));
    await clickText("Begin"); await sleep(3000);
    await clickText("Star trails"); await sleep(9000);
    S("star trails, globe, observer, default stars", await frames(15000));
    out.stars_slider = await setRange("Stars", 1); await sleep(3000);
    S("star trails, globe, observer, MAX stars", await frames(15000));
    await ev(`document.querySelector('.panel-body').scrollTop=0`);
    await ev(`(()=>{const b=[...document.querySelectorAll('.panel button')].find(b=>b.textContent.trim()==='Outside');b&&b.click()})()`); await sleep(7000);
    S("star trails, globe, outside, MAX stars", await frames(15000));
    await ev(`(()=>{const b=[...document.querySelectorAll('.panel button')].find(b=>b.textContent.trim()==='Flat');b&&b.click()})()`); await sleep(2200);
    S("morph just after the flip (first 2 s window sampled after 2.2 s)", await frames(2000));
    await ev(`(()=>{const b=[...document.querySelectorAll('.panel button')].find(b=>b.textContent.trim()==='Globe');b&&b.click()})()`);
    S("morph back, sampled DURING the flip", await frames(2200)); await sleep(1500);
    await ev(`(()=>{const b=[...document.querySelectorAll('.panel button')].find(b=>b.textContent.trim()==='Flat');b&&b.click()})()`); await sleep(5000);
    S("star trails, flat, outside, MAX stars", await frames(15000));
    await clickText("Menu"); await sleep(3000);
    await clickText("Sunrise and sunset"); await sleep(9000);
    S("sunrise demo (default view), playing", await frames(15000));
  }

  // leak check: 20 round trips, default perf (dynamic resolution on)
  await goto(`${BASE}?perf=off`);
  await clickText("Begin"); await sleep(2500);
  await clickText("Star trails"); await sleep(5000);
  await clickText("Menu"); await sleep(2500);
  out.leak.baseline = await memory();
  const series = [];
  for (let i = 1; i <= 20; i++) {
    await clickText(i % 2 ? "Star trails" : "Sunrise and sunset"); await sleep(2200);
    await clickText("Menu"); await sleep(1500);
    if (i % 5 === 0) series.push({ trip: i, ...(await memory()) });
  }
  out.leak.series = series;
  out.leak.errors = await ev("1");
} catch (e) {
  out.error = String(e);
}
console.log(JSON.stringify(out, null, 1));
done(out.error ? 1 : 0);
