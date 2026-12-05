import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const srcDir = path.join(repoRoot, "src");
const outDir = path.join(repoRoot, "out");
const analyticsDir = path.join(repoRoot, "analytics");

fs.mkdirSync(srcDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

const propsPath = path.join(srcDir, "episodeProps.ts");
const metadataPath = path.join(outDir, "metadata.txt");
const ideasPath = path.join(analyticsDir, "next-ideas.json");
const historyPath = path.join(analyticsDir, "episodes-history.json");

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function buildEpisodeFromTopic(rawTopic, suggestedIdea) {
  const topic = (rawTopic || suggestedIdea?.topic || "الصبر والفرج عند الضيق").trim();
  const shortTitle =
    suggestedIdea?.suggestedTitle ||
    `${topic.slice(0, 52)} 🤍 #حكايا_الإيمان`;
  const hookLine =
    suggestedIdea?.hookQuestion ||
    `هَلْ ضَاقَتْ بِكَ الدُّنْيَا يَوْمًا وَظَنَنْتَ أَنَّهُ لَا مَخْرَجَ؟`;

  const scene1Text = hookLine;
  const scene2Text = `فِي ${topic}، تَشْتَدُّ الْمَوَاقِفُ وَتَتَزَاحَمُ الظُّنُونُ، وَيَبْدُو الطَّرِيقُ أَمَامَ الْعَيْنِ مَسْدُودًا مِنْ كُلِّ جِهَةٍ.`;
  const scene3Text = `وَلَكِنَّ الْقَلْبَ الْمُؤْمِنَ لَا يَيْأَسُ؛ يَلْجَأُ إِلَى اللَّهِ بِالدُّعَاءِ وَالِاسْتِغْفَارِ وَحُسْنِ الظَّنِّ بِهِ سُبْحَانَهُ.`;
  const scene4Text = `فَيَأْتِي الْفَرَجُ مِنْ حَيْثُ لَا تَحْتَسِبُ. اُكْتُبِ الْحَمْدُ لِلَّهِ إِنْ أَرَاحَ هَذَا قَلْبَكَ.`;

  const tsContent = `export interface EpisodeCue {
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
    text: ${JSON.stringify(scene1Text)},
    headline: ${JSON.stringify(topic.slice(0, 38))},
    supportingText: "توقف لحظة وتأمل",
    highlightWords: ["ضاقت", "لا مخرج", "القلب"],
    visualTheme: "hook99",
  },
  {
    id: "cue-2",
    startSec: 3,
    endSec: 15,
    durationInFrames: 360,
    text: ${JSON.stringify(scene2Text)},
    headline: "اشتداد الموقف وضيق الأسباب",
    supportingText: ${JSON.stringify(topic)},
    highlightWords: ["الظنون", "مسدودا", "الضيق"],
    visualTheme: "shock100",
  },
  {
    id: "cue-3",
    startSec: 15,
    endSec: 25,
    durationInFrames: 300,
    text: ${JSON.stringify(scene3Text)},
    headline: "لجوء القلب إلى الله",
    supportingText: "بالدعاء وحسن الظن بالله",
    highlightWords: ["لا ييأس", "بالدعاء", "سبحانه"],
    visualTheme: "path",
  },
  {
    id: "cue-4",
    startSec: 25,
    endSec: 35,
    durationInFrames: 300,
    text: ${JSON.stringify(scene4Text)},
    headline: "يأتي الفرج.. اكتب الحمد لله",
    supportingText: "ومن ضاقت به الدنيا فليستعن بالله",
    highlightWords: ["الفرج", "الحمد لله", "قلبك"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const scenes: EpisodeScene[] = [
  {
    id: "scene-1-hook",
    headline: ${JSON.stringify(topic.slice(0, 38))},
    supportingText: "توقف لحظة وتأمل",
    narration: ${JSON.stringify(scene1Text)},
    durationInFrames: 90,
    highlightWords: ["ضاقت", "لا مخرج", "القلب"],
    visualTheme: "hook99",
  },
  {
    id: "scene-2-tension",
    headline: "اشتداد الموقف وضيق الأسباب",
    supportingText: ${JSON.stringify(topic)},
    narration: ${JSON.stringify(scene2Text)},
    durationInFrames: 360,
    highlightWords: ["الظنون", "مسدودا", "الضيق"],
    visualTheme: "shock100",
  },
  {
    id: "scene-3-turning",
    headline: "لجوء القلب إلى الله",
    supportingText: "بالدعاء وحسن الظن بالله",
    narration: ${JSON.stringify(scene3Text)},
    durationInFrames: 300,
    highlightWords: ["لا ييأس", "بالدعاء", "سبحانه"],
    visualTheme: "path",
  },
  {
    id: "scene-4-relief",
    headline: "يأتي الفرج.. اكتب الحمد لله",
    supportingText: "ومن ضاقت به الدنيا فليستعن بالله",
    narration: ${JSON.stringify(scene4Text)},
    durationInFrames: 300,
    highlightWords: ["الفرج", "الحمد لله", "قلبك"],
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const episodeProps: HikayaEpisodeProps = {
  seriesTitle: "حكايا الإيمان",
  channelHandle: "@hikaya-aliman",
  episodeTitle: ${JSON.stringify(shortTitle)},
  ctaText: "اكتب الحمد لله إن أراح هذا قلبك",
  sourceLabel: ${JSON.stringify(`حكايا الإيمان — ${topic}`)},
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

export const TOTAL_DURATION_IN_FRAMES = 1050;
`;

  const descriptionText = [
    `${topic}`,
    "",
    `في هذه الحلقة من سلسلة حكايا الإيمان نتأمل في معنى اليقين واللجوء إلى الله وقت الضيق وكيف يأتي الفرج برحمته.`,
    "",
    `اكتب "الحمد لله" إن أراح هذا قلبك، واشترك في القناة لتصلك قصة جديدة كل يوم.`,
    "",
    `#حكايا_الإيمان #قصص_الأنبياء #حسن_الظن_بالله #الصبر #راحة_القلب #Shorts`,
  ].join("\n");

  const metadataContent = [
    `TITLE: ${shortTitle}`,
    "",
    `DESCRIPTION:`,
    descriptionText,
  ].join("\n");

  return {
    topic,
    shortTitle,
    tsContent,
    metadataContent,
  };
}

function main() {
  console.log("✍️ [كاتب المحتوى] بدأ تجهيز السيناريو والعنوان والوصف...");

  const requestedTopic = (process.env.TOPIC || "").trim();
  const ideasData = safeReadJson(ideasPath, { ideas: [] });
  const topIdea = Array.isArray(ideasData.ideas) ? ideasData.ideas[0] : null;

  const built = buildEpisodeFromTopic(requestedTopic, topIdea);

  fs.writeFileSync(propsPath, built.tsContent, "utf8");
  fs.writeFileSync(metadataPath, built.metadataContent, "utf8");

  const history = safeReadJson(historyPath, { episodes: [] });
  history.episodes.unshift({
    createdAt: new Date().toISOString(),
    topic: built.topic,
    title: built.shortTitle,
    totalFrames: 1050,
  });
  history.episodes = history.episodes.slice(0, 50);
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");

  console.log(`✅ تم تحديث src/episodeProps.ts بموضوع: ${built.topic}`);
  console.log(`📝 العنوان المقترح: ${built.shortTitle}`);
  console.log(`📄 تم حفظ العنوان والوصف في out/metadata.txt`);
}

main();
