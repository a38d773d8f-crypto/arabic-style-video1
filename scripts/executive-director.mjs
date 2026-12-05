import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const repoRoot = process.cwd();
const outDir = path.join(repoRoot, "out");
const publicDir = path.join(repoRoot, "public");
const analyticsDir = path.join(repoRoot, "analytics");

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

// قراءة الأوامر أو التوجيهات القادمة من المدير التنفيذي
const topicArg = (process.env.TOPIC || "").trim();
const modeArg = (process.env.RUN_MODE || "full").trim(); // full | script-only | render-only | publish-only
const publishFlag = (process.env.AUTO_PUBLISH || "false").trim() === "true";

const report = {
  timestamp: new Date().toISOString(),
  director: "المدير التنفيذي — حكايا الإيمان",
  mode: modeArg,
  topic: topicArg || "تلقائي حسب خطة القناة",
  stages: [],
  status: "started",
};

function runStep(name, agentName, command, args = [], extraEnv = {}) {
  const stepStart = Date.now();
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
    const elapsedSec = Number(((Date.now() - stepStart) / 1000).toFixed(1));
    report.stages.push({
      step: name,
      agent: agentName,
      status: "failed",
      elapsedSec,
      error: err.message,
    });
    console.error(`❌ تعثر [${agentName}] في مهمة: ${name}`);
    return false;
  }
}

function fileExists(relPath) {
  return fs.existsSync(path.join(repoRoot, relPath));
}

// 1) موظف تحليل يوتيوب واقتراح الأفكار
if (fileExists("scripts/youtube-analyst.mjs")) {
  runStep("تحليل البيانات واقتراح الأفكار", "محلل يوتيوب", "node", [
    "scripts/youtube-analyst.mjs",
  ]);
} else {
  const fallbackInsights = {
    updatedAt: new Date().toISOString(),
    note: "تم تهيئة سجل التحليل بانتظار ربط سكريبت محلل يوتيوب",
    nextIdeas: [
      topicArg || "قصة نبي أو موقف إيماني عن الصبر والفرج",
    ],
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
    runStep(
      "كتابة السيناريو وتجهيز بيانات الحلقة والعنوان",
      "كاتب المحتوى",
      "node",
      ["scripts/content-writer.mjs"],
      { TOPIC: topicArg }
    );
  } else {
    console.log(
      "ℹ️ كاتب المحتوى يعتمد حالياً على src/episodeProps.ts الموجود في المستودع."
    );
  }
}

// 3) مولّد الصوت
if (modeArg === "full" || modeArg === "render-only") {
  if (fileExists("scripts/generate-speech.mjs")) {
    runStep("توليد المسار الصوتي وقياس المدة", "مولّد الصوت", "node", [
      "scripts/generate-speech.mjs",
    ]);
  }
}

// 4) المونتير (توليد رسوم 2D للمشاهد + رندر الفيديو)
if (modeArg === "full" || modeArg === "render-only") {
  if (fileExists("scripts/generate-scene-images.mjs")) {
    runStep("توليد رسومات 2D للمشاهد", "المونتير (الرسوم)", "node", [
      "scripts/generate-scene-images.mjs",
    ]);
  }

  runStep("رندر الفيديو النهائي out/output.mp4", "المونتير (الرندر)", "npx", [
    "remotion",
    "render",
    "src/index.ts",
    "HikayaAlImanStory",
    "out/output.mp4",
    "--codec",
    "h264",
  ]);
}

// 5) الناشر
if (publishFlag && (modeArg === "full" || modeArg === "publish-only")) {
  if (fileExists("scripts/youtube-publisher.mjs")) {
    runStep("نشر الفيديو على يوتيوب", "الناشر", "node", [
      "scripts/youtube-publisher.mjs",
    ]);
  } else {
    console.log(
      "ℹ️ الناشر جاهز للربط عبر scripts/youtube-publisher.mjs لرفع out/output.mp4 تلقائياً."
    );
  }
}

const hasFailure = report.stages.some((s) => s.status === "failed");
report.status = hasFailure ? "completed_with_warnings" : "completed";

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
console.log("==========================================\n");

if (hasFailure) {
  process.exit(1);
}
