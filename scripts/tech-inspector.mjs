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

export async function exchangeAuthCodeForTokens(authCode, customClientId) {
  ensureDir(OUT_DIR);
  const code = String(authCode || "").trim();
  const clientId = String(
    customClientId ||
      process.env.YT_CLIENT_ID ||
      "735674290607-85p4u1gfdbndrf5tu8kt5asfs0f7uohc.apps.googleusercontent.com"
  ).trim();
  const clientSecret = String(process.env.YT_CLIENT_SECRET || "").trim();

  if (!code) {
    throw new Error("لم يتم تمرير رمز التفويض (authCode) لاستبداله.");
  }

  const params = new URLSearchParams({
    code,
    client_id: clientId,
    redirect_uri: "https://developers.google.com/oauthplayground",
    grant_type: "authorization_code",
  });

  if (clientSecret) {
    params.set("client_secret", clientSecret);
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });

  const data = await res.json();
  if (!res.ok || data.error) {
    const errMsg = data?.error_description || data?.error || `HTTP ${res.status}`;
    throw new Error(`فشل استبدال رمز التفويض: ${errMsg}`);
  }

  const tokenSummary = {
    exchangedAt: new Date().toISOString(),
    hasAccessToken: Boolean(data.access_token),
    hasRefreshToken: Boolean(data.refresh_token),
    refreshToken: data.refresh_token || "",
    expiresIn: data.expires_in || null,
    scope: data.scope || "",
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "oauth-token-result.json"),
    JSON.stringify(tokenSummary, null, 2),
    "utf8"
  );

  console.log("🛠️ [الفاحص التقني] تم استبدال رمز التفويض بنجاح.");
  if (data.refresh_token) {
    console.log("🔑 انسخ قيمة YT_REFRESH_TOKEN التالية وضعها في GitHub Secrets:");
    console.log(data.refresh_token);
  } else {
    console.log(
      "⚠️ لم يُرجع Google حقل refresh_token؛ تأكد أن التفويض تم مع access_type=offline وprompt=consent أو أعد التفويض لحساب القناة."
    );
  }

  return tokenSummary;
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
    "أنت الفاحص التقني بصلاحية التدخل المباشر لمشروع إنتاج فيديوهات يوتيوب عبر GitHub Actions وRemotion وNode.js وFFmpeg.",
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

export async function interveneOnFailure(issueText) {
  ensureDir(OUT_DIR);
  healMediaAssets();
  const keyCheck = await verifyGeminiKey();
  const problem =
    String(issueText || "").trim() ||
    "تعذر إتمام مصادقة أو رفع الفيديو على يوتيوب بسبب إعدادات OAuth أو تعليق OAuth Playground.";

  const diag = await diagnoseWithGemini(problem, {
    authority: "full_inspector_intervention",
    geminiKeyStatus: keyCheck,
    hasClientId: Boolean((process.env.YT_CLIENT_ID || "").trim()),
    hasRefreshToken: Boolean((process.env.YT_REFRESH_TOKEN || "").trim()),
  });

  const interventionReport = {
    intervenedAt: new Date().toISOString(),
    authorityGranted: true,
    geminiKeyStatus: keyCheck,
    issue: problem,
    diagnosis: diag.diagnosis,
    nextAction:
      "مرّر رمز التفويض (authCode) إلى الأمر exchange-code لاستخراج refresh_token مباشرة، ثم ضعه في YT_REFRESH_TOKEN وأعد تشغيل الرفع.",
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "inspector-intervention.json"),
    JSON.stringify(interventionReport, null, 2),
    "utf8"
  );

  console.log("🛡️ [الفاحص التقني بصلاحية التدخل] تم فحص الملفات وتجهيز خطة المعالجة المباشرة.");
  console.log(diag.diagnosis);
  return interventionReport;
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
} else if (mode === "exchange-code") {
  const codeArg = process.argv[3] || "";
  const clientIdArg = process.argv[4] || "";
  exchangeAuthCodeForTokens(codeArg, clientIdArg).catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  });
} else if (mode === "intervene") {
  const issueArg = process.argv.slice(3).join(" ");
  interveneOnFailure(issueArg);
}
