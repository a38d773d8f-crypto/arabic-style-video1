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

const SceneRectangleIllustration: React.FC<{
  theme: EpisodeScene["visualTheme"];
  palette: HikayaEpisodeProps["palette"];
  isDark: boolean;
  progress: number;
  frame: number;
  sceneIndex: number;
}> = ({ theme, palette, isDark, progress, frame, sceneIndex }) => {
  const waveShift = interpolate(progress, [0, 1], [-55, 55], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rayOpacity =
    theme === "mercy"
      ? interpolate(progress, [0, 1], [0.25, 0.9], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : interpolate(progress, [0, 1], [0.12, 0.35], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
  const floatY = Math.sin(frame * 0.09 + sceneIndex) * 10;

  const badgeLabel =
    theme === "hook99"
      ? "لحظة ضيق"
      : theme === "shock100"
      ? "ظلمات متراكبة"
      : theme === "path"
      ? "نداء القلب"
      : "نور الفرج";

  const isMercy = theme === "mercy";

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
          ? "linear-gradient(180deg, #FFF7E2 0%, #ECC983 55%, #C68E32 100%)"
          : isDark
          ? "linear-gradient(180deg, #09111E 0%, #11223A 55%, #060B14 100%)"
          : "linear-gradient(180deg, #F7F0E4 0%, #E3CFAF 100%)",
        boxShadow: isDark
          ? "0 22px 54px rgba(0, 0, 0, 0.45)"
          : "0 18px 42px rgba(28, 21, 16, 0.14)",
      }}
    >
      {/* شعاع نور أو ظلمة متدرجة */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: isMercy
            ? `radial-gradient(circle at ${50 + waveShift * 0.2}% 22%, rgba(255, 250, 220, ${rayOpacity}), rgba(224, 169, 56, 0.12) 70%, transparent 100%)`
            : `radial-gradient(circle at ${50 + waveShift * 0.25}% 24%, rgba(224, 169, 56, ${rayOpacity}), rgba(4, 9, 18, 0.72) 74%)`,
        }}
      />

      {/* جرم سماوي / ضوء أمل متحرك */}
      <div
        style={{
          position: "absolute",
          top: isMercy ? 44 : 62 + sceneIndex * 10,
          left: "50%",
          width: isMercy ? 116 : 74,
          height: isMercy ? 116 : 74,
          borderRadius: "50%",
          transform: `translate3d(calc(-50% + ${waveShift * 0.45}px), ${floatY}px, 0)`,
          background: isMercy
            ? "radial-gradient(circle, #FFFDF2 0%, #F7C948 65%, rgba(247,201,72,0) 100%)"
            : "radial-gradient(circle, rgba(224,169,56,0.55) 0%, rgba(224,169,56,0) 75%)",
          boxShadow: isMercy ? "0 0 42px rgba(255, 224, 102, 0.85)" : "none",
        }}
      />

      {/* طبقات أمواج 2D متحركة لكل مشهد */}
      {[0, 1, 2].map((layer) => {
        const topOffset = 152 + layer * 62;
        const dir = layer % 2 === 0 ? 1 : -1;
        const shiftX = waveShift * dir * (0.65 + layer * 0.25);

        return (
          <div
            key={layer}
            style={{
              position: "absolute",
              top: topOffset,
              left: -130,
              right: -130,
              height: 120,
              borderRadius: "48% 52% 0 0",
              transform: `translate3d(${shiftX}px, ${floatY * 0.35}px, 0)`,
              backgroundColor: isMercy
                ? `rgba(30, 58, 95, ${0.14 + layer * 0.08})`
                : isDark
                ? `rgba(10, 24, 44, ${0.58 + layer * 0.14})`
                : `rgba(30, 58, 95, ${0.12 + layer * 0.07})`,
              borderTop: `2px solid ${
                isMercy ? "#FFF7DC" : palette.accent
              }44`,
            }}
          />
        );
      })}

      {/* شارة حالة المشهد داخل المستطيل */}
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
          backgroundColor: "rgba(15, 20, 30, 0.72)",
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
    const naturalSpokenFrames = Math.max(
      18,
      Math.min(durationInFrames - 6, Math.round((words.length / 4.2) * fps))
    );
    const weights = words.map((w) => {
      const hasPause = /[.؟!،؛:]/.test(w);
      return Math.max(1.5, w.length) + (hasPause ? 2.5 : 0);
    });
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

    let cursor = 0;
    return words.map((word, idx) => {
      const startFrame = Math.round((cursor / totalWeight) * naturalSpokenFrames);
      const spanFrames = Math.max(
        4,
        Math.round((weights[idx] / totalWeight) * naturalSpokenFrames)
      );
      cursor += weights[idx];
      return {
        word,
        startFrame,
        endFrame: Math.min(durationInFrames, startFrame + spanFrames),
      };
    });
  }, [words, durationInFrames, fps]);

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
    config: { damping: 14, stiffness: 220, mass: 0.65 },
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
