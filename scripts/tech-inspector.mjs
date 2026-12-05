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

function extractSuggestedCode(textOutput) {
  const codeBlockMatch = String(textOutput || "").match(/```[\w-]*\n([\s\S]*?)```/);
  return codeBlockMatch ? codeBlockMatch[1].trim() : "";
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

export async function verifyGeminiKey() {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      status: "missing_key",
      message: "مفتاح GEMINI_API_KEY غير موجود في متغيرات البيئة.",
    };
  }

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
    encodeURIComponent(apiKey);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: "رد بكلمة واحدة فقط: READY إذا كان المفتاح يعمل." },
            ],
          },
        ],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return {
        ok: false,
        status: `http_${response.status}`,
        message: data?.error?.message || `فشل التحقق من المفتاح (HTTP ${response.status})`,
      };
    }

    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || "")
        .join(" ")
        .trim() || "READY";

    return {
      ok: true,
      status: "active",
      model: "models/gemini-3.5-flash-lite",
      reply,
      message: "مفتاح Google AI Studio (GEMINI_API_KEY) يعمل بنجاح.",
    };
  } catch (err) {
    return {
      ok: false,
      status: "network_error",
      message: `تعذر الوصول إلى Google AI Studio: ${err.message}`,
    };
  }
}

export async function diagnoseWithGemini(errorText, contextInfo = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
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
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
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
    baseReport.suggestedCode = extractSuggestedCode(textOutput);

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

export async function createUserOfficeAndHandover(issueText) {
  ensureDir(OUT_DIR);
  const keyCheck = await verifyGeminiKey();
  const problemSummary =
    String(issueText || "").trim() ||
    "تعذر تجديد access_token لرفع الفيديو خاصاً على يوتيوب بسبب 401 invalid_client (The OAuth client was not found).";

  const geminiDiag = await diagnoseWithGemini(problemSummary, {
    ownerOffice: "مكتب المستخدم الخاص",
    geminiKeyStatus: keyCheck,
  });

  const options = [
    {
      id: "option-1",
      title: "الخيار 1: توحيد عميل OAuth داخل Google Cloud وتحديث الأسرار",
      details:
        "إنشاء OAuth Client ID جديد وصحيح في نفس مشروع Google Cloud مع تفعيل YouTube Data API v3، ثم استخراج Refresh Token جديد لنفس القناة وتحديث YT_CLIENT_ID وYT_CLIENT_SECRET وYT_REFRESH_TOKEN في GitHub Secrets.",
    },
    {
      id: "option-2",
      title: "الخيار 2: جعل الرفع الخاص اختيارياً/غير معطّل للمسار مؤقتاً",
      details:
        "حفظ الفيديو out/output.mp4 وتقرير النشر في Artifacts وإنهاء المسار بنجاح حتى يتم تجهيز مفاتيح OAuth دون إيقاف خط الإنتاج.",
    },
  ];

  const officePayload = {
    createdAt: new Date().toISOString(),
    officeName: "مكتب المستخدم الخاص — حكايا الإيمان",
    preparedBy: "الفاحص التقني",
    handedOverTo: "المدير التنفيذي",
    geminiKeyCheck: keyCheck,
    problemReport: {
      summary: problemSummary,
      aiDiagnosis: geminiDiag.diagnosis,
    },
    solutionOptions: options,
    directorDiscussionPrompt:
      "أهلاً بك داخل مكتبك الخاص. التقرير وصلني من الفاحص التقني: الفيديو جاهز والمفتاح تم فحصه، والعائق الوحيد هو تطابق بيانات OAuth لرفع يوتيوب. أي خيار نعتمد الآن؟",
  };

  const officeJsonPath = path.join(OUT_DIR, "my-office.json");
  const officeMdPath = path.join(OUT_DIR, "my-office.md");

  fs.writeFileSync(officeJsonPath, JSON.stringify(officePayload, null, 2), "utf8");

  const mdLines = [
    "# مكتب المستخدم الخاص — حكايا الإيمان",
    "",
    `- **تاريخ الإنشاء:** ${officePayload.createdAt}`,
    `- **معد التقرير:** ${officePayload.preparedBy}`,
    `- **المستلم:** ${officePayload.handedOverTo}`,
    `- **حالة مفتاح Google AI Studio:** ${keyCheck.message}`,
    "",
    "## 1. تقرير المشكلة من الفاحص التقني",
    problemSummary,
    "",
    "### تشخيص إضافي",
    geminiDiag.diagnosis,
    "",
    "## 2. خيارات الحل المقدمة للمدير التنفيذي",
    ...options.map((o) => `- **${o.title}:** ${o.details}`),
    "",
    "## 3. نقاش المدير التنفيذي داخل مكتبك",
    `> ${officePayload.directorDiscussionPrompt}`,
  ];

  fs.writeFileSync(officeMdPath, mdLines.join("\n"), "utf8");

  console.log("🏢 [الفاحص التقني] تم إنشاء مكتبك الخاص: out/my-office.md و out/my-office.json");
  console.log(`🔑 فحص مفتاح Google AI Studio: ${keyCheck.message}`);
  console.log("📨 [الفاحص التقني -> المدير التنفيذي] تم تسليم تقرير المشكلة وخيارات الحل.");
  console.log("👔 [المدير التنفيذي داخل مكتبك]: " + officePayload.directorDiscussionPrompt);

  return officePayload;
}

const mode = process.argv[2] || "heal";
if (mode === "heal") {
  const res = healMediaAssets();
  console.log(JSON.stringify(res, null, 2));
} else if (mode === "check-key") {
  verifyGeminiKey().then((res) => {
    console.log(JSON.stringify(res, null, 2));
  });
} else if (mode === "diagnose") {
  const errArg = process.argv.slice(3).join(" ");
  diagnoseWithGemini(errArg).then((res) => {
    console.log(res.diagnosis);
  });
} else if (mode === "office") {
  const issueArg = process.argv.slice(3).join(" ");
  createUserOfficeAndHandover(issueArg);
}
