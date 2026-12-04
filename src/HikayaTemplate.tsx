import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  Cue,
  FPS,
  HikayaProps,
  Mood,
  TOTAL_FRAMES,
  VisualKind,
} from "./episodeProps";

const PALETTE: Record<Mood, { bg: string; fg: string; hi: string }> = {
  calm: { bg: "#F4EFE2", fg: "#141414", hi: "#F04E18" },
  dark: { bg: "#141414", fg: "#F4EFE2", hi: "#F04E18" },
  fire: { bg: "#F04E18", fg: "#141414", hi: "#FFFFFF" },
};

const ARABIC_FONT =
  '"Cairo", "Noto Sans Arabic", "Tajawal", "Droid Arabic Kufi", sans-serif';

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

// تحميل خط Cairo بجميع أوزانه وانتظار جاهزيته لمنع تكسّر الحروف العربية
const FontGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender("Loading Arabic Cairo font"));

  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      continueRender(handle);
    };

    const style = document.createElement("style");
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800;900&display=swap');
      * {
        font-feature-settings: "liga" 1, "calt" 1;
        text-rendering: optimizeLegibility;
      }
    `;
    document.head.appendChild(style);

    Promise.all([
      document.fonts.load("600 40px Cairo"),
      document.fonts.load("800 60px Cairo"),
      document.fonts.load("900 100px Cairo"),
      document.fonts.ready,
    ])
      .catch(() => undefined)
      .finally(() => {
        setTimeout(finish, 300);
      });

    const timeout = setTimeout(finish, 12000);
    return () => clearTimeout(timeout);
  }, [handle]);

  return <>{children}</>;
};

const Visual: React.FC<{
  kind: VisualKind;
  t: number;
  s: number;
  f: number;
  fps: number;
  p: { bg: string; fg: string; hi: string };
}> = ({ kind, t, s, f, fps, p }) => {
  const enter = Math.min(
    1,
    spring({ frame: f, fps, config: { damping: 14, stiffness: 200 } })
  );
  const box = {
    position: "absolute" as const,
    left: 0,
    top: 0,
    width: 1080,
    height: 1920,
  };

  switch (kind) {
    case "timer": {
      const C = 2 * Math.PI * 260;
      const sec = Math.max(0, Math.round(180 * (1 - t)));
      const mm = String(Math.floor(sec / 60)).padStart(2, "0");
      const ss = String(sec % 60).padStart(2, "0");
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <circle
            cx={540}
            cy={640}
            r={260}
            fill="none"
            stroke={p.fg}
            strokeOpacity={0.15}
            strokeWidth={24}
          />
          <circle
            cx={540}
            cy={640}
            r={260}
            fill="none"
            stroke={p.hi}
            strokeWidth={24}
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * t}
            transform="rotate(-90 540 640)"
          />
          <text
            x={540}
            y={690}
            textAnchor="middle"
            fontFamily={ARABIC_FONT}
            fontWeight={900}
            fontSize={150}
            fill={p.fg}
          >
            {mm}:{ss}
          </text>
        </svg>
      );
    }
    case "message": {
      const y = interpolate(enter, [0, 1], [-420, 0], clamp);
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <g transform={`translate(0 ${y})`}>
            <rect x={140} y={500} width={800} height={260} rx={60} fill={p.fg} />
            <text
              x={880}
              y={610}
              textAnchor="end"
              direction="rtl"
              unicodeBidi="plaintext"
              fontFamily={ARABIC_FONT}
              fontWeight={900}
              fontSize={64}
              fill={p.bg}
            >
              رسالة جديدة
            </text>
            <text
              x={880}
              y={710}
              textAnchor="end"
              fontFamily={ARABIC_FONT}
              fontWeight={900}
              fontSize={80}
              fill={p.hi}
            >
              00:00
            </text>
          </g>
        </svg>
      );
    }
    case "pause": {
      const br = Math.sin((s * Math.PI) / 2);
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              cx={540}
              cy={640}
              r={140 + i * 90 + br * 50}
              fill="none"
              stroke={i === 0 ? p.hi : p.fg}
              strokeOpacity={1 - i * 0.25}
              strokeWidth={16}
            />
          ))}
        </svg>
      );
    }
    case "anger": {
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          {[0, 1, 2, 3].map((i) => {
            const ph = (s * 1.2 + i / 4) % 1;
            return (
              <circle
                key={i}
                cx={540}
                cy={640}
                r={80 + ph * 420}
                fill="none"
                stroke={p.hi}
                strokeWidth={18}
                opacity={1 - ph}
              />
            );
          })}
          <circle cx={540} cy={640} r={70} fill={p.hi} />
        </svg>
      );
    }
    case "phone": {
      const k = interpolate(t, [0.55, 0.85], [1, 0.02], clamp);
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <g transform={`translate(540 640) scale(1 ${k}) translate(-540 -640)`}>
            <rect
              x={390}
              y={340}
              width={300}
              height={600}
              rx={50}
              fill="none"
              stroke={p.fg}
              strokeWidth={18}
            />
            <circle cx={540} cy={860} r={14} fill={p.hi} />
          </g>
        </svg>
      );
    }
    case "morning": {
      const sunY = interpolate(t, [0, 1], [1120, 560], clamp);
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <circle cx={540} cy={sunY} r={150} fill={p.hi} />
          <rect x={0} y={1120} width={1080} height={10} fill={p.fg} />
        </svg>
      );
    }
    case "fight": {
      const shake = t < 0.6 ? Math.sin(s * 40) * 8 : 0;
      const btn = interpolate(t, [0.6, 0.85], [1, 0], clamp);
      const erase = interpolate(t, [0.6, 0.9], [0, 1], clamp);
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <g opacity={btn} transform={`translate(${shake} 0)`}>
            <rect x={340} y={600} width={400} height={130} rx={65} fill={p.hi} />
            <text
              x={540}
              y={690}
              textAnchor="middle"
              direction="rtl"
              unicodeBidi="plaintext"
              fontFamily={ARABIC_FONT}
              fontWeight={900}
              fontSize={70}
              fill={p.fg}
            >
              إرسال
            </text>
          </g>
          <text
            x={540}
            y={690}
            textAnchor="middle"
            direction="rtl"
            unicodeBidi="plaintext"
            fontFamily={ARABIC_FONT}
            fontWeight={900}
            fontSize={70}
            fill={p.fg}
            opacity={erase}
          >
            مُسح
          </text>
        </svg>
      );
    }
    case "shield": {
      return (
        <svg style={box} viewBox="0 0 1080 1920">
          <path
            d="M540 380 L720 450 L720 620 C720 800 600 900 540 940 C480 900 360 800 360 620 L360 450 Z"
            pathLength={1}
            fill="none"
            stroke={p.hi}
            strokeWidth={22}
            strokeDasharray={1}
            strokeDashoffset={1 - enter}
          />
        </svg>
      );
    }
  }
};

const CueScene: React.FC<{ cue: Cue }> = ({ cue }) => {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const p = PALETTE[cue.mood];

  const t = f / durationInFrames;
  const s = f / fps;
  const scale = 1 + t * 0.05;
  const shake = cue.mood === "fire" ? Math.sin(s * 28) * 4 : 0;

  const words = cue.text.split(" ");
  const groups: string[] = [];
  for (let i = 0; i < words.length; i += 3) {
    groups.push(words.slice(i, i + 3).join(" "));
  }

  const per = durationInFrames / groups.length;
  const gi = Math.min(groups.length - 1, Math.floor(f / per));
  const lf = f - gi * per;
  const enter = spring({
    frame: lf,
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.6 },
  });

  return (
    <AbsoluteFill style={{ background: p.bg, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${scale}) translateX(${shake}px)` }}>
        <Visual kind={cue.visual} t={t} s={s} f={f} fps={fps} p={p} />
        <div
          dir="rtl"
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 1210,
            direction: "rtl",
            unicodeBidi: "plaintext",
            textAlign: "center",
            fontFamily: ARABIC_FONT,
            fontWeight: 900,
            letterSpacing: 0,
            wordSpacing: "normal",
            color: p.fg,
            lineHeight: 1.35,
            transform: `scale(${0.75 + 0.25 * enter})`,
            opacity: Math.min(1, enter),
          }}
        >
          {groups[gi].split(" ").map((w, i) => {
            const cleanWord = w.replace(/[،.:؛؟!]/g, "");
            const hot =
              cue.highlight.includes(w) || cue.highlight.includes(cleanWord);
            return (
              <span
                key={`${gi}-${i}`}
                style={{
                  display: "inline-block",
                  fontSize: hot ? 132 : 92,
                  color: hot ? p.hi : p.fg,
                  marginInline: 10,
                  letterSpacing: 0,
                }}
              >
                {w}
              </span>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Brand: React.FC<{ channel: string }> = ({ channel }) => (
  <div
    style={{
      position: "absolute",
      top: 90,
      left: 0,
      right: 0,
      display: "flex",
      justifyContent: "center",
    }}
  >
    <div
      dir="ltr"
      style={{
        background: "rgba(20,20,20,0.85)",
        color: "#F4EFE2",
        padding: "18px 40px",
        borderRadius: 60,
        fontFamily: ARABIC_FONT,
        fontWeight: 800,
        fontSize: 40,
        direction: "ltr",
      }}
    >
      {channel}
    </div>
  </div>
);

const EndCta: React.FC<{ channel: string }> = ({ channel }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = Math.min(
    1,
    spring({ frame: f, fps, config: { damping: 12, stiffness: 180 } })
  );
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 1450,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          transform: `scale(${e})`,
        }}
      >
        <div
          dir="rtl"
          style={{
            background: "#F04E18",
            color: "#141414",
            padding: "46px 64px",
            borderRadius: 48,
            textAlign: "center",
            fontFamily: ARABIC_FONT,
            fontWeight: 900,
            direction: "rtl",
            letterSpacing: 0,
          }}
        >
          <div style={{ fontSize: 92 }}>احفظ المقطع</div>
          <div style={{ fontSize: 54, marginTop: 14 }}>
            وتابع <span dir="ltr">{channel}</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const HikayaTemplate: React.FC<HikayaProps> = ({
  cues,
  channel,
  audioFile,
}) => (
  <FontGate>
    <AbsoluteFill style={{ background: "#141414" }}>
      <Audio src={staticFile(audioFile)} />
      {cues.map((c, i) => {
        const from = Math.round(c.start * FPS);
        const to = Math.round(c.end * FPS);
        return (
          <Sequence
            key={i}
            from={from}
            durationInFrames={Math.max(1, to - from)}
          >
            <CueScene cue={c} />
          </Sequence>
        );
      })}
      <Sequence from={TOTAL_FRAMES - 3 * FPS} durationInFrames={3 * FPS}>
        <EndCta channel={channel} />
      </Sequence>
      <Brand channel={channel} />
    </AbsoluteFill>
  </FontGate>
);
