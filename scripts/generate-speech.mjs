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

export const cues: EpisodeCue[] = [
  {
    id: "cue-1",
    startSec: 0,
    endSec: 4,
    durationInFrames: 120,
    text: "رجل قتل تسعة وتسعين نفسًا، فهل لتوبته باب؟",
    headline: "99 نفسًا… فهل لتوبته باب؟",
    supportingText: "رجل قتل تسعة وتسعين نفسًا",
    highlightWords: ["99", "توبته", "باب"],
    visualTheme: "hook99",
  },
  {
    id: "cue-2",
    startSec: 4,
    endSec: 13,
    durationInFrames: 270,
    text: "سأل عابدًا: هل لي من توبة؟ فقال العابد: لا، فقتله فأتمّ به المئة.",
    headline: "فسأله: هل لي من توبة؟ فقال: لا… فقتله فأتمّ به المئة",
    supportingText: "سأل عابدًا فأغلق الباب في وجهه",
    highlightWords: ["لا", "المئة", "100"],
    visualTheme: "shock100",
  },
  {
    id: "cue-3",
    startSec: 13,
    endSec: 22,
    durationInFrames: 270,
    text: "ثم سأل عالمًا، فقال له: ومن يحول بينك وبين التوبة؟ اذهب إلى أرض أهلها صالحون.",
    headline: "ومن يحول بينك وبين التوبة؟",
    supportingText: "اذهب إلى أرض أهلها صالحون",
    highlightWords: ["التوبة", "صالحون"],
    visualTheme: "path",
  },
  {
    id: "cue-4",
    startSec: 22,
    endSec: 32,
    durationInFrames: 300,
    text: "مشى الرجل في الطريق، فأدركه الموت في منتصفه، فاختصمت فيه ملائكة الرحمة وملائكة العذاب.",
    headline: "أدركه الموت في منتصف الطريق",
    supportingText: "فاختصمت فيه ملائكة الرحمة وملائكة العذاب",
    highlightWords: ["الموت", "الرحمة", "العذاب"],
    visualTheme: "judgment",
  },
  {
    id: "cue-5",
    startSec: 32,
    endSec: 40,
    durationInFrames: 240,
    text: "فأُمروا أن يقيسوا المسافة، فوُجد أقرب إلى الأرض الطيبة بشبر، فغُفر له. كم كان بينه وبين الجنة؟",
    headline: "أقرب إلى الأرض الطيبة بشبر… فغُفر له",
    supportingText: "رحمة الله أوسع مما نظن",
    highlightWords: ["شبر", "فغُفر له", "الجنة"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const scenes: EpisodeScene[] = [
  {
    id: "scene-1-hook",
    badgeText: "المشهد 1",
    headline: "99 نفسًا… فهل لتوبته باب؟",
    supportingText: "رجل قتل تسعة وتسعين نفسًا",
    narration: "رجل قتل تسعة وتسعين نفسًا، فهل لتوبته باب؟",
    durationInFrames: 120,
    highlightWords: ["99", "توبته", "باب"],
    visualTheme: "hook99",
  },
  {
    id: "scene-2-hundred",
    badgeText: "المشهد 2",
    headline: "فسأله: هل لي من توبة؟ فقال: لا… فقتله فأتمّ به المئة",
    supportingText: "سأل عابدًا فأغلق الباب في وجهه",
    narration:
      "سأل عابدًا: هل لي من توبة؟ فقال العابد: لا، فقتله فأتمّ به المئة.",
    durationInFrames: 270,
    highlightWords: ["لا", "المئة", "100"],
    visualTheme: "shock100",
  },
  {
    id: "scene-3-scholar",
    badgeText: "المشهد 3",
    headline: "ومن يحول بينك وبين التوبة؟",
    supportingText: "اذهب إلى أرض أهلها صالحون",
    narration:
      "ثم سأل عالمًا، فقال له: ومن يحول بينك وبين التوبة؟ اذهب إلى أرض أهلها صالحون.",
    durationInFrames: 270,
    highlightWords: ["التوبة", "صالحون"],
    visualTheme: "path",
  },
  {
    id: "scene-4-midway",
    badgeText: "المشهد 4",
    headline: "أدركه الموت في منتصف الطريق",
    supportingText: "فاختصمت فيه ملائكة الرحمة وملائكة العذاب",
    narration:
      "مشى الرجل في الطريق، فأدركه الموت في منتصفه، فاختصمت فيه ملائكة الرحمة وملائكة العذاب.",
    durationInFrames: 300,
    highlightWords: ["الموت", "الرحمة", "العذاب"],
    visualTheme: "judgment",
  },
  {
    id: "scene-5-mercy",
    badgeText: "المشهد 5",
    headline: "أقرب إلى الأرض الطيبة بشبر… فغُفر له",
    supportingText: "رحمة الله أوسع مما نظن",
    narration:
      "فأُمروا أن يقيسوا المسافة، فوُجد أقرب إلى الأرض الطيبة بشبر، فغُفر له. كم كان بينه وبين الجنة؟",
    durationInFrames: 240,
    highlightWords: ["شبر", "فغُفر له", "الجنة"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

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

export const TOTAL_DURATION_IN_FRAMES = 1200;
