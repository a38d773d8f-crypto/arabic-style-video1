import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const repoRoot = process.cwd();
const propsPath = path.join(repoRoot, "src", "episodeProps.ts");
const publicDir = path.join(repoRoot, "public");
const tempMp3 = path.join(publicDir, "_tts_temp.mp3");
const outputWav = path.join(publicDir, "speech.wav");

if (!fs.existsSync(propsPath)) {
  console.error("لم يتم العثور على src/episodeProps.ts");
  process.exit(1);
}

const rawTs = fs.readFileSync(propsPath, "utf8");

// استخراج النصوص من مصفوفة cues
const textMatches = [...rawTs.matchAll(/text:\s*"([^"]+)"/g)].map((m) =>
  m[1].trim()
);

if (textMatches.length === 0) {
  console.error("لم يتم العثور على أي نصوص داخل cues في src/episodeProps.ts");
  process.exit(1);
}

// دمج النصوص بإيقاع حيوي ومتصل دون فجوات طويلة
const fullScript = textMatches.join(" ").replace(/\s+/g, " ").trim();
fs.mkdirSync(publicDir, { recursive: true });

// صوت ماجد من مايكروسوفت بإيقاع وحيوية مناسبة للقصص القصيرة
const voice = process.env.TTS_VOICE || "ar-SA-MajedNeural";
const rate = process.env.TTS_RATE || "+15%";
const pitch = process.env.TTS_PITCH || "+5Hz";

const escapedText = fullScript.replace(/"/g, '\\"');
execSync(
  `edge-tts --voice "${voice}" --rate="${rate}" --pitch="${pitch}" --text "${escapedText}" --write-media "${tempMp3}"`,
  { stdio: "inherit" }
);

// تحويل الملف إلى speech.wav نظيف وتوحيد مستوى الصوت
execSync(
  `ffmpeg -y -i "${tempMp3}" -af "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -ac 1 -c:a pcm_s16le "${outputWav}"`,
  { stdio: "inherit" }
);

if (fs.existsSync(tempMp3)) {
  fs.unlinkSync(tempMp3);
}

const stats = fs.statSync(outputWav);
console.log(
  `تم توليد ${outputWav} بنجاح (${(stats.size / 1024 / 1024).toFixed(2)} MB)`
);
