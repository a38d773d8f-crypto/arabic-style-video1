import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const repoRoot = process.cwd();
const propsPath = path.join(repoRoot, "src", "episodeProps.ts");
const publicDir = path.join(repoRoot, "public");
const tempMp3 = path.join(publicDir, "_tts_temp.mp3");
const tempWav = path.join(publicDir, "_tts_temp.wav");
const tempTxt = path.join(publicDir, "_tts_text.txt");
const outputWav = path.join(publicDir, "speech.wav");
const timingJson = path.join(publicDir, "speech-timing.json");

const fallbackStory = [
  "هل ضاقت بك الدنيا يومًا وظننت أنه لا مخرج؟",
  "في هذه اللحظات تشتد المواقف ويبدو الطريق مسدودًا من كل جهة.",
  "ولكن القلب المؤمن لا ييأس؛ يلجأ إلى الله بالدعاء وحسن الظن به سبحانه.",
  "فيأتي الفرج من حيث لا تحتسب. اكتب الحمد لله إن أراح هذا قلبك.",
].join(" ");

function cleanupTempFiles() {
  for (const f of [tempMp3, tempWav, tempTxt]) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // تجاهل أخطاء حذف الملفات المؤقتة
    }
  }
}

function writeFallbackSpeech(cueTexts, reasonText) {
  console.warn(`تنبيه مولد الصوت: ${reasonText} — سيتم إنشاء مسار صوتي احتياطي صالح.`);
  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=mono",
        "-t",
        "12",
        "-q:a",
        "9",
        "-acodec",
        "pcm_s16le",
        outputWav,
      ],
      { stdio: "inherit" }
    );
  } catch {
    const sampleRate = 44100;
    const seconds = 12;
    const numSamples = sampleRate * seconds;
    const dataSize = numSamples * 2;
    const buffer = Buffer.alloc(44 + dataSize);
    buffer.write("RIFF", 0);
    buffer.writeUInt32LE(36 + dataSize, 4);
    buffer.write("WAVE", 8);
    buffer.write("fmt ", 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(sampleRate * 2, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write("data", 36);
    buffer.writeUInt32LE(dataSize, 40);
    fs.writeFileSync(outputWav, buffer);
  }

  const fps = 30;
  const durationSec = 12;
  const totalFrames = durationSec * fps;
  const count = Math.max(1, cueTexts.length);
  const baseFrames = Math.floor(totalFrames / count);

  let cursor = 0;
  const cuesTiming = Array.from({ length: count }, (_, idx) => {
    const isLast = idx === count - 1;
    const frames = isLast ? Math.max(20, totalFrames - cursor) : Math.max(20, baseFrames);
    const startFrame = cursor;
    const endFrame = startFrame + frames;
    cursor = endFrame;
    return {
      index: idx,
      startFrame,
      endFrame,
      durationInFrames: frames,
    };
  });

  fs.writeFileSync(
    timingJson,
    JSON.stringify(
      {
        durationSec,
        fps,
        totalFrames,
        cuesTiming,
        fallbackUsed: true,
        reason: reasonText,
      },
      null,
      2
    ),
    "utf8"
  );
  cleanupTempFiles();
}

let fullScript = fallbackStory;
let cueTexts = [];

if (fs.existsSync(propsPath)) {
  const rawTs = fs.readFileSync(propsPath, "utf8");
  const textMatches = [...rawTs.matchAll(/text:\s*"([^"]+)"/g)].map((m) =>
    m[1].trim()
  );
  if (textMatches.length > 0) {
    cueTexts = textMatches;
    fullScript = textMatches.join(" ");
  } else {
    console.warn(
      "تنبيه: لم يتم العثور على text في cues داخل src/episodeProps.ts، سيتم استخدام نص القصة الافتراضي."
    );
  }
} else {
  console.warn(
    "تنبيه: لم يتم العثور على src/episodeProps.ts، سيتم استخدام نص القصة الافتراضي."
  );
}

fullScript = fullScript.replace(/\s+/g, " ").trim();
fs.mkdirSync(publicDir, { recursive: true });
// لا نعتمد أبداً على ملفات صوت أو توقيت قديمة من تشغيلة سابقة
for (const f of [outputWav, timingJson]) {
  try {
    fs.rmSync(f, { force: true });
  } catch {
    // تجاهل
  }
}
fs.writeFileSync(tempTxt, fullScript, "utf8");

const requestedEngine = (process.env.TTS_ENGINE || "xtts").trim().toLowerCase();
const ref = process.env.TTS_REF || path.join(publicDir, "najdi_ref.wav");
let sourceAudio = null;

