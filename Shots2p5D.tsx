import React, { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";

// ═════════════════════════════════════════════════════════════════════
//  محرك لقطات 2.5D لحكايا الإيمان
//  كل لقطة: بيئة + إضاءة + حركة كاميرا + زاوية، مرسومة بطبقات ذات عمق (Parallax).
//  لا وجوه ولا أشخاص: رموز طبيعية فقط.
// ═════════════════════════════════════════════════════════════════════

export type Environment =
  | "desert" | "mountains" | "cave" | "sea" | "ship"
  | "fire" | "well" | "palm" | "night-sky" | "dawn";
export type Lighting =
  | "moonlight" | "starlight" | "dawn" | "golden-hour" | "firelight"
  | "cave-glow" | "overcast" | "dusk" | "midday";
export type CameraMove =
  | "push-in" | "pull-out" | "pan-left" | "pan-right"
  | "tilt-up" | "tilt-down" | "crane-up" | "orbit-left" | "orbit-right";
export type CameraAngle = "low" | "eye" | "high" | "wide" | "close";
export type Extra = "birds" | "clouds" | "fog" | "embers" | "dust" | "stars" | "rays";

export interface Shot {
  id: string;
  text: string; // نص التعليق الصوتي (مشكَّل). يقرؤه مولّد الصوت بالترتيب
  caption?: string; // نص العرض (بلا تشكيل). الافتراضي: text بعد تجريد التشكيل
  description: string; // وصف اللقطة (للقصة المصورة)
  environment: Environment;
  lighting: Lighting;
  camera: { move: CameraMove; angle: CameraAngle; intensity?: number };
  extras?: Extra[];
  seed: number;
  highlightWords: string[];
  showVerse?: boolean;
  showCta?: boolean;
}

export interface ShotsEpisodeData {
  seriesTitle: string;
  channelHandle: string;
  episodeTitle?: string;
  ctaText: string;
  sourceLabel: string;
  audioSrc: string;
  fps: number;
  palette: { primary: string; accent: string; background: string; ink: string };
  shots: Shot[];
  verse?: { ayah: string; ref: string };
}

const W = 1080;
const H = 1920;
const FONT_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800;900&family=Tajawal:wght@500;700;800&display=swap');
`;
const strip = (s: string) => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");

// ───────────── عشوائية ثابتة (نفس البذرة = نفس الرسم في كل إطار) ─────────────
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// ───────────── الإضاءة ─────────────
interface LightPreset {
  skyTop: string; skyBot: string; glow: string; far: string; mid: string;
  hero: string; near: string; fg: string; rim: string; fog: string;
  stars: number; vignette: number; disc: "moon" | "sun" | "none";
}
const LIGHT: Record<Lighting, LightPreset> = {
  moonlight: { skyTop: "#050B1A", skyBot: "#16305A", glow: "#CFE0FF", far: "#1B3158", mid: "#122443", hero: "#0D1B33", near: "#08121F", fg: "#040A12", rim: "#9DB8E8", fog: "#223B66", stars: 0.7, vignette: 0.55, disc: "moon" },
  starlight: { skyTop: "#02050E", skyBot: "#0A1A38", glow: "#9DB8E8", far: "#12264A", mid: "#0C1B38", hero: "#091428", near: "#050C1A", fg: "#030812", rim: "#7FA0DA", fog: "#14284C", stars: 1, vignette: 0.6, disc: "none" },
  dawn: { skyTop: "#2A2D5C", skyBot: "#F0A868", glow: "#FFD58A", far: "#6B5A86", mid: "#4A4672", hero: "#2E2F54", near: "#1D2040", fg: "#12142C", rim: "#FFC98A", fog: "#E8B98E", stars: 0.15, vignette: 0.4, disc: "sun" },
  "golden-hour": { skyTop: "#E88F4E", skyBot: "#FFE0A0", glow: "#FFF1C4", far: "#C9855A", mid: "#9E6444", hero: "#6E4531", near: "#4A2E22", fg: "#2A1A14", rim: "#FFD58A", fog: "#F5C98E", stars: 0, vignette: 0.35, disc: "sun" },
  firelight: { skyTop: "#07070E", skyBot: "#2A1608", glow: "#FF9A3C", far: "#1A1116", mid: "#140D12", hero: "#0E0A0E", near: "#0A070A", fg: "#050304", rim: "#FFB45A", fog: "#3A1E10", stars: 0.25, vignette: 0.65, disc: "none" },
  "cave-glow": { skyTop: "#070D1C", skyBot: "#22375C", glow: "#F0B65A", far: "#243A60", mid: "#1A2C4A", hero: "#13233D", near: "#0B1526", fg: "#050B14", rim: "#E0A938", fog: "#2A4068", stars: 0.55, vignette: 0.5, disc: "none" },
  overcast: { skyTop: "#263042", skyBot: "#6B788A", glow: "#C9D3E0", far: "#4C586B", mid: "#3A4658", hero: "#2A3446", near: "#1D2634", fg: "#121A24", rim: "#AEBBCB", fog: "#8C98A8", stars: 0, vignette: 0.45, disc: "none" },
  dusk: { skyTop: "#1A1E4A", skyBot: "#D2694C", glow: "#FF9A6A", far: "#5B3A5E", mid: "#3E2C52", hero: "#271E3E", near: "#181330", fg: "#0C0A1C", rim: "#FF9A6A", fog: "#B05A5A", stars: 0.3, vignette: 0.5, disc: "sun" },
  midday: { skyTop: "#4C9BE6", skyBot: "#CDE8FF", glow: "#FFFFFF", far: "#9FB7C8", mid: "#7F9AAE", hero: "#5F7A90", near: "#435A6E", fg: "#2C3F50", rim: "#FFFFFF", fog: "#DDEEFF", stars: 0, vignette: 0.3, disc: "sun" },
};

// ───────────── الزاوية ─────────────
const ANGLE: Record<CameraAngle, { horizon: number; hero: number; tilt: number }> = {
  low: { horizon: 0.64, hero: 1.2, tilt: -1.4 },
  eye: { horizon: 0.55, hero: 1, tilt: 0 },
  high: { horizon: 0.4, hero: 0.9, tilt: 1.4 },
  wide: { horizon: 0.5, hero: 0.7, tilt: 0 },
  close: { horizon: 0.6, hero: 1.65, tilt: 0 },
};

// ───────────── الكاميرا ─────────────
interface Cam { panX: number; panY: number; zoom: number; orbit: number }
const cameraAt = (move: CameraMove, k: number, e: number): Cam => {
  const c: Cam = { panX: 0, panY: 0, zoom: 0, orbit: 0 };
  switch (move) {
    case "push-in": c.zoom = 0.32 * k * e; break;
    case "pull-out": c.zoom = 0.32 * k * (1 - e); break;
    case "pan-left": c.panX = -230 * k * (e - 0.5); break;
    case "pan-right": c.panX = 230 * k * (e - 0.5); break;
    case "tilt-up": c.panY = 220 * k * (e - 0.5); break;
    case "tilt-down": c.panY = -220 * k * (e - 0.5); break;
    case "crane-up": c.panY = 240 * k * (e - 0.5); c.zoom = 0.14 * k * (1 - e); break;
    case "orbit-left": c.orbit = -380 * k * (e - 0.5); break;
    case "orbit-right": c.orbit = 380 * k * (e - 0.5); break;
  }
  return c;
};

const Layer: React.FC<{ d: number; cam: Cam; children?: React.ReactNode }> = ({ d, cam, children }) => {
  const dx = cam.panX * d + cam.orbit * (d - 0.45);
  const dy = cam.panY * d;
  const sc = 1 + cam.zoom * (0.25 + 0.75 * d);
  return (
    <g transform={`translate(${W / 2 + dx} ${H / 2 + dy}) scale(${sc}) translate(${-W / 2} ${-H / 2})`}>
      {children}
    </g>
  );
};

// ───────────── مولّدات الأشكال ─────────────
type R = () => number;
const mountainPath = (r: R, baseY: number, amp: number, minStep = 130, maxStep = 250) => {
  let x = -340;
  let d = `M -340 ${H + 400} L -340 ${baseY}`;
  let peak = true;
  while (x < W + 340) {
    const step = minStep + r() * (maxStep - minStep);
    x += step;
    const y = peak ? baseY - amp * (0.45 + 0.55 * r()) : baseY - amp * (0.05 + 0.25 * r());
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    peak = !peak;
  }
  return `${d} L ${W + 340} ${H + 400} Z`;
};
const duneTop = (r: R, baseY: number, amp: number) => {
  const p1 = r() * 6; const p2 = r() * 6; const l1 = 230 + r() * 160; const l2 = 110 + r() * 80;
  const pts: string[] = [];
  for (let x = -340; x <= W + 340; x += 40) {
    const y = baseY - amp * (0.5 * Math.sin(x / l1 + p1) + 0.3 * Math.sin(x / l2 + p2) + 0.2);
    pts.push(`${x} ${y.toFixed(1)}`);
  }
  return pts;
};
const dunePath = (r: R, baseY: number, amp: number) => `M -340 ${H + 400} L ${duneTop(r, baseY, amp).join(" L ")} L ${W + 340} ${H + 400} Z`;
const dunePoly = (pts: string[]) => `M ${pts.join(" L ")}`;
const wavePath = (y: number, amp: number) => {
  let d = `M -400 ${y} Q -350 ${y - amp} -300 ${y}`;
  for (let x = -200; x <= 1500; x += 100) d += ` T ${x} ${y}`;
  return d;
};

// ───────────── عناصر البطل ─────────────
const Moon: React.FC<{ x: number; y: number; r: number; c: string }> = ({ x, y, r, c }) => (
  <g>
    <circle cx={x} cy={y} r={r * 2.6} fill={c} fillOpacity="0.10" />
    <circle cx={x} cy={y} r={r * 1.7} fill={c} fillOpacity="0.14" />
    <circle cx={x} cy={y} r={r} fill="#F3E3B3" fillOpacity="0.96" />
  </g>
);
const Sun: React.FC<{ x: number; y: number; r: number; c: string; rays?: boolean; frame: number }> = ({ x, y, r, c, rays, frame }) => (
  <g>
    <circle cx={x} cy={y} r={r * 3.4} fill={c} fillOpacity="0.14" />
    <circle cx={x} cy={y} r={r * 2.0} fill={c} fillOpacity="0.22" />
    {rays &&
      Array.from({ length: 9 }, (_, i) => {
        const a = -Math.PI + (i / 8) * Math.PI;
        const len = r * (5 + 1.2 * Math.sin(frame * 0.05 + i));
        return <line key={i} x1={x} y1={y} x2={x + Math.cos(a) * len} y2={y + Math.sin(a) * len} stroke={c} strokeOpacity="0.22" strokeWidth="6" strokeLinecap="round" />;
      })}
    <circle cx={x} cy={y} r={r} fill="#FFF3C9" fillOpacity="0.96" />
  </g>
);
const Palm: React.FC<{ x: number; y: number; s: number; sway: number; col: string; dates?: boolean; rim: string }> = ({ x, y, s, sway, col, dates, rim }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M 0 0 C 12 -90 22 -170 52 -250" fill="none" stroke={col} strokeWidth="26" strokeLinecap="round" />
    {[[-190, 14], [-140, -50], [-60, -92], [50, -92], [140, -50], [190, 14]].map(([dx, dy], i) => (
      <path key={i} d={`M 52 -250 Q ${52 + dx * 0.5} ${-250 + dy - 40 + sway * 0.5} ${52 + dx + sway * (0.6 + 0.2 * i)} ${-250 + dy + 70}`} fill="none" stroke={col} strokeWidth="14" strokeLinecap="round" />
    ))}
    {dates && [[40, -232], [58, -224], [72, -234], [50, -212], [66, -208]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="9" fill={rim} />)}
  </g>
);

// ───────────── مشهد اللقطة ─────────────
export const ShotScene: React.FC<{ shot: Shot; t: number; frame: number }> = ({ shot, t, frame }) => {
  const L = LIGHT[shot.lighting];
  const A = ANGLE[shot.camera.angle];
  const cam = cameraAt(shot.camera.move, shot.camera.intensity ?? 1, ease(t));
  const r = mulberry32(shot.seed || 1);
  const id = (n: string) => `${shot.id}-${n}`;
  const horizon = A.horizon * H;
  const hs = A.hero;
  const extras = shot.extras || [];
  const heroX = W * (0.34 + r() * 0.32);
  const heroY = horizon + 170;
  const sway = Math.sin(frame * 0.05) * 6;
  const env = shot.environment;

  // سماء
  const moonX = W * (0.2 + r() * 0.6);
  const moonY = H * (0.1 + r() * 0.13);
  const sunX = W * (0.25 + r() * 0.5);
  const sunY = horizon - 40 - r() * 70;
  const starCount = Math.round(70 * L.stars);
  const stars = Array.from({ length: starCount }, (_, i) => {
    const sx = r() * (W + 200) - 100;
    const sy = r() * horizon * 0.95;
    const sr = 1.4 + r() * 2.6;
    return <circle key={i} cx={sx} cy={sy} r={sr} fill="#F6EFE4" fillOpacity={0.35 + 0.5 * Math.abs(Math.sin(frame * 0.06 + i * 1.3))} />;
  });
  const cloudCount = extras.includes("clouds") || shot.lighting === "overcast" ? 5 : shot.lighting === "dawn" || shot.lighting === "midday" ? 3 : 0;
  const clouds = Array.from({ length: cloudCount }, (_, i) => {
    const cx = ((r() * (W + 600) + frame * (0.4 + i * 0.12)) % (W + 600)) - 300;
    const cy = horizon * (0.18 + r() * 0.5);
    const cw = 150 + r() * 170;
    return (
      <g key={i} fillOpacity="0.22" fill={L.glow}>
        <ellipse cx={cx} cy={cy} rx={cw} ry={cw * 0.2} />
        <ellipse cx={cx + cw * 0.4} cy={cy - cw * 0.1} rx={cw * 0.55} ry={cw * 0.17} />
      </g>
    );
  });

  // سلاسل الجبال والكثبان
  const farPath = env === "desert" || env === "palm" || env === "dawn" ? dunePath(r, horizon - 30, 150) : mountainPath(r, horizon - 10, 300 * hs);
  const midPath = env === "sea" || env === "ship" ? "" : env === "desert" || env === "palm" ? dunePath(r, horizon + 90, 190) : mountainPath(r, horizon + 120, 220 * hs, 90, 190);
  const nearPts = duneTop(r, horizon + 330, 150);
  const nearPath = `M -340 ${H + 400} L ${nearPts.join(" L ")} L ${W + 340} ${H + 400} Z`;
  const rocks = Array.from({ length: 6 }, (_, i) => {
    const rx = r() * (W + 500) - 250;
    const ry = H * (0.78 + r() * 0.2);
    const rs = 40 + r() * 90;
    return <path key={i} d={`M ${rx - rs} ${ry + rs * 0.5} L ${rx - rs * 0.5} ${ry - rs * 0.4} L ${rx + rs * 0.2} ${ry - rs * 0.6} L ${rx + rs} ${ry + rs * 0.5} Z`} fill={L.fg} />;
  });
  const tufts = Array.from({ length: 9 }, (_, i) => {
    const tx = r() * (W + 500) - 250;
    const ty = H * (0.84 + r() * 0.12);
    return (
      <g key={i} stroke={L.fg} strokeWidth="7" strokeLinecap="round" fill="none">
        <path d={`M ${tx} ${ty} q -10 -50 -30 -80`} />
        <path d={`M ${tx} ${ty} q 4 -60 6 -100`} />
        <path d={`M ${tx} ${ty} q 14 -46 36 -70`} />
      </g>
    );
  });

  // البطل حسب البيئة
  let hero: React.ReactNode = null;
  const waveGlow = L.disc === "sun" ? sunX : moonX;
  if (env === "mountains") {
    hero = (
      <g transform={`translate(${heroX} ${heroY}) scale(${hs * 1.15})`}>
        <path d="M -330 0 L -60 -430 L 30 -330 L 150 -520 L 360 0 Z" fill={L.hero} stroke={L.rim} strokeOpacity="0.35" strokeWidth="4" strokeLinejoin="round" />
        <path d="M 150 -520 L 360 0 L 190 0 L 120 -260 Z" fill={L.rim} fillOpacity="0.10" />
      </g>
    );
  } else if (env === "cave") {
    const glow = 60 + Math.sin(frame * 0.12) * 8;
    hero = (
      <g transform={`translate(${heroX} ${heroY}) scale(${hs})`}>
        <path d="M -420 40 L -190 -190 L -90 -150 L 60 -420 L 250 -230 L 340 -290 L 540 40 Z" fill={L.hero} stroke={L.rim} strokeOpacity="0.3" strokeWidth="4" strokeLinejoin="round" />
        <path d="M -70 40 L -70 -70 Q -70 -170 20 -170 Q 110 -170 110 -70 L 110 40 Z" fill="#02040A" />
        <circle cx="20" cy="-10" r={glow * 1.6} fill={L.glow} fillOpacity="0.14" />
        <circle cx="20" cy="-6" r={glow} fill={L.glow} fillOpacity="0.28" />
        <circle cx="20" cy="2" r="26" fill="#FFE2A0" fillOpacity="0.7" />
        <path d="M -380 70 Q -200 20 -90 62" fill="none" stroke={L.rim} strokeOpacity="0.5" strokeWidth="6" strokeDasharray="16 16" />
      </g>
    );
  } else if (env === "ship") {
    hero = (
      <g transform={`translate(${heroX} ${heroY - 50 + Math.sin(frame * 0.09) * 10}) scale(${hs * 1.5}) rotate(${Math.sin(frame * 0.06) * 2.5})`}>
        <path d="M -110 0 L 110 0 L 78 44 L -78 44 Z" fill={L.hero} stroke={L.rim} strokeOpacity="0.6" strokeWidth="3" strokeLinejoin="round" />
        <line x1="0" y1="0" x2="0" y2="-150" stroke={L.rim} strokeOpacity="0.7" strokeWidth="5" />
        <path d="M 8 -144 L 96 -26 L 8 -26 Z" fill="#E9D9B0" fillOpacity="0.9" />
        <path d="M -8 -112 L -70 -32 L -8 -32 Z" fill="#E9D9B0" fillOpacity="0.72" />
      </g>
    );
  } else if (env === "fire") {
    hero = (
      <g transform={`translate(${heroX} ${heroY + 40}) scale(${hs * 1.5})`}>
        <circle cx="0" cy="-90" r={190 + Math.sin(frame * 0.1) * 6} fill="#8FB8E8" fillOpacity="0.1" />
        <circle cx="0" cy="-90" r="190" fill="none" stroke="#BFD8F5" strokeOpacity="0.28" strokeWidth="3" />
        {[[-120, 0.62, 0], [120, 0.62, 1.3], [0, 1, 2.1]].map(([dx, sc, ph], i) => (
          <g key={i} transform={`translate(${dx} 0) scale(${sc} ${sc * (1 + Math.sin(frame * 0.22 + ph) * 0.07)})`}>
            <path d="M 0 0 C -74 -12 -80 -88 -32 -130 C -26 -94 -6 -88 0 -118 C 2 -160 32 -180 20 -224 C 74 -170 82 -84 60 -44 C 45 -14 25 0 0 0 Z" fill="#E9A23B" />
            <path d="M 0 0 C -38 -8 -42 -56 -14 -84 C -8 -62 6 -62 10 -82 C 30 -58 36 -20 0 0 Z" fill="#F7D37A" />
          </g>
        ))}
      </g>
    );
  } else if (env === "well") {
    hero = (
      <g transform={`translate(${heroX} ${heroY}) scale(${hs * 1.3})`}>
        <ellipse cx="0" cy="0" rx="210" ry="64" fill={L.hero} stroke={L.rim} strokeOpacity="0.55" strokeWidth="4" />
        <ellipse cx="0" cy="8" rx="172" ry="48" fill="#02050B" />
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return <ellipse key={i} cx={Math.cos(a) * 210} cy={Math.sin(a) * 64} rx="15" ry="10" fill={L.near} stroke={L.rim} strokeOpacity="0.3" />;
        })}
        <circle cx="0" cy="22" r={12 + Math.sin(frame * 0.1) * 3} fill={L.glow} fillOpacity="0.4" />
      </g>
    );
  } else if (env === "palm") {
    hero = (
      <g>
        <Palm x={heroX} y={heroY + 40} s={hs * 1.35} sway={sway} col={L.hero} dates rim={L.rim} />
        <Palm x={heroX + 230 * hs} y={heroY + 70} s={hs * 0.8} sway={-sway} col={L.near} rim={L.rim} />
      </g>
    );
  } else if (env === "desert") {
    hero = (
      <g transform={`translate(${heroX} ${heroY + 30}) scale(${hs})`}>
        <path d="M -150 0 L -20 -150 L 130 0 Z" fill={L.hero} stroke={L.rim} strokeOpacity="0.4" strokeWidth="3" strokeLinejoin="round" />
        <line x1="-20" y1="-150" x2="-20" y2="-200" stroke={L.rim} strokeOpacity="0.6" strokeWidth="5" />
        <path d="M -60 0 L -20 -90 L 20 0 Z" fill="#02050B" fillOpacity="0.7" />
        <Palm x={210} y={10} s={0.7} sway={sway} col={L.near} rim={L.rim} />
      </g>
    );
  } else if (env === "night-sky") {
    hero = (
      <g transform={`translate(${W / 2} ${horizon * 0.62})`}>
        {[1, 2, 3, 4].map((k) => (
          <circle key={k} cx="0" cy="0" r={(70 + k * 70) * hs * (1 + Math.sin(frame * 0.05 + k) * 0.03)} fill="none" stroke={L.rim} strokeOpacity={0.5 - k * 0.09} strokeWidth="3" />
        ))}
        <circle cx="0" cy="0" r={34 * hs} fill={L.glow} fillOpacity="0.85" />
      </g>
    );
  } else if (env === "dawn") {
    hero = <Sun x={W * 0.5} y={horizon - 20} r={74 * hs} c={L.glow} rays frame={frame} />;
  }

  // الجسيمات والغلالات
  const embers = extras.includes("embers") || env === "fire";
  const emberNodes = embers
    ? Array.from({ length: 16 }, (_, i) => (
        <circle key={i} cx={heroX - 120 + ((i * 53) % 260) + Math.sin(frame * 0.1 + i) * 14} cy={heroY - ((frame * 2.4 + i * 61) % 600)} r="4" fill="#F7D37A" fillOpacity="0.8" />
      ))
    : null;
  const dust = extras.includes("dust")
    ? Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={((i * 97 + frame * (1 + (i % 3) * 0.6)) % (W + 200)) - 100} cy={H * 0.45 + ((i * 131) % 700) + Math.sin(frame * 0.04 + i) * 20} r={2 + (i % 3)} fill={L.glow} fillOpacity="0.28" />
      ))
    : null;
  const birds = extras.includes("birds")
    ? [0, 1, 2, 3].map((i) => {
        const bx = ((frame * (2.2 + i * 0.4) + i * 260) % (W + 300)) - 150;
        const by = horizon * (0.3 + i * 0.1) + Math.sin(frame * 0.12 + i) * 14;
        const flap = Math.sin(frame * 0.4 + i) * 9;
        return <path key={i} d={`M ${bx - 26} ${by + flap} Q ${bx - 10} ${by - 8} ${bx} ${by} Q ${bx + 10} ${by - 8} ${bx + 26} ${by + flap}`} fill="none" stroke={L.fg} strokeWidth="5" strokeLinecap="round" />;
      })
    : null;
  const fogOn = extras.includes("fog") || shot.lighting === "overcast";
  const raysOn = extras.includes("rays") || env === "cave";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.skyTop} />
          <stop offset="1" stopColor={L.skyBot} />
        </linearGradient>
        <radialGradient id={id("vig")} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={L.vignette} />
        </radialGradient>
        <linearGradient id={id("fog")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.fog} stopOpacity="0" />
          <stop offset="0.5" stopColor={L.fog} stopOpacity="0.45" />
          <stop offset="1" stopColor={L.fog} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("shade")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.35" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
      </defs>

      <g transform={`rotate(${A.tilt} ${W / 2} ${H / 2})`}>
        <Layer d={0.02} cam={cam}>
          <rect x={-400} y={-400} width={W + 800} height={H + 800} fill={`url(#${id("sky")})`} />
          {stars}
          {L.disc === "moon" && <Moon x={moonX} y={moonY} r={64} c={L.glow} />}
          {L.disc === "sun" && <Sun x={sunX} y={sunY} r={68} c={L.glow} rays={shot.lighting === "dawn" && env !== "dawn"} frame={frame} />}
          {clouds}
        </Layer>
        <Layer d={0.2} cam={cam}>
          <path d={farPath} fill={L.far} />
          <path d={farPath} fill="none" stroke={L.rim} strokeOpacity="0.28" strokeWidth="4" />
        </Layer>
        {midPath && (
          <Layer d={0.42} cam={cam}>
            <path d={midPath} fill={L.mid} />
            <path d={midPath} fill="none" stroke={L.rim} strokeOpacity="0.22" strokeWidth="3" />
          </Layer>
        )}
        {(env === "sea" || env === "ship") && (
          <Layer d={0.45} cam={cam}>
            <rect x={-400} y={horizon} width={W + 800} height={H} fill={L.mid} />
            <path d={`M ${waveGlow - 70} ${horizon} L ${waveGlow + 70} ${horizon} L ${waveGlow + 190} ${H} L ${waveGlow - 190} ${H} Z`} fill={L.glow} fillOpacity="0.07" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={`translate(${(frame * (0.9 + i * 0.3) + i * 53) % 200} 0)`}>
                <path d={wavePath(horizon + 80 + i * 70, 16 + i * 5)} fill="none" stroke={L.rim} strokeOpacity={0.14 + i * 0.07} strokeWidth="4" />
              </g>
            ))}
          </Layer>
        )}
        <Layer d={0.68} cam={cam}>
          {hero}
        </Layer>
        {env !== "sea" && env !== "ship" && (
          <Layer d={0.85} cam={cam}>
            <path d={nearPath} fill={L.near} />
            <path d={nearPath} fill="none" stroke={L.rim} strokeOpacity="0.2" strokeWidth="3" />
          </Layer>
        )}
        {(env === "sea" || env === "ship") && (
          <Layer d={0.9} cam={cam}>
            {[0, 1].map((i) => (
              <g key={i} transform={`translate(${(frame * (1.2 + i * 0.4) + i * 71) % 200} 0)`}>
                <path d={`${wavePath(H * (0.84 + i * 0.07), 22)} L 1500 ${H + 400} L -400 ${H + 400} Z`} fill={L.near} fillOpacity="0.95" stroke={L.rim} strokeOpacity={0.25} strokeWidth="4" />
              </g>
            ))}
          </Layer>
        )}
        <Layer d={1} cam={cam}>
          {env !== "sea" && env !== "ship" && rocks}
          {env !== "sea" && env !== "ship" && tufts}
          {emberNodes}
          {dust}
        </Layer>
        <Layer d={0.3} cam={cam}>{birds}</Layer>

        {fogOn && (
          <Layer d={0.55} cam={cam}>
            {[0, 1].map((i) => (
              <rect key={i} x={((frame * (0.5 + i * 0.3) + i * 400) % 900) - 700} y={horizon - 120 + i * 200} width={W + 1400} height={300} fill={`url(#${id("fog")})`} />
            ))}
          </Layer>
        )}
        {raysOn && (
          <Layer d={0.5} cam={cam}>
            {[0, 1, 2].map((i) => (
              <path key={i} d={`M ${heroX - 20} ${heroY - 40} L ${heroX - 260 + i * 260} ${H} L ${heroX - 150 + i * 260} ${H} Z`} fill={L.glow} fillOpacity={0.09 + 0.04 * Math.sin(frame * 0.05 + i)} />
            ))}
          </Layer>
        )}
      </g>

      <rect width={W} height={H} fill={`url(#${id("shade")})`} />
      <rect width={W} height={H} fill={`url(#${id("vig")})`} />
    </svg>
  );
};

