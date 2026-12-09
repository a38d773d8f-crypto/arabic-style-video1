import React, { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Sequence,
  cancelRender,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  episodeProps,
  EpisodeScene,
  HikayaEpisodeProps,
} from "./episodeProps";

const FONT_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800;900&family=Tajawal:wght@500;700;800&display=swap');
`;

/* ══════════════════════════════════════════════════════════════════
   نظام التنويع ومنع المشاهد الثابتة (Anti-Static Variation Engine)
   ──────────────────────────────────────────────────────────────────
   القاعدة: لا يوجد أي مشهد ثابت، وكل فيديو يحصل على خطة بصرية مختلفة.

   1) كل مشهد يُقسَّم تلقائياً إلى «لقطات» (shots) لا تزيد مدة اللقطة
      عن maxShotSeconds (الافتراضي 3 ثوانٍ). عند كل لقطة يتغير:
      الرسم، حركة الكاميرا، أسلوب دخول الرسم، موضع البطاقة وشكلها،
      واتجاه التعكيس، وأسلوب ظهور الكلمات.
   2) كل لقطة فيها حركة كاميرا إلزامية (تكبير/تصغير/انسحاب/دوران خفيف)
      + طبقة جزيئات وأشعة متحركة دائماً، فلا يوجد إطار «جامد».
   3) الخطة كلها تُولَّد من بذرة (seed) ثابتة داخل الفيديو الواحد
      (مهم لثبات الرندر بين الإطارات) ومختلفة من فيديو لآخر:
        - تلقائياً: البذرة تُشتق من نص الحلقة، فكل حلقة جديدة = خطة جديدة.
        - يدوياً: مرّر variationSeed جديداً مع كل رندر:
          npx remotion render HikayaEpisode out.mp4 \
            --props='{"variationSeed": 20261209}'
   ══════════════════════════════════════════════════════════════════ */

export type HikayaTemplateProps = HikayaEpisodeProps & {
  /** بذرة التنويع. غيّرها مع كل فيديو لتحصل على خطة مشاهد مختلفة. */
  variationSeed?: number | string;
  /** أقصى مدة للقطة واحدة بالثواني قبل فرض تغيير بصري (الافتراضي 3). */
  maxShotSeconds?: number;
};

type SceneExtras = {
  art?: string;
  /** اختياري: قائمة رسوم مسموحة لهذا المشهد لإبقاء التنويع متوافقاً مع القصة. */
  artPool?: string[];
};

type CameraMove = {
  name: string;
  zoom: [number, number];
  panX: [number, number];
  panY: [number, number];
  rotate: [number, number];
};

type EnterKind = "slideX" | "zoom" | "rise" | "tilt";
type WordAnim = "rise" | "pop" | "slide" | "drop";

interface ShotPlan {
  startFrame: number;
  endFrame: number;
  art: string;
  cam: CameraMove;
  enter: EnterKind;
  wordAnim: WordAnim;
  flip: boolean;
  illustrationOrder: number;
  radius: string;
}

const ALL_ARTS = [
  "cliff",
  "whale",
  "prayer",
  "dawn",
  "night",
  "desert",
  "cave",
  "sea",
  "ship",
  "fire",
  "well",
  "palm",
];

const THEME_POOLS: Record<string, string[]> = {
  hook99: ["cliff", "night", "desert", "cave", "well", "sea"],
  shock100: ["whale", "sea", "ship", "fire", "cave", "night"],
  path: ["prayer", "night", "desert", "palm", "dawn", "well"],
  mercy: ["dawn", "palm", "prayer", "night", "sea"],
};

const defaultArtForTheme = (theme: EpisodeScene["visualTheme"]) =>
  theme === "hook99"
    ? "cliff"
    : theme === "shock100"
    ? "whale"
    : theme === "path"
    ? "prayer"
    : "dawn";

// كل حركات الكاميرا فيها تغيّر حقيقي في الزوم أو الإزاحة (لا حركة صفرية)
const CAMERA_MOVES: CameraMove[] = [
  { name: "pushIn", zoom: [1.0, 1.1], panX: [0, 0], panY: [0, 0], rotate: [0, 0] },
  { name: "pullOut", zoom: [1.12, 1.0], panX: [0, 0], panY: [0, 0], rotate: [0, 0] },
  { name: "panLeft", zoom: [1.06, 1.09], panX: [46, -46], panY: [0, 0], rotate: [0, 0] },
  { name: "panRight", zoom: [1.06, 1.09], panX: [-46, 46], panY: [0, 0], rotate: [0, 0] },
  { name: "driftUp", zoom: [1.04, 1.1], panX: [0, 0], panY: [34, -34], rotate: [0, 0] },
  { name: "driftDown", zoom: [1.1, 1.04], panX: [0, 0], panY: [-34, 34], rotate: [0, 0] },
  { name: "diagIn", zoom: [1.0, 1.09], panX: [-26, 26], panY: [22, -22], rotate: [-0.6, 0.6] },
  { name: "spiral", zoom: [1.04, 1.12], panX: [0, 0], panY: [0, 0], rotate: [-1.4, 1.4] },
];

const ENTER_KINDS: EnterKind[] = ["slideX", "zoom", "rise", "tilt"];
const WORD_ANIMS: WordAnim[] = ["rise", "pop", "slide", "drop"];
const RADIUS_OPTIONS = [
  "36px",
  "200px 200px 36px 36px", // شكل محراب
  "180px",
  "36px 120px 36px 120px",
];

const hashString = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

// مولّد أرقام عشوائية حتمي: نفس البذرة = نفس النتيجة في كل إطار وكل عامل رندر
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const resolveSeed = (data: HikayaTemplateProps) => {
  const s = data.variationSeed;
  if (s !== undefined && s !== null && s !== "") {
    return typeof s === "number" ? s >>> 0 : hashString(String(s));
  }
  // بدون بذرة يدوية: نشتقها من محتوى الحلقة، فكل حلقة جديدة تحصل على خطة مختلفة
  return hashString(
    `${data.seriesTitle}|${data.scenes
      .map((sc) => `${sc.id}:${sc.narration || sc.headline}`)
      .join("|")}`
  );
};

const planEpisode = (
  scenes: EpisodeScene[],
  durations: number[],
  seed: number,
  fps: number,
  maxShotSec: number
): ShotPlan[][] => {
  const rnd = mulberry32(seed);
  const maxShotFrames = Math.max(30, Math.round(maxShotSec * fps));

  const pickFrom = <T,>(arr: T[], avoid: T[]): T => {
    const opts = arr.filter((a) => !avoid.includes(a));
    const src = opts.length ? opts : arr;
    return src[Math.floor(rnd() * src.length)];
  };

  let lastArt = "";
  let lastCam = "";
  let lastEnter: EnterKind | "" = "";
  let lastWord: WordAnim | "" = "";
  let lastOrder = 0;

  return scenes.map((scene, i) => {
    const extra = scene as EpisodeScene & SceneExtras;
    const total = Math.max(1, durations[i]);
    const count = Math.max(1, Math.ceil(total / maxShotFrames));
    const baseArt = extra.art || defaultArtForTheme(scene.visualTheme);
    const pool =
      extra.artPool && extra.artPool.length
        ? extra.artPool
        : THEME_POOLS[scene.visualTheme as string] || ALL_ARTS;

    const shots: ShotPlan[] = [];
    for (let k = 0; k < count; k++) {
      const startFrame = Math.round((total * k) / count);
      const endFrame = Math.round((total * (k + 1)) / count);

      // أول لقطة تحافظ على رسم المشهد الأصلي (وفاءً للقصة) ما لم يتكرر مع اللقطة السابقة
      let art = k === 0 ? baseArt : pickFrom(pool, [lastArt]);
      if (art === lastArt) art = pickFrom(pool, [lastArt]);

      const cam = pickFrom(
        CAMERA_MOVES.map((c) => c.name),
        [lastCam]
      );
      const enter = pickFrom(ENTER_KINDS, [lastEnter as EnterKind]);
      const wordAnim = pickFrom(WORD_ANIMS, [lastWord as WordAnim]);
      const illustrationOrder = rnd() < 0.34 ? 1 : -1;
      const flip = rnd() < 0.5;
      const radius = pickFrom(RADIUS_OPTIONS, []);

      shots.push({
        startFrame,
        endFrame,
        art,
        cam: CAMERA_MOVES.find((c) => c.name === cam) || CAMERA_MOVES[0],
        enter,
        wordAnim,
        flip,
        illustrationOrder:
          illustrationOrder === lastOrder && rnd() < 0.5
            ? -illustrationOrder
            : illustrationOrder,
        radius,
      });

      lastArt = art;
      lastCam = cam;
      lastEnter = enter;
      lastWord = wordAnim;
      lastOrder = shots[shots.length - 1].illustrationOrder;
    }
    return shots;
  });
};

// أمر الحماية: يوقف الرندر إذا وُجدت لقطة طويلة أو بلا حركة كاميرا
const enforceNoStaticScenes = (plan: ShotPlan[][], maxShotSec: number, fps: number) => {
  const maxFrames = Math.round(maxShotSec * fps) + 2;
  plan.forEach((shots, si) =>
    shots.forEach((s, k) => {
      const len = s.endFrame - s.startFrame;
      const travel =
        Math.abs(s.cam.zoom[1] - s.cam.zoom[0]) * 100 +
        Math.abs(s.cam.panX[1] - s.cam.panX[0]) / 10 +
        Math.abs(s.cam.panY[1] - s.cam.panY[0]) / 10 +
        Math.abs(s.cam.rotate[1] - s.cam.rotate[0]);
      if (len > maxFrames || travel < 3) {
        cancelRender(
          new Error(
            `مشهد ثابت مرفوض: المشهد ${si + 1} اللقطة ${k + 1} (طول=${len} إطار، حركة=${travel.toFixed(
              1
            )}). قلّل maxShotSeconds أو عدّل حركة الكاميرا.`
          )
        );
      }
    })
  );
};

const stripArabicDiacritics = (input: string) =>
  input.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");

interface CueTimingItem {
  index: number;
  startFrame: number;
  endFrame: number;
  durationInFrames: number;
}

interface SpeechTimingData {
  durationSec: number;
  fps: number;
  totalFrames: number;
  cuesTiming: CueTimingItem[];
}

// مسار موجة متكرر (دورته 200) يُزاح أفقياً لتبدو متحركة بسلاسة
const wavePath = (y: number, amp: number) => {
  let d = `M -400 ${y} Q -350 ${y - amp} -300 ${y}`;
  for (let x = -200; x <= 1000; x += 100) d += ` T ${x} ${y}`;
  return d;
};

const STAR_POINTS: Array<[number, number, number]> = [
  [90, 60, 2.2], [170, 120, 1.6], [250, 48, 2.4], [330, 100, 1.8],
  [430, 42, 2.2], [520, 112, 1.6], [690, 150, 2], [770, 72, 2.2],
  [130, 175, 1.4], [575, 62, 1.8], [40, 110, 1.6], [480, 160, 1.4],
];

/* ── طبقة محيطية متحركة دائماً (جزيئات + أشعة ضوء) ── */
const AmbientLayer: React.FC<{
  seed: number;
  frame: number;
  accent: string;
  dark: boolean;
}> = ({ seed, frame, accent, dark }) => {
  const { width, height } = useVideoConfig();

  const particles = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: 22 }, () => ({
      x: r() * width,
      y0: r() * height,
      speed: 0.6 + r() * 1.8,
      size: 3 + r() * 7,
      phase: r() * Math.PI * 2,
      sway: 10 + r() * 30,
    }));
  }, [seed, width, height]);

  const rayPhase = (seed % 628) / 100;
  const rayAngle = (base: number, k: number) =>
    base + Math.sin(frame * 0.012 + rayPhase + k) * 10;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 2, overflow: "hidden" }}>
      {[
        { left: "18%", base: 16, k: 0 },
        { left: "68%", base: -18, k: 2 },
      ].map((ray, i) => (
        <div
          key={`ray${i}`}
          style={{
            position: "absolute",
            top: "-12%",
            left: ray.left,
            width: 260,
            height: height * 1.6,
            transformOrigin: "top center",
            transform: `rotate(${rayAngle(ray.base, ray.k)}deg)`,
            background: `linear-gradient(180deg, ${accent}${dark ? "26" : "1c"} 0%, transparent 70%)`,
            opacity: 0.55 + 0.3 * Math.sin(frame * 0.03 + i),
          }}
        />
      ))}
      {particles.map((p, i) => {
        const y = (((p.y0 - frame * p.speed) % height) + height) % height;
        const x = p.x + Math.sin(frame * 0.03 + p.phase) * p.sway;
        return (
          <div
            key={`p${i}`}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: p.size,
              height: p.size,
              borderRadius: "50%",
              backgroundColor: accent,
              opacity: 0.2 + 0.45 * Math.abs(Math.sin(frame * 0.05 + p.phase)),
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const SceneRectangleIllustration: React.FC<{
  theme: EpisodeScene["visualTheme"];
  palette: HikayaEpisodeProps["palette"];
  isDark: boolean;
  progress: number;
  frame: number;
  sceneIndex: number;
  art?: string;
  badgeText?: string;
  radius?: string;
  flip?: boolean;
}> = ({
  theme,
  palette,
  isDark,
  progress,
  frame,
  sceneIndex,
  art,
  badgeText,
  radius = "36px",
  flip = false,
}) => {
  const drift = interpolate(progress, [0, 1], [-1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const floatY = Math.sin(frame * 0.08 + sceneIndex) * 8;
  const isMercy = theme === "mercy";

  const kind = art || defaultArtForTheme(theme);

  const starNodes = STAR_POINTS.map(([x, y, r], i) => (
    <circle
      key={`s${i}`}
      cx={x}
      cy={y}
      r={r}
      fill="#F6EFE4"
      fillOpacity={0.4 + 0.45 * Math.abs(Math.sin(frame * 0.07 + i * 1.7))}
    />
  ));

  const badgeLabel =
    badgeText ||
    (theme === "hook99"
      ? "لحظة ضيق"
      : theme === "shock100"
      ? "اشتداد الكرب"
      : theme === "path"
      ? "نداء الدعاء"
      : "نور الفرج");

  return (
    <div
      style={{
        position: "relative",
        width: 820,
        height: 360,
        borderRadius: radius,
        overflow: "hidden",
        border: `2px solid ${palette.accent}66`,
        background: isMercy
          ? "linear-gradient(180deg, #EBD3A2 0%, #D4A44C 55%, #9A6B1E 100%)"
          : theme === "shock100"
          ? "linear-gradient(180deg, #050912 0%, #0D1B2E 55%, #04070E 100%)"
          : theme === "path"
          ? "linear-gradient(180deg, #0A1322 0%, #162844 60%, #0B1424 100%)"
          : "linear-gradient(180deg, #0B1526 0%, #172B47 58%, #09111E 100%)",
        boxShadow: isDark
          ? "0 22px 54px rgba(0, 0, 0, 0.48)"
          : "0 18px 42px rgba(28, 21, 16, 0.16)",
      }}
    >
      <svg
        viewBox="0 0 820 360"
        width="820"
        height="360"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          // حركة بطيئة داخل البطاقة نفسها + تعكيس أفقي حسب اللقطة
          transform: `scale(${1 + progress * 0.07}) scaleX(${flip ? -1 : 1})`,
          transformOrigin: "center center",
        }}
      >
        <defs>
          <radialGradient id={`glow-${sceneIndex}`} cx="50%" cy="34%" r="55%">
            <stop
              offset="0%"
              stopColor={isMercy ? "#F7D37A" : "#E0A938"}
              stopOpacity={isMercy ? "0.65" : "0.35"}
            />
            <stop offset="100%" stopColor="#E0A938" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect
          x="0"
          y="0"
          width="820"
          height="360"
          fill={`url(#glow-${sceneIndex})`}
        />

        {kind === "cliff" && (
          <g transform={`translate(${drift * 18}, ${floatY * 0.5})`}>
            <path
              d="M 480 250 L 660 175 L 770 210 L 820 360 L 450 360 Z"
              fill="#1E2D46"
              stroke="#E0A938"
              strokeOpacity="0.35"
              strokeWidth="2"
            />
            <path
              d="M 60 190 Q 410 120 760 190"
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.45"
              strokeWidth="3"
              strokeDasharray="10 10"
            />
            <path
              d="M -40 245 Q 160 215 360 245 T 760 245 T 920 245 L 920 360 L -40 360 Z"
              fill="#091322"
              fillOpacity="0.82"
            />
          </g>
        )}

        {kind === "whale" && (
          <g transform={`translate(${drift * 22}, ${floatY * 0.6})`}>
            <ellipse
              cx="410"
              cy="195"
              rx="350"
              ry="135"
              fill="#050A14"
              stroke="#E0A938"
              strokeOpacity="0.22"
              strokeWidth="2"
            />
            <ellipse
              cx="410"
              cy="205"
              rx="250"
              ry="95"
              fill="#03070E"
              stroke="#E0A938"
              strokeOpacity="0.32"
              strokeWidth="2"
            />
            <path
              d="M 250 205 Q 370 145 505 185 L 575 155 L 555 205 L 575 255 L 505 225 Q 370 265 250 205 Z"
              fill="#132642"
              stroke="#E0A938"
              strokeOpacity="0.55"
              strokeWidth="2.5"
            />
            <circle cx="315" cy="198" r="5" fill="#E0A938" />
          </g>
        )}

        {kind === "prayer" && (
          <g transform={`translate(${drift * 16}, ${floatY * 0.5})`}>
            <circle
              cx="410"
              cy="185"
              r={55 + ((frame * 1.4) % 95)}
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.35"
              strokeWidth="2.5"
            />
            <circle
              cx="410"
              cy="185"
              r={25 + ((frame * 1.4) % 65)}
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.6"
              strokeWidth="2.5"
            />
            <circle
              cx="410"
              cy="185"
              r="24"
              fill="#E0A938"
              fillOpacity="0.9"
            />
          </g>
        )}

        {kind === "dawn" && (
          <g transform={`translate(${drift * 14}, ${floatY * 0.4})`}>
            <circle cx="410" cy="135" r="58" fill="#E9B84A" />
            <circle
              cx="410"
              cy="135"
              r={80 + Math.sin(frame * 0.1) * 6}
              fill="none"
              stroke="#F3CE76"
              strokeOpacity="0.45"
              strokeWidth="2.5"
            />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="410"
                y1="135"
                x2={410 + Math.cos((deg * Math.PI) / 180) * 140}
                y2={135 + Math.sin((deg * Math.PI) / 180) * 140}
                stroke="#F3CE76"
                strokeOpacity="0.28"
                strokeWidth="2.5"
              />
            ))}
            <path
              d="M -40 265 Q 180 235 410 265 T 880 265 L 880 360 L -40 360 Z"
              fill="#28466E"
              fillOpacity="0.28"
            />
          </g>
        )}

        {kind === "night" && (
          <g transform={`translate(${drift * 10}, ${floatY * 0.3})`}>
            {starNodes}
            <path
              d="M 618 56 A 54 54 0 1 0 652 154 A 43 43 0 1 1 618 56 Z"
              fill="#F3E3B3"
              fillOpacity="0.95"
            />
            <path
              d="M -40 300 Q 140 238 330 285 T 700 270 T 900 290 L 900 360 L -40 360 Z"
              fill="#0A1424"
            />
            <path
              d="M -40 332 Q 200 288 420 322 T 900 316 L 900 360 L -40 360 Z"
              fill="#050B16"
            />
          </g>
        )}

        {kind === "desert" && (
          <g transform={`translate(${drift * 10}, ${floatY * 0.3})`}>
            {starNodes}
            <circle cx="150" cy="86" r="30" fill="#F3E3B3" fillOpacity="0.9" />
            <path
              d="M -40 268 Q 160 192 360 250 T 760 236 T 900 262 L 900 360 L -40 360 Z"
              fill="#1B2A44"
            />
            <path
              d="M -40 268 Q 160 192 360 250 T 760 236 T 900 262"
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.5"
              strokeWidth="2.5"
            />
            <path
              d="M -40 322 Q 220 256 470 306 T 900 292 L 900 360 L -40 360 Z"
              fill="#101C32"
            />
            <path
              d="M -40 322 Q 220 256 470 306 T 900 292"
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.35"
              strokeWidth="2"
            />
          </g>
        )}

        {kind === "cave" && (
          <g transform={`translate(${drift * 8}, ${floatY * 0.3})`}>
            {starNodes}
            <path
              d="M -40 360 L 120 240 L 230 270 L 390 100 L 540 210 L 640 168 L 880 360 Z"
              fill="#14243D"
              stroke="#E0A938"
              strokeOpacity="0.3"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="M 336 360 L 336 302 Q 336 246 398 246 Q 460 246 460 302 L 460 360 Z"
              fill="#03060C"
            />
            <circle
              cx="398"
              cy="326"
              r={30 + Math.sin(frame * 0.12) * 4}
              fill="#E0A938"
              fillOpacity="0.2"
            />
            <circle cx="398" cy="332" r="13" fill="#F3CE76" fillOpacity="0.55" />
            <path
              d="M 60 352 Q 210 322 330 346"
              fill="none"
              stroke="#E0A938"
              strokeOpacity="0.45"
              strokeWidth="3"
              strokeDasharray="10 10"
            />
          </g>
        )}

        {kind === "sea" && (
          <g transform={`translate(${drift * 6}, ${floatY * 0.2})`}>
            {starNodes}
            <circle cx="410" cy="112" r="44" fill="#F3E3B3" fillOpacity="0.85" />
            <rect x="-40" y="196" width="900" height="170" fill="#0C1B33" />
            <path d="M 380 196 L 440 196 L 470 360 L 350 360 Z" fill="#F3E3B3" fillOpacity="0.07" />
            {[0, 1, 2].map((i) => (
              <g
                key={`w${i}`}
                transform={`translate(${(frame * (1.1 + i * 0.35) + i * 53) % 200}, 0)`}
              >
                <path
                  d={wavePath(222 + i * 42, 15 + i * 3)}
                  fill="none"
                  stroke="#E0A938"
                  strokeOpacity={0.22 + i * 0.1}
                  strokeWidth="2.5"
                />
              </g>
            ))}
          </g>
        )}

        {kind === "ship" && (
          <g transform={`translate(${drift * 6}, ${floatY * 0.2})`}>
            {starNodes}
            <circle cx="650" cy="88" r="34" fill="#F3E3B3" fillOpacity="0.9" />
            <rect x="-40" y="214" width="900" height="150" fill="#0C1B33" />
            <g
              transform={`translate(410, ${200 + Math.sin(frame * 0.09) * 6}) rotate(${
                Math.sin(frame * 0.06) * 2.5
              })`}
            >
              <path
                d="M -100 0 L 100 0 L 70 38 L -70 38 Z"
                fill="#1E2D46"
                stroke="#E0A938"
                strokeOpacity="0.6"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <line x1="0" y1="0" x2="0" y2="-122" stroke="#E0A938" strokeOpacity="0.7" strokeWidth="4" />
              <path d="M 6 -118 L 78 -22 L 6 -22 Z" fill="#E9D9B0" fillOpacity="0.88" />
              <path d="M -6 -92 L -56 -26 L -6 -26 Z" fill="#E9D9B0" fillOpacity="0.7" />
            </g>
            {[0, 1].map((i) => (
              <g
                key={`sw${i}`}
                transform={`translate(${(frame * (1.2 + i * 0.4) + i * 71) % 200}, 0)`}
              >
                <path
                  d={`${wavePath(236 + i * 40, 14)} L 1000 400 L -400 400 Z`}
                  fill="#0C1B33"
                  fillOpacity="0.92"
                  stroke="#E0A938"
                  strokeOpacity={0.3 + i * 0.1}
                  strokeWidth="2.5"
                />
              </g>
            ))}
          </g>
        )}

        {kind === "fire" && (
          <g transform={`translate(${drift * 6}, ${floatY * 0.2})`}>
            {starNodes}
            <circle
              cx="410"
              cy="215"
              r={150 + Math.sin(frame * 0.1) * 5}
              fill="#8FB8E8"
              fillOpacity="0.1"
            />
            <circle
              cx="410"
              cy="215"
              r="150"
              fill="none"
              stroke="#BFD8F5"
              strokeOpacity="0.28"
              strokeWidth="2.5"
            />
            {[
              [-130, 0.66, 0],
              [130, 0.66, 1.3],
              [0, 1, 2.1],
            ].map(([dx, sc, ph], i) => (
              <g
                key={`f${i}`}
                transform={`translate(${410 + dx}, 320) scale(${sc}, ${
                  sc * (1 + Math.sin(frame * 0.22 + ph) * 0.06)
                }) translate(-410, -320)`}
              >
                <path
                  d="M 410 320 C 336 308 330 232 378 190 C 384 226 404 232 410 202 C 412 160 442 140 430 96 C 484 150 492 236 470 276 C 455 306 435 320 410 320 Z"
                  fill="#E9A23B"
                />
                <path
                  d="M 410 320 C 372 312 368 264 396 236 C 402 258 416 258 420 238 C 440 262 446 300 410 320 Z"
                  fill="#F7D37A"
                />
              </g>
            ))}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <circle
                key={`e${i}`}
                cx={340 + ((i * 37) % 140) + Math.sin(frame * 0.1 + i) * 8}
                cy={312 - ((frame * 1.6 + i * 37) % 230)}
                r="2.6"
                fill="#F7D37A"
                fillOpacity="0.75"
              />
            ))}
            <rect x="-40" y="318" width="900" height="60" fill="#08101D" />
          </g>
        )}

        {kind === "well" && (
          <g transform={`translate(${drift * 6}, ${floatY * 0.2})`}>
            {starNodes}
            <circle cx="650" cy="86" r="32" fill="#F3E3B3" fillOpacity="0.9" />
            <path
              d="M -40 292 Q 200 246 410 280 T 900 270 L 900 360 L -40 360 Z"
              fill="#101C32"
            />
            <ellipse
              cx="410"
              cy="238"
              rx="176"
              ry="54"
              fill="#142540"
              stroke="#E0A938"
              strokeOpacity="0.55"
              strokeWidth="3"
            />
            <ellipse cx="410" cy="246" rx="144" ry="40" fill="#02050B" />
            {Array.from({ length: 14 }, (_, i) => {
              const a = (i / 14) * Math.PI * 2;
              return (
                <ellipse
                  key={`st${i}`}
                  cx={410 + Math.cos(a) * 176}
                  cy={238 + Math.sin(a) * 54}
                  rx="12"
                  ry="8"
                  fill="#22375A"
                  stroke="#E0A938"
                  strokeOpacity="0.3"
                />
              );
            })}
            <circle
              cx="410"
              cy="258"
              r={10 + Math.sin(frame * 0.1) * 2}
              fill="#E0A938"
              fillOpacity="0.35"
            />
          </g>
        )}

        {kind === "palm" && (
          <g transform={`translate(${drift * 8}, ${floatY * 0.3})`}>
            {starNodes}
            <circle cx="150" cy="86" r="30" fill="#F3E3B3" fillOpacity="0.9" />
            <path
              d="M -40 300 Q 200 250 420 292 T 900 280 L 900 360 L -40 360 Z"
              fill="#101C32"
            />
            <path
              d="M 392 330 C 402 268 410 214 440 148"
              fill="none"
              stroke="#2B3F5E"
              strokeWidth="20"
              strokeLinecap="round"
            />
            {[
              [-150, 10],
              [-110, -40],
              [-40, -70],
              [40, -70],
              [110, -40],
              [150, 10],
            ].map(([dx, dy], i) => (
              <path
                key={`fr${i}`}
                d={`M 440 148 Q ${440 + dx * 0.5} ${148 + dy - 30 + Math.sin(frame * 0.05) * 3} ${
                  440 + dx + Math.sin(frame * 0.05 + i) * 5
                } ${148 + dy + 50}`}
                fill="none"
                stroke="#1F5560"
                strokeWidth="11"
                strokeLinecap="round"
              />
            ))}
            {[
              [428, 170],
              [444, 176],
              [458, 168],
              [436, 186],
              [452, 192],
            ].map(([cx, cy], i) => (
              <circle key={`d${i}`} cx={cx} cy={cy} r="7" fill="#E0A938" />
            ))}
          </g>
        )}
      </svg>

      <div
        style={{
          position: "absolute",
          top: 22,
          right: 22,
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 18px",
          borderRadius: 999,
          backgroundColor: "rgba(15, 20, 30, 0.75)",
          border: `1px solid ${palette.accent}66`,
        }}
      >
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            backgroundColor: palette.accent,
          }}
        />
        <span
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: palette.accent,
          }}
        >
          {badgeLabel}
        </span>
      </div>
    </div>
  );
};

