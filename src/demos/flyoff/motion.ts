// Demo 9, "Moving with the Earth" (ARCHITECTURE 6.13.4): two small panes, an aircraft cabin at 900 km/h and the ground, each a 2D picture. Every path is in metres in the NON-TURNING frame and the Earth view
// subtracts the ground's motion scaled by the frame mix (shared/frame.ts). A to-scale Space picture of a 2 s toss is 949 m wide and 5 m tall, so each pane has its own across and up scales, prints both rulers
// and carries a badge "Sideways squeezed xN" whenever they differ by more than 1.5: nothing is squeezed silently. Pure drawing.
import { drawnX, paneScales, squeezeBadge, throwSample, type ThrowInputs } from "./shared/frame";
import { niceKeyValue, type Palette } from "./cutaway";
import { fmtKmh } from "../../app/units";

export const CABIN_SPEED_MS = 250; // 900 km/h
export const CABIN_FALL_M = 0.4; // how far the drink falls into the cup

export interface MotionInput {
  show: "both" | "cabin" | "ground";
  /** 0 Space, 1 Earth (eased). */
  lambda: number;
  /** 0 to 1 through the throw (and the pour). */
  progress: number;
  throwIn: ThrowInputs;
  flightS: number;
  apexM: number;
  /** The cabin keeps its own frame choice only on the globe; on a stationary disc nothing is turning, and lambda is 1 for both panes. */
  palette: Palette;
  font: string;
  g: number;
}

export interface PaneInfo {
  id: "cabin" | "ground";
  rect: { x: number; y: number; w: number; h: number };
  squeeze: number;
  badge: boolean;
  /** The text the pane prints (title, speed, caption): the DOM readout repeats the numbers. */
  caption: string;
}

function card(c: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, pal: Palette): void {
  c.save();
  c.fillStyle = "rgba(7,9,13,0.38)";
  c.strokeStyle = pal.line;
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(r.x, r.y, r.w, r.h, 14);
  c.fill();
  c.stroke();
  c.restore();
}

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, o: { size?: number; weight?: number; colour: string; font: string; align?: CanvasTextAlign }): void {
  c.save();
  c.fillStyle = o.colour;
  c.font = `${o.weight ?? 400} ${Math.max(12, o.size ?? 12)}px ${o.font}`;
  c.textAlign = o.align ?? "left";
  c.fillText(text, x, y);
  c.restore();
}

function pill(c: CanvasRenderingContext2D, text: string, cx: number, y: number, pal: Palette, font: string, dashed = false): void {
  c.save();
  c.font = `500 12px ${font}`;
  const w = c.measureText(text).width + 22, h = 26;
  c.fillStyle = "rgba(7,9,13,0.7)";
  c.strokeStyle = pal.ivoryDim;
  c.lineWidth = 1;
  if (dashed) c.setLineDash([4, 3]);
  c.beginPath();
  c.roundRect(cx - w / 2, y - h / 2, w, h, 13);
  c.fill();
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = pal.ivory;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, cx, y + 0.5);
  c.restore();
}

