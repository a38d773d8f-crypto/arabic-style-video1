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

export async function diagnoseWithGemini(errorText, contextInfo = {}) {
  ensureDir(OUT_DIR);
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  const cleanError = String(errorText || "لم يتم تمرير نص خطأ").slice(0, 4000);

  const report = {
    timestamp: new Date().toISOString(),
    errorSummary: cleanError,
    context: contextInfo,
    usedGemini: false,
    diagnosis: "",
    fixSteps: [],
  };

  if (!apiKey) {
    report.diagnosis =
      "تشخيص الفاحص التقني: تحقق من مطابقة YT_CLIENT_ID وYT_CLIENT_SECRET وYT_REFRESH_TOKEN في GitHub Secrets، ومن تصدير جميع الدوال المطلوبة بين السكربتات.";
    report.fixSteps = [
      "راجع ملف out/secrets-audit-report.md للتحقق من حالة الأسرار.",
      "حدّث YT_REFRESH_TOKEN برمز تفويض جديد إذا ظهر 401 أو invalid_client أو unauthorized_client.",
    ];
  } else {
    try {
      const endpoint =
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
        encodeURIComponent(apiKey);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `حلّل الخطأ التالي بإيجاز ووضوح واذكر السبب المباشر والحل العملي:\n${cleanError}\nالسياق:\n${JSON.stringify(
                    contextInfo
                  )}`,
                },
              ],
            },
          ],
        }),
      });
      const data = await response.json();
      if (response.ok) {
        report.usedGemini = true;
        report.diagnosis =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || "")
            .join("\n")
            .trim() || "تم إتمام التحليل.";
      } else {
        report.diagnosis = `تعذر استدعاء Gemini (${response.status}): ${
          data?.error?.message || "خطأ غير معروف"
        }`;
      }
    } catch (err) {
      report.diagnosis = `فشل الاتصال بـ Gemini: ${err.message}`;
    }
  }

  fs.writeFileSync(
    path.join(OUT_DIR, "inspector-report.json"),
    JSON.stringify(report, null, 2),
    "utf8"
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "inspector-report.txt"),
    `${report.diagnosis}\n`,
    "utf8"
  );

  return report;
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