// ───────────── الواجهة فوق اللقطة ─────────────
const Chrome: React.FC<{
  data: ShotsEpisodeData; shot: Shot; localFrame: number; duration: number; globalProgress: number; isLast: boolean;
}> = ({ data, shot, localFrame, duration, globalProgress, isLast }) => {
  const words = strip(shot.caption || shot.text).split(/\s+/).filter(Boolean);
  const p = Math.min(0.999, Math.max(0, localFrame / Math.max(1, duration)));
  const active = Math.min(words.length - 1, Math.floor(p * words.length * 1.05));
  const hl = (shot.highlightWords || []).map(strip);
  const capIn = interpolate(localFrame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const gold = data.palette.accent;
  return (
    <AbsoluteFill dir="rtl" style={{ fontFamily: "'Cairo','Tajawal',sans-serif" }}>
      <div style={{ position: "absolute", top: 76, left: 56, right: 56, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "10px 22px", borderRadius: 999, background: "rgba(8,12,20,0.55)", border: `1.5px solid ${gold}77` }}>
          <span style={{ width: 11, height: 11, borderRadius: "50%", background: gold }} />
          <span style={{ fontSize: 28, fontWeight: 800, color: "#F6EFE4" }}>{strip(data.seriesTitle)}</span>
        </div>
        <span dir="ltr" style={{ fontFamily: "'Tajawal',sans-serif", fontSize: 26, fontWeight: 700, color: gold, padding: "8px 18px", borderRadius: 999, background: "rgba(8,12,20,0.55)" }}>
          {data.channelHandle}
        </span>
      </div>

      <div style={{ position: "absolute", left: 56, right: 56, bottom: 250, display: "flex", flexDirection: "column", alignItems: "center", gap: 22, opacity: capIn }}>
        {shot.showVerse && data.verse && (
          <div style={{ padding: "16px 30px", borderRadius: 22, background: "rgba(8,12,20,0.62)", border: `1.5px solid ${gold}88`, textAlign: "center" }}>
            <div style={{ fontSize: 38, fontWeight: 700, color: "#F6EFE4", lineHeight: 1.6 }}>﴿{strip(data.verse.ayah)}﴾</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: gold }}>{data.verse.ref}</div>
          </div>
        )}
        <div style={{ maxWidth: 940, padding: "22px 34px", borderRadius: 30, background: "rgba(8,12,20,0.58)", textAlign: "center", lineHeight: 1.55 }}>
          {words.map((w, i) => {
            const isHl = hl.some((h) => h && (w.includes(h) || h.includes(w)));
            const color = i === active ? gold : isHl ? "#FFE2A0" : "#F6EFE4";
            return (
              <span key={i} style={{ fontSize: i === active ? 60 : 54, fontWeight: 900, color, marginInline: 9, textShadow: "0 3px 14px rgba(0,0,0,0.6)", display: "inline-block", transform: i === active ? "translateY(-3px)" : "none" }}>
                {w}
              </span>
            );
          })}
        </div>
        {isLast && (
          <div style={{ padding: "16px 32px", borderRadius: 22, background: data.palette.primary, border: `2px solid ${gold}`, color: data.palette.background, fontSize: 34, fontWeight: 800 }}>
            {strip(data.ctaText)}
          </div>
        )}
      </div>

      <div style={{ position: "absolute", left: 56, right: 56, bottom: 76, display: "flex", flexDirection: "column", gap: 16 }}>
        {isLast && <div style={{ textAlign: "center", fontSize: 26, fontWeight: 700, color: gold }}>{strip(data.sourceLabel)}</div>}
        <div style={{ height: 8, borderRadius: 999, background: "rgba(246,239,228,0.18)", overflow: "hidden" }}>
          <div style={{ width: `${Math.round(globalProgress * 100)}%`, height: "100%", background: gold }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const ShotView: React.FC<{ data: ShotsEpisodeData; shot: Shot; duration: number; index: number; total: number; startFrame: number; totalFrames: number }> = ({ data, shot, duration, index, total, startFrame, totalFrames }) => {
  const frame = useCurrentFrame();
  const fadeIn = index === 0 ? 1 : interpolate(frame, [0, 7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const t = Math.min(1, frame / Math.max(1, duration));
  return (
    <AbsoluteFill style={{ opacity: fadeIn, backgroundColor: "#05080F" }}>
      <ShotScene shot={shot} t={t} frame={frame + index * 37} />
      <Chrome data={data} shot={shot} localFrame={frame} duration={duration} globalProgress={Math.min(1, (startFrame + frame) / totalFrames)} isLast={index === total - 1 || Boolean(shot.showCta)} />
    </AbsoluteFill>
  );
};

interface SpeechTiming { durationSec: number; totalFrames?: number; cuesTiming?: Array<{ startFrame: number; endFrame: number; durationInFrames: number }> }

export const ShotsVideo: React.FC<{ data: ShotsEpisodeData }> = ({ data }) => {
  const [timing, setTiming] = useState<SpeechTiming | null>(null);
  const [handle] = useState(() => delayRender("Load speech timing JSON"));
  useEffect(() => {
    let active = true;
    fetch(staticFile("speech-timing.json"))
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json && typeof json.durationSec === "number") setTiming(json);
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
    return () => { active = false; };
  }, [handle]);

  const fps = data.fps || 30;
  const slots = useMemo(() => {
    const shots = data.shots;
    const ct = timing?.cuesTiming;
    if (ct && ct.length === shots.length) {
      return shots.map((_, i) => ({ from: ct[i].startFrame, dur: ct[i].durationInFrames }));
    }
    const total = timing?.totalFrames || Math.round(shots.length * 2.6 * fps);
    const weights = shots.map((s) => Math.max(8, s.text.replace(/\s+/g, "").length));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0;
    return shots.map((_, i) => {
      const dur = i === shots.length - 1 ? Math.max(30, total - cursor) : Math.max(30, Math.round((weights[i] / sum) * total));
      const slot = { from: cursor, dur };
      cursor += dur;
      return slot;
    });
  }, [data.shots, timing, fps]);
  const totalFrames = slots.reduce((m, s) => Math.max(m, s.from + s.dur), 1);

  return (
    <AbsoluteFill style={{ backgroundColor: "#05080F" }}>
      <style>{FONT_CSS}</style>
      {data.audioSrc && <Audio src={staticFile(data.audioSrc)} />}
      {data.shots.map((shot, i) => (
        <Sequence key={shot.id} from={slots[i].from} durationInFrames={slots[i].dur + (i < data.shots.length - 1 ? 7 : 0)} name={shot.id}>
          <ShotView data={data} shot={shot} duration={slots[i].dur} index={i} total={data.shots.length} startFrame={slots[i].from} totalFrames={totalFrames} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