function tryRunXtts() {
  if (!fs.existsSync(ref)) {
    throw new Error("ملف المرجع الصوتي public/najdi_ref.wav غير موجود");
  }
  execFileSync(
    process.env.PYTHON || "python3",
    [path.join(repoRoot, "scripts", "xtts_speak.py"), tempTxt, ref, tempWav],
    { stdio: "inherit" }
  );
  if (!fs.existsSync(tempWav) || fs.statSync(tempWav).size === 0) {
    throw new Error("لم ينتج xtts ملف صوتي صالح");
  }
  return tempWav;
}

function tryRunEdgeTts() {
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
  if (!fs.existsSync(tempMp3) || fs.statSync(tempMp3).size === 0) {
    throw new Error("لم ينتج edge-tts ملف صوتي صالح");
  }
  return tempMp3;
}

try {
  if (requestedEngine === "xtts") {
    try {
      sourceAudio = tryRunXtts();
    } catch (xttsErr) {
      console.warn(`تعذر تشغيل xtts (${xttsErr.message})، التحويل إلى edge-tts...`);
      sourceAudio = tryRunEdgeTts();
    }
  } else {
    try {
      sourceAudio = tryRunEdgeTts();
    } catch (edgeErr) {
      console.warn(`تعذر تشغيل edge-tts (${edgeErr.message})، محاولة xtts...`);
      sourceAudio = tryRunXtts();
    }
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

  cleanupTempFiles();

  // الصوت المولَّد يجب أن يكون مسموعاً، وإلا فالتوليد فاشل
  const vol = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", outputWav, "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const maxDb = parseFloat(((vol.stderr || "").match(/max_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  if (Number.isNaN(maxDb) || maxDb < -45) {
    throw new Error(
      Number.isNaN(maxDb)
        ? "الصوت المولَّد فارغ أو صامت تماماً"
        : `الصوت المولَّد صامت (أعلى مستوى ${maxDb} dB)`
    );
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

  const durationSec = Math.max(1, Number(parseFloat(durationRaw || "10").toFixed(2)));
  const fps = 30;
  const totalFrames = Math.max(30, Math.ceil(durationSec * fps) + 15);

  const weights =
    cueTexts.length > 0
      ? cueTexts.map((t) => Math.max(8, t.replace(/\s+/g, "").length))
      : [1];
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;

  let frameCursor = 0;
  const cuesTiming = weights.map((w, idx) => {
    const isLast = idx === weights.length - 1;
    const frames = isLast
      ? Math.max(20, totalFrames - frameCursor)
      : Math.max(20, Math.round((w / weightSum) * totalFrames));
    const startFrame = frameCursor;
    const endFrame = startFrame + frames;
    frameCursor = endFrame;
    return {
      index: idx,
      startFrame,
      endFrame,
      durationInFrames: frames,
    };
  });

  fs.writeFileSync(
    timingJson,
    JSON.stringify(
      {
        durationSec,
        fps,
        totalFrames,
        cuesTiming,
        fallbackUsed: false,
      },
      null,
      2
    ),
    "utf8"
  );

  const stats = fs.statSync(outputWav);
  console.log(
    `تم توليد ${outputWav} بنجاح (${(stats.size / 1024 / 1024).toFixed(2)} MB) — المدة الفعلية: ${durationSec} ثانية (${totalFrames} إطار)`
  );
} catch (err) {
  if (process.env.ALLOW_SILENT_FALLBACK === "1") {
    // وضع المعاينة فقط: مسار صامت صريح (لا يُستخدم في الإنتاج)
    writeFallbackSpeech(cueTexts, err.message);
    const stats = fs.statSync(outputWav);
    console.log(
      `تم تجهيز ${outputWav} الاحتياطي (${(stats.size / 1024 / 1024).toFixed(2)} MB) — صامت، للمعاينة فقط.`
    );
  } else {
    cleanupTempFiles();
    for (const f of [outputWav, timingJson]) {
      try {
        fs.rmSync(f, { force: true });
      } catch {
        // تجاهل
      }
    }
    console.error("❌ مولد الصوت: فشل توليد صوت حقيقي ولن يُنشأ بديل صامت.");
    console.error(`   السبب: ${err.message}`);
    console.error(
      "   تأكد من تثبيت xtts مع public/najdi_ref.wav، أو edge-tts (pip install edge-tts) في خطوات الـ workflow."
    );
    process.exit(1);
  }
}
