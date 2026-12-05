import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const OUT_DIR = path.join(ROOT_DIR, "out");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function createFallbackAudio(wavPath) {
  try {
    execSync(
      `ffmpeg -f lavfi -i anullsrc=r=44100:cl=mono -t 10 -q:a 9 -acodec pcm_s16le "${wavPath}" -y`,
      { stdio: "ignore" }
    );
    return fs.existsSync(wavPath) && fs.statSync(wavPath).size > 0;
  } catch {
    return false;
  }
}

export function healMediaAssets() {
  ensureDir(PUBLIC_DIR);
  ensureDir(OUT_DIR);

  const actions = [];
  const wavPath = path.join(PUBLIC_DIR, "speech.wav");
  const timingPath = path.join(PUBLIC_DIR, "speech-timing.json");

  const wavExists = fs.existsSync(wavPath) && fs.statSync(wavPath).size > 44;
  if (!wavExists) {
    const created = createFallbackAudio(wavPath);
    actions.push(
      created
        ? "تم إنشاء ملف صوتي احتياطي صالح في public/speech.wav لتجنب خطأ 404."
        : "تعذر إنشاء ملف صوتي احتياطي تلقائياً."
    );
  } else {
    actions.push("ملف public/speech.wav موجود وسليم.");
  }

  let timingValid = false;
  if (fs.existsSync(timingPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(timingPath, "utf8"));
      if (parsed && typeof parsed === "object") {
        timingValid = true;
      }
    } catch {
      timingValid = false;
    }
  }

  if (!timingValid) {
    const fallbackTiming = {
      durationInSeconds: 10,
      words: [],
      segments: [],
      healedBy: "tech-inspector",
    };
    fs.writeFileSync(timingPath, JSON.stringify(fallbackTiming, null, 2), "utf8");
    actions.push("تم إنشاء ملف توقيت احتياطي صالح في public/speech-timing.json.");
  } else {
    actions.push("ملف public/speech-timing.json موجود وصالح.");
  }

  return {
    ok: true,
    actions,
  };
}

export async function diagnoseWithGemini(errorText, contextInfo = {}) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  ensureDir(OUT_DIR);

  const baseReport = {
    timestamp: new Date().toISOString(),
    errorSummary: String(errorText || "لم يتم تمرير نص خطأ").slice(0, 4000),
    context: contextInfo,
    usedGemini: false,
    diagnosis: "",
    fixSteps: [],
    suggestedCode: "",
  };

  if (!apiKey) {
    baseReport.diagnosis =
      "لم يتم العثور على GEMINI_API_KEY في متغيرات البيئة. تم تنفيذ الفحص المحلي فقط.";
    baseReport.fixSteps = [
      "أضف GEMINI_API_KEY من Google AI Studio داخل GitHub Secrets.",
      "مرّر المفتاح إلى الخطوة أو السكربت في ملف workflow.",
    ];
    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.json"),
      JSON.stringify(baseReport, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.txt"),
      `${baseReport.diagnosis}\n- ${baseReport.fixSteps.join("\n- ")}\n`,
      "utf8"
    );
    return baseReport;
  }

  const prompt = [
    "أنت الفاحص التقني لمشروع إنتاج فيديوهات يوتيوب عبر GitHub Actions وRemotion وNode.js وFFmpeg.",
    "المستخدم يعمل من الجوال ويفضل حلولاً مباشرة وكوداً كاملاً جاهزاً للنسخ واللصق.",
    "حلّل الخطأ التالي بدقة، واذكر السبب المباشر، وخطوات الإصلاح العملية، وأي كود كامل مقترح إن لزم.",
    "",
    "معلومات السياق:",
    JSON.stringify(contextInfo, null, 2),
    "",
    "نص الخطأ أو السجل:",
    String(errorText || ""),
  ].join("\n");

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    encodeURIComponent(apiKey);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || `HTTP ${response.status}`);
    }

    const textOutput =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || "")
        .join("\n")
        .trim() || "لم يرجع Gemini نصاً تشخيصياً.";

    baseReport.usedGemini = true;
    baseReport.diagnosis = textOutput;

    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.json"),
      JSON.stringify(baseReport, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.txt"),
      `=== تقرير الفاحص التقني (Gemini) ===\nالتاريخ: ${baseReport.timestamp}\n\n${textOutput}\n`,
      "utf8"
    );

    return baseReport;
  } catch (err) {
    baseReport.diagnosis = `فشل الاتصال بـ Gemini API: ${err.message}`;
    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.json"),
      JSON.stringify(baseReport, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      path.join(OUT_DIR, "inspector-report.txt"),
      `${baseReport.diagnosis}\n`,
      "utf8"
    );
    return baseReport;
  }
}

// تشغيل مباشر من سطر الأوامر:
// node scripts/tech-inspector.mjs heal
// node scripts/tech-inspector.mjs diagnose "رسالة الخطأ"
const mode = process.argv[2] || "heal";
if (mode === "heal") {
  const res = healMediaAssets();
  console.log(JSON.stringify(res, null, 2));
} else if (mode === "diagnose") {
  const errArg = process.argv.slice(3).join(" ");
  diagnoseWithGemini(errArg).then((res) => {
    console.log(res.diagnosis);
  });
}