function stick(c: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string, alpha = 1): void {
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = colour;
  c.fillStyle = colour;
  c.lineWidth = 2;
  c.lineCap = "round";
  const hip = y - size * 0.42, sh = y - size * 0.78;
  c.beginPath();
  c.moveTo(x - size * 0.14, y); c.lineTo(x, hip); c.lineTo(x + size * 0.14, y);
  c.moveTo(x, hip); c.lineTo(x, sh);
  c.moveTo(x - size * 0.2, sh + size * 0.06); c.lineTo(x + size * 0.2, sh + size * 0.06);
  c.stroke();
  c.beginPath();
  c.arc(x, y - size * 0.93, size * 0.12, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** The ground pane. */
function groundPane(c: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, i: MotionInput): PaneInfo {
  const pal = i.palette;
  card(c, r, pal);
  const titleY = r.y + 24;
  label(c, "The ground", r.x + 14, titleY, { weight: 600, colour: pal.ivory, font: i.font });
  const kmh = i.throwIn.groundSpeedMs * 3.6;
  label(c, kmh > 0 ? `${fmtKmh(kmh, 0)} at this latitude` : "does not move", r.x + 14 + 84, titleY, { colour: pal.ivoryDim, font: i.font });
  const plotX = r.x + 18, plotW = r.w - 36, groundY = r.y + r.h - 78, plotTop = r.y + 58;
  const plotH = groundY - plotTop;
  const spaceWidth = Math.max(i.throwIn.groundSpeedMs * i.flightS, 1e-9);
  const upSpan = Math.max(i.apexM * 1.1, 1);
  // across span: a person-width (3 m) in the Earth view, the whole toss in the Space view
  const across = 3 + (1 - i.lambda) * Math.max(0, spaceWidth - 3);
  const sc = paneScales(plotW - 36, plotH, across, upSpan);
  const t = i.progress * i.flightS;
  const cur = throwSample(i.throwIn, t);
  const x0 = plotX + 18 + (1 - i.lambda) * 0 + i.lambda * (plotW - 36) * 0.5;
  const px = (xm: number, groundX: number): number => x0 + sc.across * drawnX(xm, groundX, i.lambda);
  const py = (zm: number): number => groundY - sc.up * zm;
  // the ground
  c.save();
  c.fillStyle = "rgba(141,182,221,0.16)";
  c.fillRect(r.x + 1, groundY, r.w - 2, 8);
  c.strokeStyle = pal.globe;
  c.lineWidth = 1;
  c.beginPath(); c.moveTo(r.x + 1, groundY); c.lineTo(r.x + r.w - 1, groundY); c.stroke();
  // ticks stream by in the Space view (the ground moving under the picture)
  if (i.lambda < 0.999) {
    c.globalAlpha = 1 - i.lambda;
    c.strokeStyle = pal.ivoryDim;
    const step = Math.max(8, Math.round((sc.across * 100) / 4));
    for (let tx = r.x + 6; tx < r.x + r.w - 6; tx += step) { c.beginPath(); c.moveTo(tx, groundY); c.lineTo(tx - 6, groundY + 8); c.stroke(); }
  }
  c.restore();
  // the ghosts of the person at earlier times (Space only), the trail of the ball, then the people and the ball
  const nGhost = 5;
  if (i.lambda < 0.999) for (let k = 0; k < nGhost; k++) {
    const tk = (k / (nGhost - 1)) * i.flightS;
    if (tk > t + 1e-9) break;
    const s = throwSample(i.throwIn, tk);
    stick(c, px(s.groundX, s.groundX), groundY, 34, pal.ivoryDim, 0.5 * (1 - i.lambda) * (k === nGhost - 1 ? 0.2 : 1));
  }
  c.save();
  c.fillStyle = pal.ivoryDim;
  const trailN = 28;
  for (let k = 0; k <= trailN; k++) {
    const tk = (k / trailN) * t;
    const s = throwSample(i.throwIn, tk);
    c.globalAlpha = 0.7;
    c.beginPath();
    c.arc(px(s.ballX, s.groundX), py(s.ballZ), 1.8, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  stick(c, px(cur.groundX, cur.groundX), groundY, 34, pal.ivory);
  c.save();
  c.fillStyle = pal.globe;
  c.beginPath();
  c.arc(px(cur.ballX, cur.groundX), py(cur.ballZ), 5, 0, Math.PI * 2);
  c.fill();
  c.restore();
  // rulers: 1 m up, and a round length across
  const rulerUp = Math.max(sc.up, 1);
  c.save();
  c.strokeStyle = pal.ivory;
  c.lineWidth = 1.2;
  const rx = r.x + r.w - 26;
  c.beginPath(); c.moveTo(rx, groundY); c.lineTo(rx, groundY - rulerUp); c.moveTo(rx - 4, groundY); c.lineTo(rx + 4, groundY); c.moveTo(rx - 4, groundY - rulerUp); c.lineTo(rx + 4, groundY - rulerUp); c.stroke();
  c.restore();
  label(c, "1 m", rx + 6, groundY - rulerUp / 2 + 4, { colour: pal.ivory, font: i.font });
  const rulerM = niceKeyValue((plotW * 0.3) / sc.across);
  const ry = r.y + r.h - 18;
  c.save();
  c.strokeStyle = pal.ivory;
  c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(r.x + 16, ry); c.lineTo(r.x + 16 + rulerM * sc.across, ry); c.moveTo(r.x + 16, ry - 4); c.lineTo(r.x + 16, ry + 4); c.moveTo(r.x + 16 + rulerM * sc.across, ry - 4); c.lineTo(r.x + 16 + rulerM * sc.across, ry + 4); c.stroke();
  c.restore();
  label(c, `${rulerM.toLocaleString("en-US")} m`, r.x + 24 + rulerM * sc.across, ry + 4, { colour: pal.ivory, font: i.font });
  const badge = squeezeBadge(sc.squeeze);
  if (badge) pill(c, `Sideways squeezed \u00d7${Math.round(sc.squeeze)}`, r.x + r.w * 0.34, r.y + 50, pal, i.font, true);
  const space = i.lambda < 0.5;
  const caption = space ? "Ground, person and ball move along together" : "Straight up, straight down, back in the hand";
  pill(c, caption, r.x + r.w / 2, r.y + r.h - 42, pal, i.font);
  return { id: "ground", rect: r, squeeze: sc.squeeze, badge, caption };
}

/** The aircraft cabin pane: a cup under a hand-held bottle; the drink falls CABIN_FALL_M into the cup. */
function cabinPane(c: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, i: MotionInput): PaneInfo {
  const pal = i.palette;
  card(c, r, pal);
  const titleY = r.y + 24;
  label(c, "Aircraft cabin", r.x + 14, titleY, { weight: 600, colour: pal.ivory, font: i.font });
  label(c, fmtKmh(900, 0), r.x + 14 + 104, titleY, { colour: pal.ivoryDim, font: i.font });
  const tFall = Math.sqrt((2 * CABIN_FALL_M) / i.g);
  const tc = i.progress * tFall;
  const dx = CABIN_SPEED_MS * tc; // cabin and drink both move this far in the non-turning frame
  const spaceWidth = CABIN_SPEED_MS * tFall;
  const across = 3 + (1 - i.lambda) * (spaceWidth * 1.5);
  const plotW = r.w - 40, plotH = r.h - 130;
  const sc = paneScales(plotW, plotH, across, 3);
  const cabinW = Math.min(plotW * 0.55, 190), cabinH = cabinW * 0.62;
  const cx0 = r.x + 20 + cabinW * 0.5 + (1 - i.lambda) * 0 + i.lambda * (plotW - cabinW) * 0.5;
  const cy = r.y + 64 + cabinH * 0.5 + 6;
  const move = (1 - i.lambda) * Math.min(plotW - cabinW - 6, dx * sc.across);
  const cx = cx0 + move;
  if (i.lambda < 0.999) {
    // ghosts of the cabin at earlier moments
    c.save();
    for (let k = 1; k <= 2; k++) {
      c.globalAlpha = 0.32 * (1 - i.lambda) / k;
      c.strokeStyle = pal.ivoryDim;
      c.setLineDash([4, 4]);
      c.beginPath();
      c.roundRect(cx - move * (k / 3) - cabinW / 2, cy - cabinH / 2, cabinW, cabinH, 16);
      c.stroke();
    }
    c.restore();
  }
  c.save();
  c.fillStyle = "rgba(7,9,13,0.55)";
  c.strokeStyle = pal.ivory;
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(cx - cabinW / 2, cy - cabinH / 2, cabinW, cabinH, 16); c.fill(); c.stroke();
  c.strokeStyle = pal.ivoryDim;
  c.lineWidth = 1.5;
  for (let k = -1; k <= 1; k++) { c.beginPath(); c.roundRect(cx + k * cabinW * 0.27 - 16, cy - cabinH * 0.36, 32, 16, 8); c.stroke(); }
  // the table, the cup, the bottle
  const tableY = cy + cabinH * 0.28;
  c.fillStyle = pal.ivoryDim;
  c.fillRect(cx - cabinW * 0.22, tableY, cabinW * 0.44, 3);
  c.strokeStyle = pal.ivory;
  c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(cx - 8, tableY - 12); c.lineTo(cx - 5, tableY); c.lineTo(cx + 5, tableY); c.lineTo(cx + 8, tableY - 12); c.stroke();
  const topY = cy - cabinH * 0.3;
  c.strokeRect(cx - 9, topY - 14, 18, 14);
  // the drink: from the bottle down into the cup, in the cabin's frame (the cabin moves; the drink moves with it)
  const fall = Math.min(1, tc / tFall);
  const dropY = topY + fall * (tableY - 12 - topY);
  c.fillStyle = pal.globe;
  c.beginPath(); c.arc(cx, dropY, 3.5, 0, Math.PI * 2); c.fill();
  c.restore();
  const space = i.lambda < 0.5;
  const caption = space ? "Cabin and drink move along together" : "The drink falls straight down into the cup";
  pill(c, caption, r.x + r.w / 2, r.y + r.h - 42, pal, i.font);
  const badge = squeezeBadge(sc.squeeze);
  if (badge) pill(c, `Sideways squeezed \u00d7${Math.round(sc.squeeze)}`, r.x + r.w * 0.34, r.y + 50, pal, i.font, true);
  // rulers: 1 m (the cabin is about 3 m wide) and the distance the cabin travels while the drink falls
  const rulerM = niceKeyValue((plotW * 0.3) / sc.across);
  const ry = r.y + r.h - 18;
  c.save();
  c.strokeStyle = pal.ivory;
  c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(r.x + 16, ry); c.lineTo(r.x + 16 + rulerM * sc.across, ry); c.moveTo(r.x + 16, ry - 4); c.lineTo(r.x + 16, ry + 4); c.moveTo(r.x + 16 + rulerM * sc.across, ry - 4); c.lineTo(r.x + 16 + rulerM * sc.across, ry + 4); c.stroke();
  c.restore();
  label(c, `${rulerM.toLocaleString("en-US")} m`, r.x + 24 + rulerM * sc.across, ry + 4, { colour: pal.ivory, font: i.font });
  return { id: "cabin", rect: r, squeeze: sc.squeeze, badge, caption };
}

/** Both panes (or one) inside `area`. */
export function drawMotion(c: CanvasRenderingContext2D, area: { x: number; y: number; w: number; h: number }, i: MotionInput): PaneInfo[] {
  const panes: PaneInfo[] = [];
  const gap = 14;
  const h = Math.min(area.h, 360);
  const y = area.y + Math.max(0, (area.h - h) / 2);
  if (i.show === "both") {
    const w = (area.w - gap) / 2;
    panes.push(cabinPane(c, { x: area.x, y, w, h }, i));
    panes.push(groundPane(c, { x: area.x + w + gap, y, w, h }, i));
  } else if (i.show === "cabin") panes.push(cabinPane(c, { x: area.x, y, w: area.w, h }, i));
  else panes.push(groundPane(c, { x: area.x, y, w: area.w, h }, i));
  return panes;
}
