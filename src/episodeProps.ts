export interface EpisodeCue {
  id: string;
  startSec: number;
  endSec: number;
  durationInFrames: number;
  text: string;
  headline: string;
  supportingText?: string;
  highlightWords: string[];
  visualTheme: "hook99" | "shock100" | "path" | "judgment" | "mercy";
  showSourceNote?: boolean;
}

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
  cues: EpisodeCue[];
  scenes: EpisodeScene[];
}

export const FPS = 30;

const rawScenes: Array<{
  id: string;
  startSec: number;
  endSec: number;
  badgeText: string;
  headline: string;
  supportingText: string;
  narration: string;
  highlightWords: string[];
  visualTheme: "hook99" | "shock100" | "path" | "judgment" | "mercy";
  showSourceNote?: boolean;
}> = [
  {
    id: "scene-1-hook",
    startSec: 0,
    endSec: 4,
    badgeText: "المشهد 1",
    headline: "99 نفسًا… فهل لتوبته باب؟",
    supportingText: "رجل قتل تسعة وتسعين نفسًا",
    narration: "رجل قتل تسعة وتسعين نفسًا، فهل لتوبته باب؟",
    highlightWords: ["99", "توبته", "باب"],
    visualTheme: "hook99",
  },
  {
    id: "scene-2-hundred",
    startSec: 4,
    endSec: 13,
    badgeText: "المشهد 2",
    headline: "فسأله: هل لي من توبة؟ فقال: لا… فقتله فأتمّ به المئة",
    supportingText: "سأل عابدًا فأغلق الباب في وجهه",
    narration:
      "سأل عابدًا: هل لي من توبة؟ فقال العابد: لا، فقتله فأتمّ به المئة.",
    highlightWords: ["لا", "المئة", "100"],
    visualTheme: "shock100",
  },
  {
    id: "scene-3-scholar",
    startSec: 13,
    endSec: 22,
    badgeText: "المشهد 3",
    headline: "ومن يحول بينك وبين التوبة؟",
    supportingText: "اذهب إلى أرض أهلها صالحون",
    narration:
      "ثم سأل عالمًا، فقال له: ومن يحول بينك وبين التوبة؟ اذهب إلى أرض أهلها صالحون.",
    highlightWords: ["التوبة", "صالحون"],
    visualTheme: "path",
  },
  {
    id: "scene-4-midway",
    startSec: 22,
    endSec: 32,
    badgeText: "المشهد 4",
    headline: "أدركه الموت في منتصف الطريق",
    supportingText: "فاختصمت فيه ملائكة الرحمة وملائكة العذاب",
    narration:
      "مشى الرجل في الطريق، فأدركه الموت في منتصفه، فاختصمت فيه ملائكة الرحمة وملائكة العذاب.",
    highlightWords: ["الموت", "الرحمة", "العذاب"],
    visualTheme: "judgment",
  },
  {
    id: "scene-5-mercy",
    startSec: 32,
    endSec: 40,
    badgeText: "المشهد 5",
    headline: "أقرب إلى الأرض الطيبة بشبر… فغُفر له",
    supportingText: "رحمة الله أوسع مما نظن",
    narration:
      "فأُمروا أن يقيسوا المسافة، فوُجد أقرب إلى الأرض الطيبة بشبر، فغُفر له. كم كان بينه وبين الجنة؟",
    highlightWords: ["شبر", "فغُفر له", "الجنة"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const cues: EpisodeCue[] = rawScenes.map((item) => ({
  id: item.id,
  startSec: item.startSec,
  endSec: item.endSec,
  durationInFrames: (item.endSec - item.startSec) * FPS,
  text: item.narration,
  headline: item.headline,
  supportingText: item.supportingText,
  highlightWords: item.highlightWords,
  visualTheme: item.visualTheme,
  showSourceNote: item.showSourceNote,
}));

export const scenes: EpisodeScene[] = rawScenes.map((item) => ({
  id: item.id,
  headline: item.headline,
  supportingText: item.supportingText,
  badgeText: item.badgeText,
  narration: item.narration,
  durationInFrames: (item.endSec - item.startSec) * FPS,
  highlightWords: item.highlightWords,
  visualTheme: item.visualTheme,
  showSourceNote: item.showSourceNote,
}));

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
  cues,
  scenes,
};

export const TOTAL_DURATION_IN_FRAMES = cues.reduce(
  (sum, cue) => sum + cue.durationInFrames,
  0
);