const SceneView: React.FC<{
  scene: EpisodeScene;
  palette: HikayaEpisodeProps["palette"];
  seriesTitle: string;
  channelHandle: string;
  ctaText: string;
  sourceLabel: string;
  sceneIndex: number;
  totalScenes: number;
  actualDurationSec?: number;
  shots: ShotPlan[];
  seed: number;
}> = ({
  scene,
  palette,
  seriesTitle,
  channelHandle,
  ctaText,
  sourceLabel,
  sceneIndex,
  totalScenes,
  actualDurationSec,
  shots,
  seed,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // تقدّم المشهد كله (لشريط التقدم)
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // ── اللقطة الحالية داخل المشهد ──
  let shotIndex = 0;
  for (let i = 0; i < shots.length; i++) {
    if (frame >= shots[i].startFrame) shotIndex = i;
  }
  const shot = shots[shotIndex] || shots[0];
  const shotLen = Math.max(1, shot.endFrame - shot.startFrame);
  const shotFrame = Math.max(0, frame - shot.startFrame);
  const shotProgress = interpolate(shotFrame, [0, shotLen], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.quad),
  });

  const fadeIn = interpolate(frame, [0, 6], [0.78, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // ── كاميرا متحركة دائماً في كل لقطة ──
  const camZoom = interpolate(shotProgress, [0, 1], shot.cam.zoom);
  const camPanX = interpolate(shotProgress, [0, 1], shot.cam.panX);
  const camPanY = interpolate(shotProgress, [0, 1], shot.cam.panY);
  const camRotate = interpolate(shotProgress, [0, 1], shot.cam.rotate);

  // ── دخول بطاقة الرسم عند بداية كل لقطة ──
  const enterT = interpolate(shotFrame, [0, 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const illustrationEnter: React.CSSProperties = (() => {
    switch (shot.enter) {
      case "slideX":
        return {
          opacity: enterT,
          transform: `translateX(${(1 - enterT) * (shot.flip ? -150 : 150)}px)`,
        };
      case "zoom":
        return {
          opacity: enterT,
          transform: `scale(${1.3 - 0.3 * enterT})`,
        };
      case "rise":
        return {
          opacity: enterT,
          transform: `translateY(${(1 - enterT) * 90}px)`,
        };
      default:
        return {
          opacity: enterT,
          transform: `rotate(${(1 - enterT) * (shot.flip ? -6 : 6)}deg) scale(${
            0.85 + 0.15 * enterT
          })`,
        };
    }
  })();

  // وميض ذهبي سريع عند كل قطع بين لقطتين (إشارة بصرية واضحة للتغيير)
  const isCut = shotIndex > 0 || sceneIndex > 0;
  const cutFlash = isCut
    ? interpolate(shotFrame, [0, 8], [0.34, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  const cleanNarration = useMemo(
    () => stripArabicDiacritics(scene.narration || scene.headline),
    [scene.narration, scene.headline]
  );

  const cleanSupporting = useMemo(
    () =>
      scene.supportingText ? stripArabicDiacritics(scene.supportingText) : "",
    [scene.supportingText]
  );

  const cleanCta = useMemo(() => stripArabicDiacritics(ctaText), [ctaText]);
  const cleanSource = useMemo(
    () => stripArabicDiacritics(sourceLabel),
    [sourceLabel]
  );

  const words = useMemo(
    () => cleanNarration.split(/\s+/).filter(Boolean),
    [cleanNarration]
  );

  // ربط توقيت الكلمات بمدة الصوت الفعلية للمشهد إن توفرت من speech-timing.json
  const wordTimings = useMemo(() => {
    const spokenFramesFromAudio =
      typeof actualDurationSec === "number" && actualDurationSec > 0
        ? Math.round(actualDurationSec * fps)
        : Math.round((words.length / 2.85) * fps);

    const targetSpan = Math.max(
      24,
      Math.min(durationInFrames - 6, spokenFramesFromAudio)
    );

    const weights = words.map((w) => {
      const hasPause = /[.؟!،؛:]/.test(w);
      return Math.max(2, w.length) + (hasPause ? 4.5 : 0);
    });
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

    let cursor = 0;
    return words.map((word, idx) => {
      const startFrame = Math.round((cursor / totalWeight) * targetSpan);
      const spanFrames = Math.max(
        5,
        Math.round((weights[idx] / totalWeight) * targetSpan)
      );
      cursor += weights[idx];
      return {
        word,
        startFrame,
        endFrame: Math.min(durationInFrames, startFrame + spanFrames),
      };
    });
  }, [words, durationInFrames, fps, actualDurationSec]);

  const activeIndex = useMemo(() => {
    for (let i = wordTimings.length - 1; i >= 0; i--) {
      if (frame >= wordTimings[i].startFrame) {
        return i;
      }
    }
    return 0;
  }, [frame, wordTimings]);

  const activeItem = wordTimings[activeIndex] || wordTimings[0];
  const prevItem = activeIndex > 0 ? wordTimings[activeIndex - 1] : null;

  const localFrame = activeItem ? Math.max(0, frame - activeItem.startFrame) : 0;
  const activeSpan = activeItem
    ? Math.max(4, activeItem.endFrame - activeItem.startFrame)
    : 10;

  const enterSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 210, mass: 0.65 },
  });

  // أسلوب ظهور الكلمة يتغير من لقطة لأخرى
  const wk = shot.wordAnim;
  const inTranslateY =
    wk === "rise"
      ? interpolate(enterSpring, [0, 1], [40, 0])
      : wk === "drop"
      ? interpolate(enterSpring, [0, 1], [-50, 0])
      : 0;
  const inTranslateX =
    wk === "slide"
      ? interpolate(enterSpring, [0, 1], [shot.flip ? -80 : 80, 0])
      : 0;
  const inScale =
    wk === "pop"
      ? interpolate(enterSpring, [0, 1], [0.4, 1.05])
      : wk === "drop"
      ? interpolate(enterSpring, [0, 1], [1.15, 1.03])
      : wk === "slide"
      ? interpolate(enterSpring, [0, 1], [0.9, 1.02])
      : interpolate(enterSpring, [0, 1], [0.76, 1.03]);
  const settleScale = interpolate(localFrame, [0, activeSpan], [1.03, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const prevAge = prevItem ? frame - prevItem.startFrame : 999;
  const prevFade = interpolate(prevAge, [0, 6], [0.4, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const prevShiftY = interpolate(prevAge, [0, 6], [0, -30], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cleanActiveWord = activeItem
    ? activeItem.word.replace(/[…،.؟!:«»"()]/g, "")
    : "";

  const isHighlighted =
    activeItem &&
    scene.highlightWords.some((rawHw) => {
      const hw = stripArabicDiacritics(rawHw);
      return (
        cleanActiveWord.includes(hw) ||
        hw.includes(cleanActiveWord) ||
        activeItem.word.includes(hw)
      );
    });

  const isDarkEmphasis =
    scene.visualTheme === "hook99" ||
    scene.visualTheme === "shock100" ||
    scene.visualTheme === "path";

  const surfaceBg = isDarkEmphasis ? "#0B111C" : "#E8DEC8";
  const primaryTextColor = isDarkEmphasis ? "#F6EFE4" : "#151922";
  const secondaryTextColor = isDarkEmphasis ? "#E5D8C5" : palette.primary;
  const isLastScene = sceneIndex === totalScenes - 1;

  // تنفّس خفيف للنصوص الثانوية حتى لا يبقى أي عنصر جامد
  const breathe = Math.sin(frame * 0.06) * 4;

  return (
    <AbsoluteFill
      dir="rtl"
      style={{
        backgroundColor: surfaceBg,
        fontFamily: "'Cairo', 'Tajawal', sans-serif",
        overflow: "hidden",
        opacity: fadeIn,
      }}
    >
      <style>{FONT_CSS}</style>

      <AbsoluteFill
        style={{
          transform: `translate3d(${camPanX}px, ${camPanY}px, 0) scale(${camZoom}) rotate(${camRotate}deg)`,
          transformOrigin: "center center",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 820,
            height: 820,
            borderRadius: "50%",
            top: "12%",
            right: "-18%",
            background: isDarkEmphasis
              ? `radial-gradient(circle, ${palette.accent}35 0%, transparent 72%)`
              : `radial-gradient(circle, ${palette.accent}24 0%, transparent 72%)`,
            filter: "blur(20px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 720,
            height: 720,
            borderRadius: "50%",
            bottom: "10%",
            left: "-20%",
            background: isDarkEmphasis
              ? `radial-gradient(circle, ${palette.primary}66 0%, transparent 72%)`
              : `radial-gradient(circle, ${palette.primary}1c 0%, transparent 72%)`,
            filter: "blur(24px)",
          }}
        />
      </AbsoluteFill>

      {/* طبقة حركة محيطية دائمة */}
      <AmbientLayer
        seed={seed ^ Math.imul(sceneIndex + 1, 7919)}
        frame={frame}
        accent={palette.accent}
        dark={isDarkEmphasis}
      />

      <div
        style={{
          position: "relative",
          zIndex: 4,
          padding: "76px 56px 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: isDarkEmphasis
              ? "rgba(246, 239, 228, 0.10)"
              : "rgba(74, 46, 27, 0.08)",
            border: `1.5px solid ${palette.accent}66`,
          }}
        >
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: "50%",
              backgroundColor: palette.accent,
              transform: `scale(${1 + Math.sin(frame * 0.12) * 0.25})`,
            }}
          />
          <span
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: isDarkEmphasis ? palette.background : palette.primary,
            }}
          >
            {stripArabicDiacritics(seriesTitle)}
          </span>
        </div>

        <span
          dir="ltr"
          style={{
            direction: "ltr",
            unicodeBidi: "isolate",
            fontFamily: "'Tajawal', sans-serif",
            fontSize: 26,
            fontWeight: 700,
            color: palette.accent,
            padding: "8px 18px",
            borderRadius: 999,
            backgroundColor: isDarkEmphasis
              ? "rgba(184, 115, 51, 0.16)"
              : "rgba(184, 115, 51, 0.12)",
          }}
        >
          {channelHandle}
        </span>
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 3,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "36px 56px 80px",
          gap: 40,
          transform: `translate3d(${camPanX * 0.35}px, ${camPanY * 0.35}px, 0) scale(${
            1 + (camZoom - 1) * 0.45
          })`,
        }}
      >
        <div
          style={{
            order: shot.illustrationOrder,
            ...illustrationEnter,
          }}
        >
          <SceneRectangleIllustration
            theme={scene.visualTheme}
            palette={palette}
            isDark={isDarkEmphasis}
            progress={shotProgress}
            frame={frame}
            sceneIndex={sceneIndex}
            art={shot.art}
            badgeText={scene.badgeText}
            radius={shot.radius}
            flip={shot.flip}
          />
        </div>

        <div
          style={{
            order: 0,
            position: "relative",
            minHeight: 185,
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
          }}
        >
          {prevItem && prevFade > 0.02 && (
            <div
              style={{
                position: "absolute",
                opacity: prevFade,
                transform: `translate3d(0, ${prevShiftY}px, 0) scale(0.88)`,
                pointerEvents: "none",
              }}
            >
              <span
                style={{
                  fontSize: 76,
                  fontWeight: 800,
                  color: primaryTextColor,
                }}
              >
                {prevItem.word}
              </span>
            </div>
          )}

          {activeItem && (
            <div
              key={`${scene.id}-word-${activeIndex}`}
              style={{
                padding: "16px 38px",
                borderRadius: 30,
                backgroundColor: isHighlighted
                  ? `${palette.accent}24`
                  : "transparent",
                border: isHighlighted
                  ? `1.5px solid ${palette.accent}66`
                  : "1.5px solid transparent",
                transform: `translate3d(${inTranslateX}px, ${inTranslateY}px, 0) scale(${
                  inScale * settleScale
                })`,
              }}
            >
              <span
                style={{
                  fontSize: isHighlighted ? 104 : 92,
                  lineHeight: 1.25,
                  fontWeight: isHighlighted ? 900 : 800,
                  color: isHighlighted ? palette.accent : primaryTextColor,
                  textShadow: isHighlighted
                    ? `0 10px 30px ${palette.accent}55`
                    : `0 6px 20px rgba(0, 0, 0, ${isDarkEmphasis ? 0.5 : 0.08})`,
                }}
              >
                {activeItem.word}
              </span>
            </div>
          )}
        </div>

        {cleanSupporting && (
          <p
            style={{
              order: 0,
              margin: 0,
              fontSize: 34,
              lineHeight: 1.5,
              fontWeight: 700,
              color: secondaryTextColor,
              textAlign: "center",
              maxWidth: 880,
              transform: `translateY(${breathe}px)`,
            }}
          >
            {cleanSupporting}
          </p>
        )}

        {isLastScene && (
          <div
            style={{
              order: 2,
              padding: "18px 34px",
              borderRadius: 24,
              backgroundColor: palette.primary,
              border: `2px solid ${palette.accent}`,
              color: palette.background,
              fontSize: 36,
              fontWeight: 800,
              textAlign: "center",
              transform: `scale(${1 + Math.sin(frame * 0.1) * 0.025})`,
            }}
          >
            {cleanCta}
          </div>
        )}
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 4,
          padding: "0 56px 76px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {scene.showSourceNote && (
          <div
            style={{
              textAlign: "center",
              fontSize: 28,
              fontWeight: 700,
              color: palette.accent,
            }}
          >
            {cleanSource}
          </div>
        )}

        <div
          style={{
            width: "100%",
            height: 8,
            borderRadius: 999,
            backgroundColor: isDarkEmphasis
              ? "rgba(246, 239, 228, 0.16)"
              : "rgba(74, 46, 27, 0.14)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${Math.min(100, Math.round(progress * 100))}%`,
              height: "100%",
              backgroundColor: palette.accent,
            }}
          />
        </div>
      </div>

      {/* وميض القطع بين اللقطات */}
      {cutFlash > 0.005 && (
        <AbsoluteFill
          style={{
            zIndex: 9,
            pointerEvents: "none",
            backgroundColor: palette.accent,
            opacity: cutFlash,
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const HikayaTemplate: React.FC<HikayaTemplateProps> = (props) => {
  const data: HikayaTemplateProps = props?.scenes?.length
    ? props
    : (episodeProps as HikayaTemplateProps);
  const [timing, setTiming] = useState<SpeechTimingData | null>(null);
  const [handle] = useState(() => delayRender("Load speech timing JSON"));

  useEffect(() => {
    let active = true;
    fetch(staticFile("speech-timing.json"))
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json && typeof json.durationSec === "number") {
          setTiming(json);
        }
        continueRender(handle);
      })
      .catch(() => {
        continueRender(handle);
      });

    return () => {
      active = false;
    };
  }, [handle]);

  const sceneDurations = useMemo(() => {
    const baseSum =
      data.scenes.reduce((acc, s) => acc + s.durationInFrames, 0) || 1050;
    if (!timing || !timing.durationSec || timing.durationSec <= 0) {
      return data.scenes.map((s) => ({
        durationInFrames: s.durationInFrames,
        actualSec: s.durationInFrames / (data.fps || 30),
      }));
    }

    const totalAudioFrames = Math.ceil(timing.durationSec * (data.fps || 30)) + 15;
    const scale = totalAudioFrames / baseSum;

    return data.scenes.map((s) => {
      const scaledFrames = Math.max(30, Math.round(s.durationInFrames * scale));
      return {
        durationInFrames: scaledFrames,
        actualSec: scaledFrames / (data.fps || 30),
      };
    });
  }, [data.scenes, data.fps, timing]);

  // ── خطة التنويع: تتغير مع كل فيديو، وثابتة داخل الفيديو الواحد ──
  const seed = useMemo(() => resolveSeed(data), [data]);
  const maxShotSec = data.maxShotSeconds && data.maxShotSeconds > 0 ? data.maxShotSeconds : 3;

  const shotPlan = useMemo(() => {
    const plan = planEpisode(
      data.scenes,
      sceneDurations.map((d) => d.durationInFrames),
      seed,
      data.fps || 30,
      maxShotSec
    );
    enforceNoStaticScenes(plan, maxShotSec, data.fps || 30);
    return plan;
  }, [data.scenes, data.fps, sceneDurations, seed, maxShotSec]);

  let runningFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B111C" }}>
      {data.audioSrc && <Audio src={staticFile(data.audioSrc)} />}

      {data.scenes.map((scene, index) => {
        const fromFrame = runningFrame;
        const itemTiming = sceneDurations[index] || {
          durationInFrames: scene.durationInFrames,
          actualSec: scene.durationInFrames / (data.fps || 30),
        };
        runningFrame += itemTiming.durationInFrames;

        return (
          <Sequence
            key={scene.id}
            from={fromFrame}
            durationInFrames={itemTiming.durationInFrames}
            name={scene.id}
          >
            <SceneView
              scene={scene}
              palette={data.palette}
              seriesTitle={data.seriesTitle}
              channelHandle={data.channelHandle}
              ctaText={data.ctaText}
              sourceLabel={data.sourceLabel}
              sceneIndex={index}
              totalScenes={data.scenes.length}
              actualDurationSec={itemTiming.actualSec}
              shots={shotPlan[index]}
              seed={seed}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export default HikayaTemplate;
