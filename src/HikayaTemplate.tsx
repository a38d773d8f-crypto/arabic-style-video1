import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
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

const stripArabicDiacritics = (input: string) =>
  input.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");

const StoryIllustrationStage: React.FC<{
  theme: EpisodeScene["visualTheme"];
  palette: HikayaEpisodeProps["palette"];
  isDark: boolean;
  progress: number;
  frame: number;
}> = ({ theme, palette, isDark, progress, frame }) => {
  const waveOffset = interpolate(progress, [0, 1], [-55, 55], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lightSpread = interpolate(progress, [0, 1], [0.25, 0.85], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const floatY = Math.sin(frame * 0.09) * 10;

  return (
    <div
      style={{
        position: "relative",
        width: 820,
        height: 360,
        borderRadius: 40,
        overflow: "hidden",
        border: `2px solid ${palette.accent}55`,
        background:
          theme === "mercy"
            ? "linear-gradient(180deg, #FBF3E4 0%, #E7CFA0 55%, #C8963E 100%)"
            : isDark
            ? "linear-gradient(180deg, #0B1320 0%, #132238 58%, #070C14 100%)"
            : "linear-gradient(180deg, #F6EFE4 0%, #E6D6BC 100%)",
        boxShadow: isDark
          ? "0 24px 60px rgba(0, 0, 0, 0.45)"
          : "0 20px 48px rgba(28, 21, 16, 0.14)",
      }}
    >
      {/* إشعاع أو ظلمة حسب طبيعة المشهد */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            theme === "mercy"
              ? `radial-gradient(circle at 50% 25%, rgba(255, 245, 200, ${lightSpread}), rgba(224, 169, 56, 0.15) 68%, transparent 100%)`
              : `radial-gradient(circle at ${50 + waveOffset * 0.3}% 20%, rgba(224, 169, 56, ${
                  isDark ? 0.22 : 0.35
                }), rgba(4, 9, 18, ${isDark ? 0.75 : 0.15}) 72%)`,
        }}
      />

      {/* طبقات الأمواج المتحركة لشرح البحر والظلمات والفرج */}
      {[0, 1, 2].map((idx) => {
        const topPos = 150 + idx * 58;
        const dir = idx % 2 === 0 ? 1 : -1;
        const layerShift = waveOffset * dir * (0.6 + idx * 0.25);

        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              top: topPos,
              left: -120,
              right: -120,
              height: 120,
              borderRadius: "48% 52% 0 0",
              transform: `translate3d(${layerShift}px, ${floatY * 0.4}px, 0)`,
              backgroundColor:
                theme === "mercy"
                  ? `rgba(30, 58, 95, ${0.14 + idx * 0.08})`
                  : isDark
                  ? `rgba(12, 26, 46, ${0.55 + idx * 0.15})`
                  : `rgba(30, 58, 95, ${0.12 + idx * 0.07})`,
              borderTop: `2px solid ${
                theme === "mercy" ? "#FFF6D6" : palette.accent
              }44`,
            }}
          />
        );
      })}

      {/* مؤشر بصري رمزي يوضح التحول بين الظلمات والدعاء والنور */}
      <div
        style={{
          position: "absolute",
          top: 34,
          left: "50%",
          transform: `translate3d(${waveOffset * 0.35}px, ${floatY}px, 0)`,
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "10px 24px",
          borderRadius: 999,
          backgroundColor: isDark
            ? "rgba(255, 255, 255, 0.08)"
            : "rgba(21, 25, 34, 0.07)",
          border: `1px solid ${palette.accent}55`,
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            backgroundColor: palette.accent,
            boxShadow: `0 0 18px ${palette.accent}`,
          }}
        />
        <span
          style={{
            fontSize: 24,
            fontWeight: 800,
            color: theme === "mercy" ? "#151922" : palette.accent,
          }}
        >
          {theme === "hook99"
            ? "لحظة ضيق"
            : theme === "shock100"
            ? "ظلمات متراكبة"
            : theme === "path"
            ? "نداء القلب"
            : "نور الفرج"}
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
}> = ({
  scene,
  palette,
  seriesTitle,
  channelHandle,
  ctaText,
  sourceLabel,
  sceneIndex,
  totalScenes,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(0, durationInFrames - 8), durationInFrames],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  // حركة كاميرا حقيقية (Zoom + Pan) خلال كل مشهد
  const camZoom = interpolate(progress, [0, 1], [1.0, 1.08], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const camPanX = interpolate(progress, [0, 1], [-24, 24], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const camPanY = interpolate(progress, [0, 1], [16, -16], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cleanNarration = useMemo(
    () => stripArabicDiacritics(scene.narration || scene.headline),
    [scene.narration, scene.headline]
  );

  const cleanSupporting = useMemo(
    () => (scene.supportingText ? stripArabicDiacritics(scene.supportingText) : ""),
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

  const wordTimings = useMemo(() => {
    const usableFrames = Math.max(24, durationInFrames - 12);
    const weights = words.map((w) => {
      const hasPause = /[.؟!،؛:]/.test(w);
      return Math.max(1.5, w.length) + (hasPause ? 4 : 0);
    });
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

    let cursor = 0;
    return words.map((word, idx) => {
      const startFrame = Math.round((cursor / totalWeight) * usableFrames);
      const spanFrames = Math.max(
        5,
        Math.round((weights[idx] / totalWeight) * usableFrames)
      );
      cursor += weights[idx];
      return {
        word,
        startFrame,
        endFrame: Math.min(durationInFrames, startFrame + spanFrames),
      };
    });
  }, [words, durationInFrames]);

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
    config: { damping: 13, stiffness: 210, mass: 0.65 },
  });

  // انتقال حركي بين الكلمة السابقة والحالية
  const inTranslateY = interpolate(enterSpring, [0, 1], [46, 0]);
  const inScale = interpolate(enterSpring, [0, 1], [0.72, 1.04]);
  const settleScale = interpolate(localFrame, [0, activeSpan], [1.04, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const prevAge = prevItem ? frame - prevItem.startFrame : 999;
  const prevFade = interpolate(prevAge, [0, 7], [0.45, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const prevShiftY = interpolate(prevAge, [0, 7], [0, -34], {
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

  const surfaceBg = isDarkEmphasis ? palette.ink : palette.background;
  const primaryTextColor = isDarkEmphasis ? palette.background : palette.ink;
  const secondaryTextColor = isDarkEmphasis ? "#E5D8C5" : palette.primary;
  const isLastScene = sceneIndex === totalScenes - 1;

  return (
    <AbsoluteFill
      dir="rtl"
      style={{
        backgroundColor: surfaceBg,
        fontFamily: "'Cairo', 'Tajawal', sans-serif",
        overflow: "hidden",
        opacity: fadeOut,
      }}
    >
      <style>{FONT_CSS}</style>

      {/* طبقة الكاميرا المتحركة */}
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
              : `radial-gradient(circle, ${palette.accent}26 0%, transparent 72%)`,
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
              : `radial-gradient(circle, ${palette.primary}20 0%, transparent 72%)`,
            filter: "blur(24px)",
          }}
        />
      </AbsoluteFill>

      {/* الشريط العلوي */}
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

      {/* منطقة الرسوم التوضيحية والكلمة المتحركة */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 56px 90px",
          gap: 44,
          transform: `translate3d(${camPanX * 0.4}px, ${camPanY * 0.4}px, 0) scale(${
            1 + (camZoom - 1) * 0.5
          })`,
        }}
      >
        <StoryIllustrationStage
          theme={scene.visualTheme}
          palette={palette}
          isDark={isDarkEmphasis}
          progress={progress}
          frame={frame}
        />

        {/* انتقال الكلمة السابقة نحو الكلمة الحالية */}
        <div
          style={{
            position: "relative",
            minHeight: 190,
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
                  fontSize: 78,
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

      {/* شريط التقدم والمصدر */}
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

  let runningFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: data.palette.background }}>
      {data.audioSrc && <Audio src={staticFile(data.audioSrc)} />}

      {data.scenes.map((scene, index) => {
        const fromFrame = runningFrame;
        runningFrame += scene.durationInFrames;

        return (
          <Sequence
            key={scene.id}
            from={fromFrame}
            durationInFrames={scene.durationInFrames}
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
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export default HikayaTemplate;
