export interface EpisodeScene {
  id: string;
  headline: string;
  supportingText?: string;
  badgeText?: string;
  narration: string;
  durationInFrames: number;
  highlightWords: string[];
  visualTheme: "hook99" | "shock100" | "path" | "judgment" | "mercy";
  showSourceNote?: boolean;
}

export interface HikayaEpisodeProps {
  seriesTitle: string;
  channelHandle: string;
  episodeTitle: string;
  ctaText: string;
  sourceLabel: string;
  audioSrc: string;
  fps: number;
  width: number;
  height: number;
  palette: {
    primary: string;
    accent: string;
    background: string;
    ink: string;
  };
  scenes: EpisodeScene[];
}

export const FPS = 30;

export const episodeProps: HikayaEpisodeProps = {
  seriesTitle: "حكايا الإيمان",
  channelHandle: "@hikaya-aliman",
  episodeTitle: "الرجل الذي قتل تسعة وتسعين نفسًا",
  ctaText: "كم كان بينه وبين الجنة؟",
  sourceLabel: "متفق عليه — رواه البخاري ومسلم",
  audioSrc: "speech.wav",
  fps: FPS,
  width: 1080,
  height: 1920,
  palette: {
    primary: "#4A2E1B",
    accent: "#B87333",
    background: "#F6EFE4",
    ink: "#1C1510",
  },
  scenes: [
    {
      id: "scene-1-hook",
      headline: "99 نفسًا… فهل لتوبته باب؟",
      supportingText: "رجل قتل تسعة وتسعين نفسًا",
      badgeText: "المشهد 1",
      narration:
        "رجل قتل تسعة وتسعين نفسًا، فهل لتوبته باب؟",
      durationInFrames: 4 * FPS,
      highlightWords: ["99", "توبته", "باب"],
      visualTheme: "hook99",
    },
    {
      id: "scene-2-hundred",
      headline: "فسأله: هل لي من توبة؟ فقال: لا… فقتله فأتمّ به المئة",
      supportingText: "سأل عابدًا فأغلق الباب في وجهه",
      badgeText: "المشهد 2",
      narration:
        "سأل عابدًا: هل لي من توبة؟ فقال العابد: لا، فقتله فأتمّ به المئة.",
      durationInFrames: 9 * FPS,
      highlightWords: ["لا", "المئة", "100"],
      visualTheme: "shock100",
    },
    {
      id: "scene-3-scholar",
      headline: "ومن يحول بينك وبين التوبة؟",
      supportingText: "اذهب إلى أرض أهلها صالحون",
      badgeText: "المشهد 3",
      narration:
        "ثم سأل عالمًا، فقال له: ومن يحول بينك وبين التوبة؟ اذهب إلى أرض أهلها صالحون.",
      durationInFrames: 9 * FPS,
      highlightWords: ["التوبة", "صالحون"],
      visualTheme: "path",
    },
    {
      id: "scene-4-midway",
      headline: "أدركه الموت في منتصف الطريق",
      supportingText: "فاختصمت فيه ملائكة الرحمة وملائكة العذاب",
      badgeText: "المشهد 4",
      narration:
        "مشى الرجل في الطريق، فأدركه الموت في منتصفه، فاختصمت فيه ملائكة الرحمة وملائكة العذاب.",
      durationInFrames: 10 * FPS,
      highlightWords: ["الموت", "الرحمة", "العذاب"],
      visualTheme: "judgment",
    },
    {
      id: "scene-5-mercy",
      headline: "أقرب إلى الأرض الطيبة بشبر… فغُفر له",
      supportingText: "رحمة الله أوسع مما نظن",
      badgeText: "المشهد 5",
      narration:
        "فأُمروا أن يقيسوا المسافة، فوُجد أقرب إلى الأرض الطيبة بشبر، فغُفر له. كم كان بينه وبين الجنة؟",
      durationInFrames: 8 * FPS,
      highlightWords: ["شبر", "فغُفر له", "الجنة"],
      visualTheme: "mercy",
      showSourceNote: true,
    },
  ],
};

export const TOTAL_DURATION_IN_FRAMES = episodeProps.scenes.reduce(
  (sum, scene) => sum + scene.durationInFrames,
  0
);
