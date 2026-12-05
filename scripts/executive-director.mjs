import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { healMediaAssets, diagnoseWithGemini } from "./tech-inspector.mjs";

const repoRoot = process.cwd();
const outDir = path.join(repoRoot, "out");
const publicDir = path.join(repoRoot, "public");
const analyticsDir = path.join(repoRoot, "analytics");

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

const topicArg = (process.env.TOPIC || "").trim();
const modeArg = (process.env.RUN_MODE || "full").trim(); // full | script-only | render-only | publish-only
const publishFlag = (process.env.AUTO_PUBLISH || "true").trim() !== "false";

const report = {
  timestamp: new Date().toISOString(),
  director: "المدير التنفيذي — حكايا الإيمان",
  mode: modeArg,
  topic: topicArg || "تلقائي حسب خطة القناة",
  stages: [],
  inspectorActions: [],
  ownerNotification: null,
  status: "started",
};

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function fileExists(relPath) {
  return fs.existsSync(path.join(repoRoot, relPath));
}

async function runInspectorOnFailure(stepName, agentName, errorMessage) {
  console.log(`🛠️ [الفاحص التقني] يتدخل لفحص عطل [${agentName}] في: ${stepName}`);
  const healed = healMediaAssets();
  report.inspectorActions.push({
    step: stepName,
    agent: agentName,
    healed: healed.actions,
  });

  const diag = await diagnoseWithGemini(errorMessage, {
    step: stepName,
    agent: agentName,
    mode: modeArg,
    topic: topicArg,
  });

  if (diag?.diagnosis) {
    console.log("📋 تقرير الفاحص التقني (ملخص):");
    console.log(diag.diagnosis.slice(0, 1200));
  }
}

async function runStep(name, agentName, command, args = [], extraEnv = {}, options = {}) {
  const stepStart = Date.now();
  const retryOnce = Boolean(options.retryOnce);
  console.log(`\n==============================`);
  console.log(`👔 المدير التنفيذي يكلّف [${agentName}]: ${name}`);
  console.log(`==============================`);

  try {
    execFileSync(command, args, {
      stdio: "inherit",
      env: { ...process.env, ...extraEnv },
    });

    const elapsedSec = Number(((Date.now() - stepStart) / 1000).toFixed(1));
    report.stages.push({
      step: name,
      agent: agentName,
      status: "success",
      elapsedSec,
    });
    console.log(`✅ [${agentName}] أنهى المهمة (${elapsedSec} ثانية)`);
    return true;
  } catch (err) {
    console.error(`❌ تعثر [${agentName}] في مهمة: ${name}`);
    await runInspectorOnFailure(name, agentName, err.message);

    if (retryOnce) {
      console.log(`🔄 [الفاحص التقني] يعيد محاولة مهمة: ${name}`);
      try {
        execFileSync(command, args, {
          stdio: "inherit",
          env: { ...process.env, ...extraEnv },
        });
        const elapsedSec = Number(((Date.now() - stepStart) / 1000).toFixed(1));
        report.stages.push({
          step: name,
          agent: agentName,
          status: "healed_and_succeeded",
          elapsedSec,
          error: err.message,
        });
        console.log(`✅ نجحت [${name}] بعد تدخل الفاحص التقني (${elapsedSec} ثانية)`);
        return true;
      } catch (retryErr) {
        err = retryErr;
      }
    }

    const elapsedSec = Number(((Date.now() - stepStart) / 1000).toFixed(1));
    report.stages.push({
      step: name,
      agent: agentName,
      status: "failed",
      elapsedSec,
      error: err.message,
    });
    return false;
  }
}

// فحص استباقي لملفات الصوت والتوقيت قبل بدء التشغيل
const preCheck = healMediaAssets();
report.inspectorActions.push({
  step: "فحص استباقي قبل التشغيل",
  agent: "الفاحص التقني",
  healed: preCheck.actions,
});

// 1) محلل يوتيوب
if (fileExists("scripts/youtube-analyst.mjs")) {
  await runStep("تحليل البيانات واقتراح الأفكار", "محلل يوتيوب", "node", [
    "scripts/youtube-analyst.mjs",
  ]);
} else {
  const fallbackInsights = {
    updatedAt: new Date().toISOString(),
    note: "تم تهيئة سجل التحليل بانتظار ربط سكريبت محلل يوتيوب",
    nextIdeas: [topicArg || "قصة نبي أو موقف إيماني عن الصبر والفرج"],
  };
  fs.writeFileSync(
    path.join(analyticsDir, "insights.json"),
    JSON.stringify(fallbackInsights, null, 2),
    "utf8"
  );
  report.stages.push({
    step: "تحليل البيانات واقتراح الأفكار",
    agent: "محلل يوتيوب",
    status: "prepared",
    elapsedSec: 0,
  });
}

