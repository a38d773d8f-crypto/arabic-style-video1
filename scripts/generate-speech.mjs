import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const repoRoot = process.cwd();
const propsPath = path.join(repoRoot, "src", "episodeProps.ts");
const publicDir = path.join(repoRoot, "public");
const tempMp3 = path.join(publicDir, "_tts_temp.mp3");
const tempWav = path.join(publicDir, "_tts_temp.wav");
const tempTxt = path.join(publicDir, "_tts_text.txt");
const outputWav = path.join(publicDir, "speech.wav");

if (!fs.existsSync(propsPath)) {
  console.error("لم يتم العثور على src/episodeProps.ts");
  process.exit(1);
}

const rawTs = fs.readFileSync(propsPath, "utf8");
const textMatches = [...rawTs.matchAll(/text:\s*"([^"]+)"/g)].map((m) =>
  m[1].trim()
);

if (textMatches.length === 0) {
  console.error("لم يتم العثور على أي نصوص داخل cues في src/episodeProps.ts");
  process.exit(1);
}

const fullScript = textMatches.join(" ").replace(/\s+/g, " ").trim();
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(tempTxt, fullScript, "utf8");

// xtts = صوت نجدي من مقطع مرجعي | edge = صوت ماجد
const engine = process.env.TTS_ENGINE || "xtts";
let sourceAudio;

if (engine === "xtts") {
  const ref = process.env.TTS_REF || path.join(publicDir, "najdi_ref.wav");
  if (!fs.existsSync(ref)) {
    console.error("ضع المقطع المرجعي في public/najdi_ref.wav");
    process.exit(1);
  }
  execFileSync(
    process.env.PYTHON || "python3",
    [path.join(repoRoot, "scripts", "xtts_speak.py"), tempTxt, ref, tempWav],
    { stdio: "inherit" }
  );
  sourceAudio = tempWav;
} else {
  const voice = process.env.TTS_VOICE || "ar-SA-MajedNeural";
  const rate = process.env.TTS_RATE || "+12%";
  const pitch = process.env.TTS_PITCH || "-2Hz";
  execFileSync(
    "edge-tts",
    [
      "--voice",
      voice,
      `--rate=${rate}`,
      `--pitch=${pitch}`,
      "--file",
      tempTxt,
      "--write-media",
      tempMp3,
    ],
    { stdio: "inherit" }
  );
  sourceAudio = tempMp3;
}

execFileSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    sourceAudio,
    "-af",
    "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,loudnorm=I=-16:TP=-1.5:LRA=11",
    "-ar",
    "44100",
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    outputWav,
  ],
  { stdio: "inherit" }
);

for (const f of [tempMp3, tempWav, tempTxt]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

const durationRaw = execFileSync(
  "ffprobe",
  [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    outputWav,
  ],
  { encoding: "utf8" }
).trim();

const durationSec = Number(parseFloat(durationRaw).toFixed(2));
const stats = fs.statSync(outputWav);
console.log(
  `تم توليد ${outputWav} بنجاح (${(stats.size / 1024 / 1024).toFixed(2)} MB) — المدة الفعلية: ${durationSec} ثانية`
);
