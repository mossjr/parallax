// Segmented-control pill check (Parallax QA, Round 2 item 15).
// Paste into the page (or use with browser_exec js()). Returns every visible .seg with the difference
// between the sliding pill and the active option: dx = pill.left - active.left, dw = pill.width - active.width, in px.
// A control is WRONG when |dx| > 1.5 or |dw| > 1.5. Hidden controls (width 0) are reported as hidden, not wrong.
//   window.__segCheck()          -> array of rows
//   window.__segBad()            -> only the wrong rows
(() => {
  window.__segCheck = () => {
    const out = [];
    document.querySelectorAll(".seg").forEach((seg, i) => {
      const r = seg.getBoundingClientRect();
      if (r.width <= 0) { out.push({ i, hidden: true }); return; }
      const pill = seg.querySelector(".seg-pill");
      const act = [...seg.querySelectorAll(".seg-opt")].find((b) => b.getAttribute("aria-checked") === "true");
      if (!pill || !act) { out.push({ i, err: "no pill or no active option" }); return; }
      const p = pill.getBoundingClientRect(), a = act.getBoundingClientRect();
      out.push({ i, label: act.textContent.trim().slice(0, 12), dx: +(p.left - a.left).toFixed(1), dw: +(p.width - a.width).toFixed(1), top: +(p.top - a.top).toFixed(1), dh: +(p.height - a.height).toFixed(1), style: pill.getAttribute("style") });
    });
    return out;
  };
  window.__segBad = () => window.__segCheck().filter((x) => !x.hidden && (x.err || Math.abs(x.dx) > 1.5 || Math.abs(x.dw) > 1.5 || Math.abs(x.top) > 1.5 || Math.abs(x.dh) > 1.5));
})();
