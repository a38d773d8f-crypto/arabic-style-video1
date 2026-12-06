import fs from "node:fs";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const OUT_DIR = path.join(ROOT_DIR, "out");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function maskValue(val) {
  // لا يُعرض أي جزء من السر إطلاقاً (سجلات المستودعات العامة مرئية للجميع).
  const s = String(val || "").trim();
  if (!s) return "(غير مضبوط)";
  return `●●●● (موجود، الطول: ${s.length})`;
}

function getRepoInfo() {
  const envRepo = String(process.env.GITHUB_REPOSITORY || "").trim();
  if (envRepo.includes("/")) {
    const [owner, repo] = envRepo.split("/");
    return { owner, repo };
  }
  try {
    const remoteUrl = execSync("git remote get-url origin", { encoding: "utf8" }).trim();
    const match = remoteUrl.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/i);
    if (match) {
      return { owner: match[1], repo: match[2] };
    }
  } catch {
    // تجاهل في حال عدم توفر git remote
  }
  return { owner: "", repo: "" };
}

function getSecretAdminToken() {
  return String(
    process.env.GH_SECRETS_TOKEN ||
      process.env.REPO_ADMIN_TOKEN ||
      process.env.GH_TOKEN ||
      ""
  ).trim();
}

async function upsertGitHubSecret(secretName, secretValue) {
  const cleanName = String(secretName || "").trim();
  const cleanValue = String(secretValue || "").trim();
  const token = getSecretAdminToken();
  const { owner, repo } = getRepoInfo();

  if (!cleanName || !cleanValue) {
    return {
      secretName: cleanName,
      updated: false,
      reason: "قيمة السر فارغة أو الاسم غير محدد.",
    };
  }

  if (!token) {
    return {
      secretName: cleanName,
      updated: false,
      reason:
        "لا يوجد توكين بصلاحية تعديل الأسرار (GH_SECRETS_TOKEN أو REPO_ADMIN_TOKEN) في البيئة؛ يجب تحديثه يدوياً من GitHub Secrets.",
    };
  }

  if (!owner || !repo) {
    return {
      secretName: cleanName,
      updated: false,
      reason: "تعذر تحديد اسم المالك والمستودع (owner/repo).",
    };
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "hikaya-tech-inspector",
  };

  const keyRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/secrets/public-key`,
    { headers }
  );
  const keyData = await keyRes.json();

  if (!keyRes.ok || !keyData?.key || !keyData?.key_id) {
    return {
      secretName: cleanName,
      updated: false,
      reason: `تعذر جلب المفتاح العام للأسرار من GitHub API (HTTP ${keyRes.status}): ${
        keyData?.message || "تحقق من صلاحية secrets:write"
      }`,
    };
  }

  let encryptedBase64 = "";
  try {
    const sodiumMod = await import("sodium-native");
    const sodium = sodiumMod.default || sodiumMod;
    const keyBuf = Buffer.from(keyData.key, "base64");
    const msgBuf = Buffer.from(cleanValue, "utf8");
    const cipherBuf = Buffer.alloc(msgBuf.length + sodium.crypto_box_SEALBYTES);
    sodium.crypto_box_seal(cipherBuf, msgBuf, keyBuf);
    encryptedBase64 = cipherBuf.toString("base64");
  } catch {
    return {
      secretName: cleanName,
      updated: false,
      reason:
        "يتطلب التشفير الآمن لـ GitHub Secrets حزمة sodium-native أو تحديث القيمة مباشرة في GitHub Secrets.",
    };
  }

  const putRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/secrets/${encodeURIComponent(cleanName)}`,
    {
      method: "PUT",
      headers,
      body: JSON.stringify({
        encrypted_value: encryptedBase64,
        key_id: keyData.key_id,
      }),
    }
  );

  if (putRes.status === 201 || putRes.status === 204) {
    return {
      secretName: cleanName,
      updated: true,
      reason: "تم تحديث السر في GitHub Actions Secrets بنجاح.",
    };
  }

  let errBody = "";
  try {
    errBody = JSON.stringify(await putRes.json());
  } catch {
    errBody = `HTTP ${putRes.status}`;
  }

  return {
    secretName: cleanName,
    updated: false,
    reason: `فشل تحديث السر عبر GitHub API (${putRes.status}): ${errBody}`,
  };
}

