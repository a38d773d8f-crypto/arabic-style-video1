import React, { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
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

const stripArabicDiacritics = (input: string) =>
  input.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");

const SceneRectangleIllustration: React.FC<{
  theme: EpisodeScene["visualTheme"];
  palette: HikayaEpisodeProps["palette"];
  isDark: boolean;
  progress: number;
  frame: number;
  sceneIndex: number;
}> = ({ theme, palette, isDark, progress, frame, sceneIndex }) => {
  const drift = interpolate(progress, [0, 1], [-1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const floatY = Math.sin(frame * 0.08 + sceneIndex) * 8;
  const isMercy = theme === "mercy";

  const badgeLabel =
    theme === "hook99"
      ? "لحظة ضيق"
      : theme === "shock100"
      ? "ثلاث ظلمات"
      : theme === "path"
      ? "نداء الدعاء"
      : "نور الفرج";

  return (
    <div
      style={{
        position: "relative",
        width: 820,
        height: 360,
        borderRadius: 36,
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

        {theme === "hook99" && (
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

        {theme === "shock100" && (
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

        {theme === "path" && (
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

        {theme === "mercy" && (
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
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const fadeIn = interpolate(frame, [0, 6], [0.78, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const camZoom = interpolate(progress, [0, 1], [1.0, 1.06], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const camPanX = interpolate(progress, [0, 1], [-18, 18], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const camPanY = interpolate(progress, [0, 1], [12, -12], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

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

  const inTranslateY = interpolate(enterSpring, [0, 1], [40, 0]);
  const inScale = interpolate(enterSpring, [0, 1], [0.76, 1.03]);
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
          transform: `translate3d(${camPanX}px, ${camPanY}px, 0) scale(${camZoom})`,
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
        <SceneRectangleIllustration
          theme={scene.visualTheme}
          palette={palette}
          isDark={isDarkEmphasis}
          progress={progress}
          frame={frame}
          sceneIndex={sceneIndex}
        />

        <div
          style={{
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
                transform: `translate3d(0, ${inTranslateY}px, 0) scale(${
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
              margin: 0,
              fontSize: 34,
              lineHeight: 1.5,
              fontWeight: 700,
              color: secondaryTextColor,
              textAlign: "center",
              maxWidth: 880,
            }}
          >
            {cleanSupporting}
          </p>
        )}

        {isLastScene && (
          <div
            style={{
              padding: "18px 34px",
              borderRadius: 24,
              backgroundColor: palette.primary,
              border: `2px solid ${palette.accent}`,
              color: palette.background,
              fontSize: 36,
              fontWeight: 800,
              textAlign: "center",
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
    </AbsoluteFill>
  );
};

export const HikayaTemplate: React.FC<HikayaEpisodeProps> = (props) => {
  const data = props?.scenes?.length ? props : episodeProps;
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
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export default HikayaTemplate;
