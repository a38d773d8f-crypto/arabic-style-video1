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
    endSec: 3,
    durationInFrames: 90,
    text: "هل ضاقت بك الدنيا حتى ظننت أنه لا مخرج؟",
    headline: "هل ضاقت بك الدنيا؟",
    supportingText: "ظننت أنه لا مخرج؟",
    highlightWords: ["ضاقت", "لا مخرج"],
    visualTheme: "hook99",
  },
  {
    id: "cue-2",
    startSec: 3,
    endSec: 15,
    durationInFrames: 360,
    text: "يونس عليه السلام وجد نفسه في بطن حوت، في ظلمة البحر وظلمة الليل وظلمة البطن. لا أحد يسمعه، ولا طريق للنجاة.",
    headline: "ثلاث ظلمات ولا طريق للنجاة",
    supportingText: "ظلمة البحر، الليل، وبطن الحوت",
    highlightWords: ["ثلاث ظلمات", "لا أحد", "النجاة"],
    visualTheme: "shock100",
  },
  {
    id: "cue-3",
    startSec: 15,
    endSec: 25,
    durationInFrames: 300,
    text: "فماذا فعل؟ لم يصرخ ولم ييأس. قال: لا إله إلا أنت سبحانك إني كنت من الظالمين.",
    headline: "لا إله إلا أنت سبحانك",
    supportingText: "إني كنت من الظالمين",
    highlightWords: ["لم ييأس", "سبحانك", "الظالمين"],
    visualTheme: "path",
  },
  {
    id: "cue-4",
    startSec: 25,
    endSec: 32,
    durationInFrames: 210,
    text: "فنجّاه الله. ومن ضاقت به الدنيا فليقلها. اكتب الحمد لله إن أراح هذا قلبك.",
    headline: "فنجّاه الله.. اكتب الحمد لله",
    supportingText: "ومن ضاقت به الدنيا فليقلها",
    highlightWords: ["فنجّاه الله", "الحمد لله", "قلب"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const scenes: EpisodeScene[] = [
  {
    id: "scene-1-hook",
    badgeText: "المشهد 1",
    headline: "هل ضاقت بك الدنيا؟",
    supportingText: "ظننت أنه لا مخرج؟",
    narration: "هل ضاقت بك الدنيا حتى ظننت أنه لا مخرج؟",
    durationInFrames: 90,
    highlightWords: ["ضاقت", "لا مخرج"],
    visualTheme: "hook99",
  },
  {
    id: "scene-2-darkness",
    badgeText: "المشهد 2",
    headline: "ثلاث ظلمات ولا طريق للنجاة",
    supportingText: "ظلمة البحر، الليل، وبطن الحوت",
    narration:
      "يونس عليه السلام وجد نفسه في بطن حوت، في ظلمة البحر وظلمة الليل وظلمة البطن. لا أحد يسمعه، ولا طريق للنجاة.",
    durationInFrames: 360,
    highlightWords: ["ثلاث ظلمات", "لا أحد", "النجاة"],
    visualTheme: "shock100",
  },
  {
    id: "scene-3-dua",
    badgeText: "المشهد 3",
    headline: "لا إله إلا أنت سبحانك",
    supportingText: "إني كنت من الظالمين",
    narration:
      "فماذا فعل؟ لم يصرخ ولم ييأس. قال: لا إله إلا أنت سبحانك إني كنت من الظالمين.",
    durationInFrames: 300,
    highlightWords: ["لم ييأس", "سبحانك", "الظالمين"],
    visualTheme: "path",
  },
  {
    id: "scene-4-relief",
    badgeText: "المشهد 4",
    headline: "فنجّاه الله.. اكتب الحمد لله",
    supportingText: "ومن ضاقت به الدنيا فليقلها",
    narration:
      "فنجّاه الله. ومن ضاقت به الدنيا فليقلها. اكتب الحمد لله إن أراح هذا قلبك.",
    durationInFrames: 210,
    highlightWords: ["فنجّاه الله", "الحمد لله", "قلب"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const episodeProps: HikayaEpisodeProps = {
  seriesTitle: "حكايا الإيمان",
  channelHandle: "@hikaya-aliman",
  episodeTitle: "كان في ثلاث ظلمات.. وجاءه الفرج",
  ctaText: "اكتب الحمد لله إن أراح هذا قلبك",
  sourceLabel: "حكايا الإيمان — قصة يونس عليه السلام",
  audioSrc: "speech.wav",
  fps: FPS,
  width: 1080,
  height: 1920,
  palette: {
    primary: "#1E3A5F",
    accent: "#E0A938",
    background: "#F6EFE4",
    ink: "#151922",
  },
  cues,
  scenes,
};

export const TOTAL_DURATION_IN_FRAMES = 960;