export async function auditAndSyncSecrets(overrides = {}) {
  ensureDir(OUT_DIR);

  const clientId = String(
    overrides.YT_CLIENT_ID ?? process.env.YT_CLIENT_ID ?? ""
  ).trim();
  const clientSecret = String(
    overrides.YT_CLIENT_SECRET ?? process.env.YT_CLIENT_SECRET ?? ""
  ).trim();
  const refreshToken = String(
    overrides.YT_REFRESH_TOKEN ?? process.env.YT_REFRESH_TOKEN ?? ""
  ).trim();
  const geminiKey = String(
    overrides.GEMINI_API_KEY ??
      process.env.GEMINI_API_KEY ??
      process.env.GOOGLE_API_KEY ??
      ""
  ).trim();

  const candidates = [
    ["YT_CLIENT_ID", clientId],
    ["YT_CLIENT_SECRET", clientSecret],
    ["YT_REFRESH_TOKEN", refreshToken],
    ["GEMINI_API_KEY", geminiKey],
  ];

  const results = [];
  for (const [name, val] of candidates) {
    if (overrides[name] !== undefined && String(overrides[name]).trim()) {
      const syncRes = await upsertGitHubSecret(name, overrides[name]);
      results.push({
        name,
        presentInEnv: Boolean(val),
        masked: maskValue(val),
        syncAttempted: true,
        updatedInGitHub: syncRes.updated,
        details: syncRes.reason,
      });
    } else {
      results.push({
        name,
        presentInEnv: Boolean(val),
        masked: maskValue(val),
        syncAttempted: false,
        updatedInGitHub: false,
        details: val
          ? "موجود في بيئة التشغيل الحالية."
          : "غير مضبوط في بيئة التشغيل الحالية.",
      });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    inspector: "tech-inspector (secrets-authority)",
    hasSecretAdminToken: Boolean(getSecretAdminToken()),
    secrets: results,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "secrets-audit-report.json"),
    JSON.stringify(report, null, 2),
    "utf8"
  );

  const mdLines = [
    "# تقرير الفاحص التقني — حالة الأسرار وصلاحية التعديل",
    "",
    `- **تاريخ التقرير:** ${report.generatedAt}`,
    `- **توفر توكين صلاحية تعديل الأسرار (GH_SECRETS_TOKEN / REPO_ADMIN_TOKEN):** ${
      report.hasSecretAdminToken ? "نعم" : "لا"
    }`,
    "",
    "| اسم السر | الحالة في البيئة | المعاينة الآمنة | نتيجة التعديل |",
    "| :--- | :--- | :--- | :--- |",
    ...results.map(
      (r) =>
        `| \`${r.name}\` | ${r.presentInEnv ? "موجود" : "مفقود"} | ${r.masked} | ${
          r.updatedInGitHub ? "تم التحديث" : r.details
        } |`
    ),
    "",
  ];

  const mdText = mdLines.join("\n");
  fs.writeFileSync(path.join(OUT_DIR, "secrets-audit-report.md"), mdText, "utf8");
  console.log(mdText);

  return report;
}

