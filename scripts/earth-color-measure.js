// Earth colour measurement for Parallax QA (Siddharth). Evaluates in the page; returns an object.
// 1) renders the scene with only the Earth visible, and again with no Earth, and masks the difference (the Earth's pixels);
// 2) renders the Earth again with a throwaway UNLIT fragment shader (texture only, same vUv, uMap, uMap2, uSat, uOpacity), so the
//    ratio lit / unlit per pixel isolates the LIGHTING from which part of the map is in view.
// 3) renders the Earth a third time with the limb term off (uLimb = 0): gainNoLimb is the pure lighting, limbPct is the share of pixels the limb changes by more than 8/255 summed over RGB.
// Output: n, raw sat/val/luma (sRGB), clipPct (any channel >= 253), darkPct (luma < 0.12), p5/p95 luma,
//         gainLin = sum(linear luminance lit) / sum(linear luminance unlit), satLit, satUnlit, satRatio.
(() => {
  const P = window.__parallax, s = P.stage, gl = s.renderer.getContext();
  const hide = [s.backdrop.group, s.layers.skyGlobe, s.layers.skyFlat, s.layers.overlay, s.pin, s.pinHalo, s.ground.group].filter(Boolean);
  const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false);
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const grab = () => { s.renderer.render(s.scene, s.cam.camera); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const ev = s.layers.earth.visible; s.layers.earth.visible = false; const empty = grab(); s.layers.earth.visible = true; const lit = grab();
  // unlit reference
  const mesh = (() => { let m = null; s.layers.earth.traverse(o => { if (o.material === s.earth.material) m = o; }); return m; })();
  const orig = mesh.material, m2 = orig.clone(); m2.uniforms = orig.uniforms;
  m2.fragmentShader = "precision highp float; uniform sampler2D uMap; uniform sampler2D uMap2; uniform float uSat; uniform float uOpacity; varying vec2 vUv; void main(){ vec3 col = mix(texture2D(uMap, vUv).rgb, texture2D(uMap2, vUv).rgb, uSat); gl_FragColor = vec4(col, uOpacity);\n#include <colorspace_fragment>\n}";
  m2.needsUpdate = true; mesh.material = m2; const unlit = grab(); mesh.material = orig; m2.dispose();
  const uL = orig.uniforms.uLimb, limbV = uL ? uL.value : 0; if (uL) uL.value = 0; const nolimb = grab(); if (uL) uL.value = limbV;
  hide.forEach((o, i) => o.visible = vis[i]); s.layers.earth.visible = ev;
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i);
  let n = 0, uclip = 0, ynl = 0, limbN = 0, sS = 0, sV = 0, sY = 0, clip = 0, dark = 0, yl = 0, yu = 0, su = 0; const ys = [];
  for (let i = 0; i < W * H * 4; i += 4) {
    const r = lit[i], g = lit[i+1], b = lit[i+2];
    if (Math.abs(r-empty[i]) + Math.abs(g-empty[i+1]) + Math.abs(b-empty[i+2]) < 6) continue;
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b), sat = mx ? (mx-mn)/mx : 0, y = (0.2126*r + 0.7152*g + 0.0722*b)/255;
    n++; sS += sat; sV += mx/255; sY += y; if (mx >= 253) clip++; if (y < 0.12) dark++; ys.push(y);
    ynl += 0.2126*LUT[nolimb[i]] + 0.7152*LUT[nolimb[i+1]] + 0.0722*LUT[nolimb[i+2]]; if (Math.abs(r-nolimb[i]) + Math.abs(g-nolimb[i+1]) + Math.abs(b-nolimb[i+2]) > 8) limbN++;
    yl += 0.2126*LUT[r] + 0.7152*LUT[g] + 0.0722*LUT[b];
    const ur = unlit[i], ug = unlit[i+1], ub = unlit[i+2]; yu += 0.2126*LUT[ur] + 0.7152*LUT[ug] + 0.0722*LUT[ub];
    if (Math.max(ur,ug,ub) >= 253) uclip++; const umx = Math.max(ur,ug,ub), umn = Math.min(ur,ug,ub); su += umx ? (umx-umn)/umx : 0;
  }
  ys.sort((a,b)=>a-b);
  return { n, sat: sS/n, val: sV/n, luma: sY/n, clipPct: 100*clip/n, darkPct: 100*dark/n, p5: ys[Math.floor(n*.05)], p95: ys[Math.floor(n*.95)],
           gainLin: yl/yu, gainNoLimb: ynl/yu, unlitClipPct: 100*uclip/n, limbPct: 100*limbN/n, satLit: sS/n, satUnlit: su/n, satRatio: (sS/n)/(su/n) };
})()
