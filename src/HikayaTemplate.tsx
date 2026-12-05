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

const SceneVisualMotif: React.FC<{
  theme: EpisodeScene["visualTheme"];
  palette: HikayaEpisodeProps["palette"];
  isDark: boolean;
  drift: number;
  frame: number;
}> = ({ theme, palette, isDark, drift, frame }) => {
  const waveShift = interpolate(drift, [0, 1], [-40, 40], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const pulseScale = 1 + Math.sin(frame * 0.08) * 0.04;
  const lightOpacity =
    theme === "mercy"
      ? interpolate(drift, [0, 1], [0.22, 0.55], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : isDark
      ? 0.16
      : 0.25;

  return (
    <div
      style={{
        position: "absolute",
        top: 255,
        left: "50%",
        transform: `translateX(-50%) scale(${pulseScale})`,
        width: 360,
        height: 240,
        borderRadius: 36,
        overflow: "hidden",
        border: `1.5px solid ${palette.accent}55`,
        background: isDark
          ? "linear-gradient(180deg, rgba(16, 24, 38, 0.85) 0%, rgba(10, 14, 22, 0.95) 100%)"
          : "linear-gradient(180deg, rgba(255, 250, 240, 0.85) 0%, rgba(224, 169, 56, 0.14) 100%)",
        boxShadow: `0 18px 45px rgba(0, 0, 0, ${isDark ? 0.35 : 0.1})`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: -60,
          left: "50%",
          width: 240,
          height: 240,
          borderRadius: "50%",
          transform: `translateX(calc(-50% + ${waveShift * 0.6}px))`,
          background: `radial-gradient(circle, ${palette.accent}${
            theme === "mercy" ? "88" : "44"
          } 0%, rgba(0,0,0,0) 72%)`,
          opacity: lightOpacity + 0.35,
        }}
      />

      {[0, 1, 2].map((layer) => {
        const topOffset = 115 + layer * 36;
        const direction = layer % 2 === 0 ? 1 : -1;
        return (
          <div
            key={layer}
            style={{
              position: "absolute",
              top: topOffset,
              left: -60,
              right: -60,
              height: 48,
              borderRadius: "100% 100% 0 0",
              transform: `translateX(${waveShift * direction * (0.5 + layer * 0.25)}px)`,
              backgroundColor: isDark
                ? `rgba(224, 169, 56, ${0.08 + layer * 0.05})`
                : `rgba(30, 58, 95, ${0.07 + layer * 0.04})`,
              borderTop: `1px solid ${palette.accent}33`,
            }}
          />
        );
      })}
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

  const enterProgress = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 130, mass: 0.9 },
  });

  const continuousDrift = interpolate(frame, [0, durationInFrames], [0, 1], {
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

  const headlineTranslateY = interpolate(enterProgress, [0, 1], [34, 0]);
  const cameraScale = interpolate(continuousDrift, [0, 1], [1, 1.04], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const glowShiftX = interpolate(continuousDrift, [0, 1], [-26, 26], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const glowShiftY = interpolate(continuousDrift, [0, 1], [20, -20], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // نأخذ الكلمات من narration إذا كانت متوفرة ليكون التزامن مع الإلقاء الصوتي أقرب
  const spokenSource = scene.narration || scene.headline;
  const words = useMemo(() => {
    return spokenSource.split(/\s+/).filter(Boolean);
  }, [spokenSource]);

  // حساب وزن كل كلمة لطولها وعلامات الترقيم لتوزيع أزمنة ظهورها داخل مدة المشهد
  const wordTimings = useMemo(() => {
    const usableFrames = Math.max(20, durationInFrames - 18);
    const weights = words.map((w) => {
      const hasPause = /[.؟!،؛:]/.test(w);
      return Math.max(1, w.length) + (hasPause ? 3.5 : 0);
    });
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

    let cursor = 0;
    return words.map((word, idx) => {
      const startFrame = Math.round((cursor / totalWeight) * usableFrames);
      const spanFrames = Math.max(
        4,
        Math.round((weights[idx] / totalWeight) * usableFrames)
      );
      cursor += weights[idx];
      return {
        word,
        startFrame,
        endFrame: Math.min(durationInFrames - 4, startFrame + spanFrames),
      };
    });
  }, [words, durationInFrames]);

  const activeWordIndex = useMemo(() => {
    for (let i = wordTimings.length - 1; i >= 0; i--) {
      if (frame >= wordTimings[i].startFrame) {
        return i;
      }
    }
    return 0;
  }, [frame, wordTimings]);

  const currentWordItem = wordTimings[activeWordIndex] || wordTimings[0];
  const cleanCurrentWord = currentWordItem
    ? currentWordItem.word.replace(/[…،.؟!:«»"()]/g, "")
    : "";

  const isCurrentHighlighted =
    currentWordItem &&
    scene.highlightWords.some(
      (hw) =>
        cleanCurrentWord.includes(hw) ||
        hw.includes(cleanCurrentWord) ||
        currentWordItem.word.includes(hw)
    );

  const wordPopProgress = currentWordItem
    ? spring({
        frame: Math.max(0, frame - currentWordItem.startFrame),
        fps,
        config: { damping: 14, stiffness: 190, mass: 0.7 },
      })
    : 1;

  const currentWordScale = interpolate(wordPopProgress, [0, 1], [0.78, 1]);
  const currentWordY = interpolate(wordPopProgress, [0, 1], [22, 0]);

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
          transform: `scale(${cameraScale})`,
          transformOrigin: "center center",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 780,
            height: 780,
            borderRadius: "50%",
            top: "14%",
            right: "-16%",
            transform: `translate3d(${glowShiftX}px, ${glowShiftY}px, 0)`,
            background: isDarkEmphasis
              ? `radial-gradient(circle, ${palette.accent}33 0%, rgba(0,0,0,0) 70%)`
              : `radial-gradient(circle, ${palette.accent}24 0%, rgba(0,0,0,0) 72%)`,
            filter: "blur(18px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 660,
            height: 660,
            borderRadius: "50%",
            bottom: "12%",
            left: "-18%",
            transform: `translate3d(${-glowShiftX * 0.8}px, ${-glowShiftY * 0.8}px, 0)`,
            background: isDarkEmphasis
              ? `radial-gradient(circle, ${palette.primary}55 0%, rgba(0,0,0,0) 72%)`
              : `radial-gradient(circle, ${palette.primary}18 0%, rgba(0,0,0,0) 72%)`,
            filter: "blur(24px)",
          }}
        />

        <SceneVisualMotif
          theme={scene.visualTheme}
          palette={palette}
          isDark={isDarkEmphasis}
          drift={continuousDrift}
          frame={frame}
        />
      </AbsoluteFill>

      <div
        style={{
          position: "relative",
          zIndex: 3,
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
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: isDarkEmphasis ? palette.background : palette.primary,
            }}
          >
            {seriesTitle}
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

      {/* عرض كلمة واحدة في كل لحظة متزامنة مع النص المقروء */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: "360px 64px 220px",
          textAlign: "center",
          transform: `translateY(${headlineTranslateY}px)`,
        }}
      >
        {currentWordItem && (
          <div
            key={`${scene.id}-active-${activeWordIndex}`}
            style={{
              minHeight: 150,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "14px 34px",
              borderRadius: 28,
              backgroundColor: isCurrentHighlighted
                ? `${palette.accent}22`
                : "transparent",
              transform: `translateY(${currentWordY}px) scale(${currentWordScale})`,
            }}
          >
            <span
              style={{
                fontSize: isCurrentHighlighted ? 96 : 84,
                lineHeight: 1.25,
                fontWeight: isCurrentHighlighted ? 900 : 800,
                color: isCurrentHighlighted ? palette.accent : primaryTextColor,
                textShadow: isCurrentHighlighted
                  ? `0 8px 28px ${palette.accent}55`
                  : `0 4px 18px rgba(0,0,0,${isDarkEmphasis ? 0.45 : 0.08})`,
              }}
            >
              {currentWordItem.word}
            </span>
          </div>
        )}

        {scene.supportingText && (
          <p
            style={{
              marginTop: 28,
              fontSize: 34,
              lineHeight: 1.5,
              fontWeight: 700,
              color: secondaryTextColor,
              maxWidth: 880,
            }}
          >
            {scene.supportingText}
          </p>
        )}

        {isLastScene && (
          <div
            style={{
              marginTop: 36,
              padding: "18px 34px",
              borderRadius: 24,
              backgroundColor: palette.primary,
              border: `2px solid ${palette.accent}`,
              color: palette.background,
              fontSize: 36,
              fontWeight: 800,
            }}
          >
            {ctaText}
          </div>
        )}
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 3,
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
            {sourceLabel}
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
              width: `${Math.min(100, Math.round(continuousDrift * 100))}%`,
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