// 2) كاتب المحتوى
if (modeArg === "full" || modeArg === "script-only") {
  if (fileExists("scripts/content-writer.mjs")) {
    await runStep(
      "كتابة السيناريو وتجهيز بيانات الحلقة والعنوان والوصف",
      "كاتب المحتوى",
      "node",
      ["scripts/content-writer.mjs"],
      { TOPIC: topicArg }
    );
  }
}

// 3) مولّد الصوت
if (modeArg === "full" || modeArg === "render-only") {
  if (fileExists("scripts/generate-speech.mjs")) {
    await runStep(
      "توليد المسار الصوتي وقياس المدة",
      "مولّد الصوت",
      "node",
      ["scripts/generate-speech.mjs"],
      {},
      { retryOnce: true }
    );
  }
  const postSpeechHeal = healMediaAssets();
  report.inspectorActions.push({
    step: "التحقق من ملفات الصوت بعد مولّد الصوت",
    agent: "الفاحص التقني",
    healed: postSpeechHeal.actions,
  });
}

// 4) المونتير (رسوم 2D + صورة غلاف + رندر الفيديو)
if (modeArg === "full" || modeArg === "render-only") {
  if (fileExists("scripts/generate-scene-images.mjs")) {
    await runStep("توليد رسومات 2D للمشاهد", "المونتير (الرسوم)", "node", [
      "scripts/generate-scene-images.mjs",
    ]);
    const scene1Img = path.join(publicDir, "scenes", "scene-1.jpg");
    if (fs.existsSync(scene1Img)) {
      fs.copyFileSync(scene1Img, path.join(outDir, "thumbnail.jpg"));
    }
  }

  await runStep(
    "رندر الفيديو النهائي out/output.mp4",
    "المونتير (الرندر)",
    "npx",
    [
      "remotion",
      "render",
      "src/index.ts",
      "HikayaAlImanStory",
      "out/output.mp4",
      "--codec",
      "h264",
    ],
    {},
    { retryOnce: true }
  );
}

// 5) الناشر (يرفع خاصاً ثم يبلغ المدير التنفيذي)
if (publishFlag && (modeArg === "full" || modeArg === "publish-only")) {
  if (fileExists("scripts/youtube-publisher.mjs")) {
    await runStep(
      "رفع الفيديو بشكل خاص على يوتيوب وإبلاغ المدير التنفيذي",
      "الناشر",
      "node",
      ["scripts/youtube-publisher.mjs"],
      {},
      { retryOnce: true }
    );
  }
}

const publisherNotice = safeReadJson(
  path.join(outDir, "publisher-to-director.json"),
  null
);

const hasFailure = report.stages.some((s) => s.status === "failed");
report.status = hasFailure ? "completed_with_warnings" : "completed";

report.ownerNotification = {
  from: "المدير التنفيذي",
  to: "أنت (مالك القناة)",
  privacyStatus: "private",
  readyForYourReview: true,
  title: publisherNotice?.title || "",
  link: publisherNotice?.shortsUrl || publisherNotice?.watchUrl || "",
  message: publisherNotice
    ? `أفادني [الناشر] بإتمام الرفع بشكل خاص (Private). الفيديو بانتظار مراجعتك لتقرر نشره بشكل عام أم لا.`
    : "اكتملت مراحل التنفيذ؛ راجع المخرجات لتحديد قرار النشر.",
};

fs.writeFileSync(
  path.join(outDir, "director-report.json"),
  JSON.stringify(report, null, 2),
  "utf8"
);

console.log("\n==========================================");
console.log("📊 ملخص تقرير المدير التنفيذي:");
for (const s of report.stages) {
  console.log(` - ${s.agent} | ${s.step}: ${s.status} (${s.elapsedSec}s)`);
}
console.log("------------------------------------------");
console.log("📩 رسالة المدير التنفيذي لك:");
console.log(`   ${report.ownerNotification.message}`);
if (report.ownerNotification.title) {
  console.log(`   العنوان: ${report.ownerNotification.title}`);
}
if (report.ownerNotification.link) {
  console.log(`   الرابط الخاص للمراجعة: ${report.ownerNotification.link}`);
}
console.log("   الحالة: خاص (Private) — القرار بيدك للنشر العام.");
console.log("==========================================\n");

if (hasFailure) {
  process.exit(1);
}