function measureAudio(wavPath) {
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", wavPath, "-af", "volumedetect", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const text = r.stderr || "";
  const mean = parseFloat((text.match(/mean_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  const max = parseFloat((text.match(/max_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  return { mean, max };
}

// يفحص ملفات الصوت والتوقيت ولا يصنع بدائل صامتة أبداً.
// ok=false تعني أن هناك مشكلة حقيقية يجب أن توقف خط الإنتاج.
export function healMediaAssets() {
  ensureDir(PUBLIC_DIR);
  ensureDir(OUT_DIR);

  const actions = [];
  const problems = [];
  const wavPath = path.join(PUBLIC_DIR, "speech.wav");
  const timingPath = path.join(PUBLIC_DIR, "speech-timing.json");

  if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size <= 44) {
    problems.push("ملف الصوت public/speech.wav غير موجود أو فارغ (لن يُنشأ بديل صامت).");
  } else {
    const { mean, max } = measureAudio(wavPath);
    if (Number.isNaN(max) || max < -45) {
      problems.push("ملف الصوت public/speech.wav صامت (لا يحتوي كلاماً مسموعاً).");
    } else {
      actions.push(`ملف الصوت موجود ومسموع (المتوسط ${mean} dB، الأعلى ${max} dB).`);
    }
  }

  if (!fs.existsSync(timingPath)) {
    problems.push("ملف التوقيت public/speech-timing.json غير موجود.");
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(timingPath, "utf8"));
      if (parsed && parsed.fallbackUsed) {
        problems.push("ملف التوقيت احتياطي (fallbackUsed) وليس من صوت حقيقي.");
      } else {
        actions.push("ملف التوقيت موجود وحقيقي.");
      }
    } catch {
      problems.push("ملف التوقيت تالف (JSON غير صالح).");
    }
  }

  problems.forEach((p) => console.warn("⛔ [الفاحص التقني] " + p));
  return { ok: problems.length === 0, actions, problems };
}

// ═════════════════════════════════════════════════════════════
//  الإصلاح الذاتي: قائمة بيضاء ثابتة فقط. لا يُنفَّذ أي أمر من اقتراح Gemini أبداً.
// ═════════════════════════════════════════════════════════════
const sh = {
  run: (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts }),
};
export const __test = { sh };

const SECRET_ENV_NAMES = [
  "GEMINI_API_KEY", "GOOGLE_API_KEY", "YT_API_KEY",
  "YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN",
];

export function scrub(text) {
  let s = String(text ?? "");
  for (const k of SECRET_ENV_NAMES) {
    const v = String(process.env[k] || "").trim();
    if (v.length >= 6) s = s.split(v).join("●●●●");
  }
  return s;
}

function commandExists(name) {
  const r = sh.run("which", [name]);
  return r.status === 0 && Boolean(String(r.stdout || "").trim());
}

function addPythonUserBinToPath() {
  const r = sh.run("python3", ["-m", "site", "--user-base"]);
  const base = String(r.stdout || "").trim();
  if (r.status === 0 && base) {
    const bin = path.join(base, "bin");
    const parts = String(process.env.PATH || "").split(path.delimiter);
    if (!parts.includes(bin)) process.env.PATH = `${bin}${path.delimiter}${process.env.PATH || ""}`;
  }
}

function pipInstall(pkg) {
  const base = ["-m", "pip", "install", "--quiet", "--disable-pip-version-check"];
  let r = sh.run("python3", [...base, pkg]);
  if (r.status !== 0 && /externally-managed/i.test(`${r.stderr || ""}${r.stdout || ""}`)) {
    r = sh.run("python3", [...base, "--break-system-packages", pkg]);
  }
  return r.status === 0;
}

function installEdgeTts() {
  if (commandExists("edge-tts")) return { ok: true, changed: false, note: "edge-tts موجود." };
  const installed = pipInstall("edge-tts");
  addPythonUserBinToPath();
  if (installed && commandExists("edge-tts")) {
    return { ok: true, changed: true, note: "ثُبّت edge-tts (محرك الصوت الاحتياطي)." };
  }
  return {
    ok: false,
    changed: false,
    note: "تعذر تثبيت edge-tts (تحقق من اتصال المشغّل بالإنترنت أو من pip).",
  };
}

function installFfmpeg() {
  if (commandExists("ffmpeg") && commandExists("ffprobe")) {
    return { ok: true, changed: false, note: "ffmpeg موجود." };
  }
  const useSudo = commandExists("sudo");
  if (!useSudo && !commandExists("apt-get")) {
    return { ok: false, changed: false, note: "ffmpeg غير مثبّت ولا يمكن تثبيته تلقائياً هنا." };
  }
  const apt = (args) =>
    useSudo ? sh.run("sudo", ["-n", "apt-get", ...args]) : sh.run("apt-get", args);
  apt(["update", "-y"]);
  const r = apt(["install", "-y", "ffmpeg"]);
  if (r.status === 0 && commandExists("ffmpeg")) {
    return { ok: true, changed: true, note: "ثُبّت ffmpeg." };
  }
  return { ok: false, changed: false, note: "تعذر تثبيت ffmpeg تلقائياً." };
}

// فحص استباقي قبل التشغيل: يجهّز الأدوات الناقصة بدل انتظار الفشل
export function preflight() {
  ensureDir(PUBLIC_DIR);
  ensureDir(OUT_DIR);
  const actions = [];
  const problems = [];

  const ff = installFfmpeg();
  if (!ff.ok) problems.push(ff.note);
  else if (ff.changed) actions.push(ff.note);

  const hasXtts = sh.run("python3", ["-c", "import TTS"]).status === 0;
  const hasEdge = commandExists("edge-tts");
  if (!hasEdge) {
    const e = installEdgeTts();
    if (e.ok) actions.push(e.note);
    else problems.push(e.note);
  }
  const engines = [hasXtts && "XTTS", commandExists("edge-tts") && "edge-tts"].filter(Boolean);
  if (engines.length) actions.push(`محركات الصوت المتاحة: ${engines.join(" + ")}.`);
  else problems.push("لا يوجد أي محرك صوت متاح.");

  problems.forEach((p) => console.warn("⛔ [الفاحص التقني] " + p));
  return { ok: problems.length === 0, actions, problems };
}

// ───────────── اختيار نموذج Gemini المتاح ─────────────
let cachedGeminiModel = null;

export function pickGeminiModel(models, { prefer = "lite" } = {}) {
  // الافتراضي: فئة lite لأنها الأكثر إتاحة في الباقة المجانية للحسابات الجديدة.
  const generative = (models || []).filter((m) =>
    (m.supportedGenerationMethods || []).includes("generateContent")
  );
  const names = generative.map((m) => String(m.name || "").replace(/^models\//, ""));
  let cands = names.filter((n) => /^gemini-[\d.]+-flash(-lite)?$/.test(n));
  if (!cands.length) {
    cands = names.filter(
      (n) => /flash/.test(n) && !/(preview|exp|thinking|image|tts|live|audio|vision)/.test(n)
    );
  }
  if (!cands.length) return null;
  const lite = cands.filter((n) => /lite/.test(n));
  const regular = cands.filter((n) => !/lite/.test(n));
  const pool =
    prefer === "lite" ? (lite.length ? lite : regular) : (regular.length ? regular : lite);
  const ver = (n) => parseFloat((n.match(/gemini-([\d.]+)-/) || [])[1]) || 0;
  pool.sort((a, b) => ver(b) - ver(a));
  return pool[0];
}

export async function resolveGeminiModel({ force = false, prefer = "lite" } = {}) {
  if (!force && process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL;
  if (!force && cachedGeminiModel) return cachedGeminiModel;
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  const fallback = "gemini-flash-latest";
  if (!apiKey) return fallback;
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: { "x-goog-api-key": apiKey },
    });
    const data = await res.json();
    const picked = res.ok ? pickGeminiModel(data.models, { prefer }) : null;
    if (picked) {
      cachedGeminiModel = picked;
      process.env.GEMINI_MODEL = picked;
      console.log(`🔎 [الفاحص التقني] نموذج Gemini المختار: ${picked}`);
      return picked;
    }
  } catch {
    // نستخدم البديل
  }
  return fallback;
}

export async function diagnoseWithGemini(errorText, contextInfo = {}) {
  ensureDir(OUT_DIR);
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  const cleanError = scrub(String(errorText || "لم يتم تمرير نص خطأ")).slice(0, 4000);
  const writeFiles = !contextInfo.skipReportFiles;
  const ctx = { ...contextInfo };
  delete ctx.skipReportFiles;

  const report = {
    timestamp: new Date().toISOString(),
    errorSummary: cleanError,
    context: ctx,
    usedGemini: false,
    diagnosis: "",
    fixSteps: [],
  };

  if (!apiKey) {
    report.diagnosis =
      "تشخيص الفاحص التقني: لا يوجد GEMINI_API_KEY، لذلك لا تشخيص بالذكاء الاصطناعي. راجع رسالة الخطأ في السجل.";
    report.fixSteps = ["أضف GEMINI_API_KEY في GitHub Secrets لتفعيل التشخيص الذكي."];
  } else {
    const prompt =
      "أنت فاحص تقني لخط إنتاج فيديوهات. حلّل الخطأ التالي في 4 أسطر على الأكثر بالعربية: السبب المباشر ثم الحل العملي. " +
      "لا تقترح حذف ملفات ولا أوامر خطرة.\n" +
      `${cleanError}\nالسياق:\n${JSON.stringify(ctx)}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const model = await resolveGeminiModel({ force: attempt === 2 });
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          }
        );
        const data = await response.json();
        if (response.ok) {
          report.usedGemini = true;
          report.diagnosis =
            data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("\n").trim() ||
            "تم إتمام التحليل.";
          break;
        }
        report.diagnosis = `تعذر استدعاء Gemini (${response.status}): ${
          data?.error?.message || "خطأ غير معروف"
        }`;
        if (response.status !== 404) break; // 404 = نموذج متوقف: نعيد الاختيار مرة واحدة
      } catch (err) {
        report.diagnosis = `فشل الاتصال بـ Gemini: ${err.message}`;
        break;
      }
    }
  }

  report.diagnosis = scrub(report.diagnosis);
  if (writeFiles) {
    fs.writeFileSync(path.join(OUT_DIR, "inspector-report.json"), JSON.stringify(report, null, 2), "utf8");
    fs.writeFileSync(path.join(OUT_DIR, "inspector-report.txt"), `${report.diagnosis}\n`, "utf8");
  }
  return report;
}

// ───────────── تصنيف العطل وإصلاحه ─────────────
export function classifyError(errorText, stageId = "") {
  const t = String(errorText || "");
  if (/(no longer available|is not found for API version|models\/[\w.\-]+ (is )?not found)/i.test(t) && /gemini|models\//i.test(t))
    return "gemini_model_gone";
  if (/spawnSync (ffmpeg|ffprobe) ENOENT|(ffmpeg|ffprobe): command not found/i.test(t)) return "ffmpeg_missing";
  if (/spawnSync edge-tts ENOENT|edge-tts: command not found/i.test(t)) return "no_tts_engine";
  if (stageId === "render" && /(speech\.wav|speech-timing\.json)/i.test(t) && /(404|not found|ENOENT)/i.test(t))
    return "render_assets_missing";
  if (stageId === "speech" && /xtts|TTS/.test(t)) return "xtts_failed";
  return "unknown";
}

const KIND_TEXT = {
  gemini_model_gone: "نموذج Gemini المستخدم متوقف عند Google.",
  ffmpeg_missing: "أداة ffmpeg غير مثبّتة على المشغّل.",
  no_tts_engine: "لا يوجد محرك صوت (edge-tts) على المشغّل.",
  render_assets_missing: "الرندر لم يجد ملف الصوت أو التوقيت لأن مرحلة الصوت لم تنجح.",
  xtts_failed: "فشل محرك XTTS (يحتاج مكتبة TTS وملف المرجع الصوتي).",
  unknown: "عطل غير معروف.",
};

export async function healStage({ stageId, agent, step, error }) {
  const text = scrub(error);
  const kind = classifyError(text, stageId);
  const result = {
    stageId, agent, step, kind,
    error: text.slice(0, 600),
    diagnosis: KIND_TEXT[kind],
    actions: [],
    retry: false,
    rerun: null,
    manual: "",
  };

  if (kind === "gemini_model_gone") {
    const model = await resolveGeminiModel({ force: true });
    result.actions.push(`اختير نموذج Gemini صالح: ${model}.`);
    result.retry = true;
  } else if (kind === "ffmpeg_missing") {
    const r = installFfmpeg();
    result.actions.push(r.note);
    result.retry = r.ok;
    if (!r.ok) result.manual = "ثبّت ffmpeg في خطوات الـ workflow (apt-get install ffmpeg).";
  } else if (kind === "no_tts_engine") {
    const r = installEdgeTts();
    result.actions.push(r.note);
    result.retry = r.ok;
    if (!r.ok) result.manual = "أضف pip install edge-tts إلى pipeline.yml.";
  } else if (kind === "render_assets_missing") {
    const media = healMediaAssets();
    if (!media.ok) {
      result.rerun = "speech";
      result.actions.push("سيُعاد توليد الصوت قبل إعادة الرندر.");
    } else {
      result.retry = true;
    }
  } else if (kind === "xtts_failed") {
    const r = installEdgeTts();
    result.actions.push(r.note);
    result.retry = r.ok;
    result.manual = "لتفعيل XTTS ثبّت مكتبة TTS وجهّز public/najdi_ref.wav (موجود في pipeline.yml الجديد).";
  } else {
    const diag = await diagnoseWithGemini(text, { stageId, agent, step, skipReportFiles: true });
    result.diagnosis = diag.diagnosis || result.diagnosis;
    result.manual = "عطل غير معروف: راجع السجل، أو كلّف الوكيل المطوّر بإصلاحه.";
  }
  return result;
}

// ───────────── التقرير ─────────────
export function writeInspectorReport(entries, { videoChecks = null } = {}) {
  ensureDir(OUT_DIR);
  const list = Array.isArray(entries) ? entries : [];
  const blocked = list.some((e) => e.status !== "healed");
  const verdict = blocked ? "blocked" : list.length ? "healed" : "ok";
  const verdictText =
    verdict === "blocked"
      ? "⛔ لا يصلح للنشر — يحتاج تدخلك"
      : verdict === "healed"
      ? "⚠️ حدثت أعطال وأُصلحت تلقائياً"
      : "✅ لا أعطال";

  const lines = [
    "# تقرير الفاحص التقني",
    "",
    `- **الحكم:** ${verdictText}`,
    `- **الوقت:** ${new Date().toISOString()}`,
    "",
  ];
  if (videoChecks) {
    lines.push("## فحص الفيديو النهائي", "", ...videoChecks.map((l) => `- ${l}`), "");
  }
  if (list.length) lines.push("## الأعطال", "");
  list.forEach((e, i) => {
    const mark = e.status === "healed" ? "✅ أُصلح" : "⛔ لم يُصلح";
    lines.push(`### ${i + 1}) ${e.agent || e.stageId} — ${mark}`);
    lines.push(`- **المرحلة:** ${e.step || e.stageId}`);
    lines.push(`- **التشخيص:** ${scrub(e.diagnosis)}`);
    if (e.error) lines.push(`- **الخطأ:** \`${scrub(e.error).replace(/\s+/g, " ").slice(0, 300)}\``);
    if (e.actions?.length) lines.push(`- **ما فعله الفاحص:** ${e.actions.map(scrub).join(" ")}`);
    if (e.status !== "healed" && e.manual) lines.push(`- **المطلوب منك:** ${scrub(e.manual)}`);
    lines.push("");
  });

  const md = scrub(lines.join("\n"));
  const json = scrub(JSON.stringify({ generatedAt: new Date().toISOString(), verdict, entries: list, videoChecks }, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, "inspector-report.md"), md, "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "inspector-report.json"), json, "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "inspector-report.txt"), md.replace(/[#*`]/g, ""), "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
    } catch {
      // تجاهل
    }
  }
  return { verdict, verdictText };
}

export async function exchangeAuthCodeForTokens(authCode, customClientId) {
  ensureDir(OUT_DIR);
  const code = String(authCode || "").trim();
  const clientId = String(
    customClientId || process.env.YT_CLIENT_ID || ""
  ).trim();
  const clientSecret = String(process.env.YT_CLIENT_SECRET || "").trim();

  if (!code) {
    throw new Error("لم يتم تمرير رمز التفويض (authCode) لاستبداله.");
  }
  if (!clientId) {
    throw new Error("معرّف العميل YT_CLIENT_ID غير مضبوط.");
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

  let autoSecretUpdate = null;
  if (data.refresh_token) {
    autoSecretUpdate = await upsertGitHubSecret("YT_REFRESH_TOKEN", data.refresh_token);
  }

  const tokenSummary = {
    exchangedAt: new Date().toISOString(),
    hasAccessToken: Boolean(data.access_token),
    hasRefreshToken: Boolean(data.refresh_token),
    refreshToken: data.refresh_token || "",
    autoSecretUpdate,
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
    console.log("🔑 قيمة YT_REFRESH_TOKEN الجديدة:");
    console.log(data.refresh_token);
    if (autoSecretUpdate) {
      console.log(`📌 حالة تحديث السر في GitHub: ${autoSecretUpdate.reason}`);
    }
  } else {
    console.log(
      "⚠️ لم يُرجع Google حقل refresh_token؛ أعد التفويض لحساب القناة وتأكد من ظهور refresh_token."
    );
  }

  return tokenSummary;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const mode = process.argv[2] || "audit-secrets";

  if (mode === "heal") {
    console.log(JSON.stringify(healMediaAssets(), null, 2));
  } else if (mode === "audit-secrets") {
    await auditAndSyncSecrets();
  } else if (mode === "sync-secrets") {
    await auditAndSyncSecrets({
      YT_CLIENT_ID: process.env.SYNC_YT_CLIENT_ID,
      YT_CLIENT_SECRET: process.env.SYNC_YT_CLIENT_SECRET,
      YT_REFRESH_TOKEN: process.env.SYNC_YT_REFRESH_TOKEN,
      GEMINI_API_KEY: process.env.SYNC_GEMINI_API_KEY,
    });
  } else if (mode === "preflight") {
    console.log(JSON.stringify(preflight(), null, 2));
  } else if (mode === "gemini-model") {
    console.log(await resolveGeminiModel({ force: true }));
  } else if (mode === "diagnose") {
    const errArg = process.argv.slice(3).join(" ");
    const res = await diagnoseWithGemini(errArg);
    console.log(res.diagnosis);
  } else if (mode === "exchange-code") {
    const codeArg = process.argv[3] || "";
    const clientIdArg = process.argv[4] || "";
    try {
      await exchangeAuthCodeForTokens(codeArg, clientIdArg);
    } catch (err) {
      console.error(`❌ ${err.message}`);
      process.exit(1);
    }
  }
}
