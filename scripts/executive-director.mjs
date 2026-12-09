import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import {
  healMediaAssets,
  healStage,
  preflight,
  resolveGeminiModel,
  writeInspectorReport,
  scrub,
} from "./tech-inspector.mjs";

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
const MAX_HEALS = 2;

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

// سجل أعطال الفاحص التقني (يُكتب منه inspector-report.*)
const inspectorEntries = [];
let videoChecks = null;
let blockedReason = "";
let inspectionPassed = false;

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

// تشغيل أمر مع عرض مخرجاته فوراً والاحتفاظ بذيلها لتصنيف العطل
function runCmd(command, args, extraEnv = {}) {
  return new Promise((resolve) => {
    let tail = "";
    const keep = (d) => {
      tail = (tail + d.toString()).slice(-8000);
    };
    let child;
    try {
      child = spawn(command, args, {
        env: { ...process.env, ...extraEnv },
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (e) {
      resolve({ code: -1, tail: `spawn ${command} ENOENT ${e.message}` });
      return;
    }
    child.stdout.on("data", (d) => {
      process.stdout.write(d);
      keep(d);
    });
    child.stderr.on("data", (d) => {
      process.stderr.write(d);
      keep(d);
    });
    child.on("error", (e) => resolve({ code: -1, tail: `${tail}\n${e.message}` }));
    child.on("close", (code) => resolve({ code, tail }));
  });
}

const STAGES = {
  analyst: {
    id: "analyst",
    name: "تحليل البيانات واقتراح الأفكار",
    agent: "محلل يوتيوب",
    cmd: "node",
    args: ["scripts/youtube-analyst.mjs"],
    critical: false,
  },
  writer: {
    id: "writer",
    name: "كتابة السيناريو وتجهيز بيانات الحلقة والعنوان والوصف",
    agent: "كاتب المحتوى",
    cmd: "node",
    args: ["scripts/content-writer.mjs"],
    env: { TOPIC: topicArg },
    critical: true,
  },
  speech: {
    id: "speech",
    name: "توليد المسار الصوتي وقياس المدة",
    agent: "مولّد الصوت",
    cmd: "node",
    args: ["scripts/generate-speech.mjs"],
    critical: true,
    verify: () => healMediaAssets(),
  },
  images: {
    id: "images",
    name: ".2.توليد رسومات 5D للمشاهد",
    agent: "المونتير (الرسوم)",
    cmd: "node",
    args: ["scripts/generate-scene-images.mjs"],
    critical: false,
  },
  render: {
    id: "render",
    name: "رندر الفيديو النهائي out/output.mp4",
    agent: "المونتير (الرندر)",
    cmd: "npx",
    args: ["remotion", "render", "src/index.ts", "HikayaAlImanStory", "out/output.mp4", "--codec", "h264"],
    critical: true,
    retryUnknown: true,
  },
  trim: {
    id: "trim",
    name: "قص الذيل الفارغ من الفيديو",
    agent: "المونتير (القص)",
    cmd: "node",
    args: ["scripts/trim-video.mjs", "out/output.mp4"],
    critical: false,
    heal: false,
  },
  inspect: {
    id: "inspect",
    name: "فحص الفيديو النهائي (الصوت والمدة والإطارات)",
    agent: "الفاحص التقني",
    cmd: "node",
    args: ["scripts/inspect-video.mjs", "out/output.mp4"],
    critical: true,
    heal: false,
  },
  publish: {
    id: "publish",
    name: "رفع الفيديو بشكل خاص على يوتيوب وإبلاغ المدير التنفيذي",
    agent: "الناشر",
    cmd: "node",
    args: ["scripts/youtube-publisher.mjs"],
    critical: true,
    retryUnknown: true,
  },
};

function pushStage(def, status, start, extra = {}) {
  report.stages.push({
    step: def.name,
    agent: def.agent,
    status,
    elapsedSec: Number(((Date.now() - start) / 1000).toFixed(1)),
    ...extra,
  });
}

// يشغّل مرحلة: عند الفشل يشخّص ويصلح إصلاحاً حقيقياً ثم يعيد المحاولة ثم يتحقق من النتيجة
async function runStep(def, { nested = false } = {}) {
  const start = Date.now();
  console.log(`\n==============================`);
  console.log(`👔 المدير التنفيذي يكلّف [${def.agent}]: ${def.name}`);
  console.log(`==============================`);

  const heals = [];
  let blindRetried = false;
  let lastTail = "";

  for (let attempt = 0; attempt <= MAX_HEALS; attempt++) {
    const r = await runCmd(def.cmd, def.args, def.env || {});
    let failure = null;

    if (r.code === 0) {
      const v = def.verify ? def.verify() : { ok: true };
      if (v.ok) {
        const healedNow = heals.length > 0;
        pushStage(def, healedNow ? "healed_and_succeeded" : "success", start,
          healedNow ? { error: scrub(lastTail).slice(-300) } : {});
        if (healedNow) {
          inspectorEntries.push({
            stageId: def.id, agent: def.agent, step: def.name, status: "healed",
            diagnosis: heals.map((h) => h.diagnosis).join(" "),
            actions: heals.flatMap((h) => h.actions),
            error: heals[0].error,
          });
          console.log(`✅ نجحت [${def.name}] بعد تدخل الفاحص التقني`);
        } else {
          console.log(`✅ [${def.agent}] أنهى المهمة`);
        }
        return { ok: true, tail: r.tail };
      }
      failure = `فشل التحقق بعد التنفيذ: ${v.problems.join(" ")}`;
    } else {
      failure = r.tail || `انتهى الأمر بالرمز ${r.code}`;
    }

    lastTail = failure;
    console.error(`❌ تعثر [${def.agent}] في مهمة: ${def.name}`);
    if (attempt === MAX_HEALS || def.heal === false) break;

    console.log(`🛠️ [الفاحص التقني] يتدخل لفحص عطل [${def.agent}] في: ${def.name}`);
    const heal = await healStage({ stageId: def.id, agent: def.agent, step: def.name, error: failure });
    heals.push(heal);
    report.inspectorActions.push({ step: def.name, agent: def.agent, healed: heal.actions, kind: heal.kind });
    console.log(`📋 التشخيص: ${heal.diagnosis}`);
    heal.actions.forEach((a) => console.log(`   ↳ ${a}`));

    if (heal.rerun === "speech" && !nested) {
      console.log("🔁 [الفاحص التقني] يعيد توليد الصوت أولاً ثم يعيد المحاولة");
      const s = await runStep(STAGES.speech, { nested: true });
      if (!s.ok) break;
      continue;
    }
    if (heal.retry) {
      console.log(`🔄 [الفاحص التقني] يعيد محاولة مهمة: ${def.name}`);
      continue;
    }
    if (def.retryUnknown && heal.kind === "unknown" && !blindRetried) {
      blindRetried = true;
      console.log(`🔄 [الفاحص التقني] محاولة ثانية احتياطية (عطل عابر محتمل): ${def.name}`);
      continue;
    }
    break;
  }

  const last = heals[heals.length - 1];
  pushStage(def, "failed", start, { error: scrub(lastTail).slice(-600) });
  inspectorEntries.push({
    stageId: def.id, agent: def.agent, step: def.name, status: "failed",
    diagnosis: last?.diagnosis || "فشلت المرحلة ولم يُعثر على إصلاح تلقائي.",
    actions: heals.flatMap((h) => h.actions),
    manual: last?.manual || "راجع سجل التشغيل، أو كلّف الوكيل المطوّر بإصلاح العطل.",
    error: scrub(lastTail).slice(-400),
  });
  return { ok: false, tail: lastTail };
}

function markdownStagesTable() {
  const label = {
    success: "✅ نجح",
    healed_and_succeeded: "🛠️ أُصلح ونجح",
    failed: "⛔ فشل",
    prepared: "ℹ️ مُجهّز",
    skipped: "⏭️ تخطّى",
  };
  const rows = report.stages.map(
    (s) => `| ${s.agent} | ${s.step} | ${label[s.status] || s.status} | ${s.elapsedSec}s |`
  );
  return ["## 👔 تقرير المدير التنفيذي", "", "| الموظف | المهمة | الحالة | الزمن |", "|---|---|---|---|", ...rows, ""].join("\n");
}

// يكتب كل التقارير وينهي التشغيل (نجاح = 0، أي حجب أو فشل = 1)
async function finish(blocked) {
  const hasFailure = report.stages.some((s) => s.status === "failed");
  const publisherNotice = safeReadJson(path.join(outDir, "publisher-to-director.json"), null);
  const published = !blocked && !hasFailure && Boolean(publisherNotice);

  report.status = blocked ? "blocked" : hasFailure ? "completed_with_warnings" : "completed";
  report.ownerNotification = {
    from: "المدير التنفيذي",
    to: "أنت (مالك القناة)",
    privacyStatus: "private",
    readyForYourReview: published,
    title: published ? publisherNotice?.title || "" : "",
    link: published ? publisherNotice?.shortsUrl || publisherNotice?.watchUrl || "" : "",
    message: blocked
      ? `⛔ لم يُنشر شيء: ${blockedReason || "فشلت مرحلة حرجة"}. راجع inspector-report للتفاصيل والمطلوب منك.`
      : published
      ? "أفادني [الناشر] بإتمام الرفع بشكل خاص (Private). الفيديو بانتظار مراجعتك لتقرر نشره بشكل عام أم لا."
      : "اكتملت مراحل التنفيذ؛ راجع المخرجات لتحديد قرار النشر.",
  };

  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdownStagesTable() + "\n");
    } catch {
      // تجاهل
    }
  }
  const inspectorVerdict = writeInspectorReport(inspectorEntries, { videoChecks });
  report.inspectorVerdict = inspectorVerdict.verdict;

  fs.writeFileSync(path.join(outDir, "director-report.json"), JSON.stringify(report, null, 2), "utf8");

  console.log("\n==========================================");
  console.log("📊 ملخص تقرير المدير التنفيذي:");
  for (const s of report.stages) console.log(` - ${s.agent} | ${s.step}: ${s.status} (${s.elapsedSec}s)`);
  console.log("------------------------------------------");
  console.log("📩 رسالة المدير التنفيذي لك:");
  console.log(`   ${report.ownerNotification.message}`);
  if (report.ownerNotification.title) console.log(`   العنوان: ${report.ownerNotification.title}`);
  if (report.ownerNotification.link) console.log(`   الرابط الخاص للمراجعة: ${report.ownerNotification.link}`);
  console.log(`   حكم الفاحص التقني: ${inspectorVerdict.verdictText}`);
  console.log("==========================================\n");

  process.exit(blocked || hasFailure ? 1 : 0);
}

// يوقف التشغيل عند أول مرحلة حرجة فاشلة: لا رندر ولا نشر بعدها
async function abortIfFailed(result, def) {
  if (result.ok || !def.critical) return;
  blockedReason = `فشلت مرحلة حرجة: ${def.agent} — ${def.name}`;
  console.error(`⛔ ${blockedReason}. يتوقف خط الإنتاج ولن يُنشر شيء.`);
  await finish(true);
}

function makeThumbnailFromVideo() {
  const video = path.join(outDir, "output.mp4");
  if (!fs.existsSync(video)) return;
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video], { encoding: "utf8" });
  const dur = parseFloat(String(probe.stdout || "").trim()) || 10;
  const t = Math.min(3, Math.max(0.5, dur * 0.2));
  const thumb = path.join(outDir, "thumbnail.jpg");
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", video, "-frames:v", "1", "-q:v", "2", thumb], { encoding: "utf8" });
  if (r.status === 0 && fs.existsSync(thumb)) {
    console.log("🖼️ الصورة المصغرة مأخوذة من الفيديو نفسه (بلا علامة مائية).");
  }
}

// ───────────── بداية التشغيل ─────────────
const needsAudio = modeArg === "full" || modeArg === "render-only";

// فحص استباقي: يجهّز الأدوات الناقصة قبل أن تفشل المراحل
if (process.env.GEMINI_API_KEY) {
  try {
    await resolveGeminiModel();
  } catch {
    // لا يوقف التشغيل
  }
}
if (needsAudio) {
  const pf = preflight();
  report.inspectorActions.push({
    step: "فحص استباقي قبل التشغيل",
    agent: "الفاحص التقني",
    healed: pf.actions,
    problems: pf.problems,
  });
  if (!pf.ok) {
    inspectorEntries.push({
      stageId: "preflight", agent: "الفاحص التقني", step: "الفحص الاستباقي", status: "failed",
      diagnosis: pf.problems.join(" "), actions: pf.actions,
      manual: "ثبّت الأدوات الناقصة في خطوات الـ workflow (ffmpeg وedge-tts).",
    });
    blockedReason = "أدوات أساسية ناقصة على المشغّل";
    await finish(true);
  }
}

// 1) محلل يوتيوب
if (fileExists("scripts/youtube-analyst.mjs")) {
  await runStep(STAGES.analyst);
} else {
  const fallbackInsights = {
    updatedAt: new Date().toISOString(),
    note: "تم تهيئة سجل التحليل بانتظار ربط سكريبت محلل يوتيوب",
    nextIdeas: [topicArg || "قصة نبي أو موقف إيماني عن الصبر والفرج"],
  };
  fs.writeFileSync(path.join(analyticsDir, "insights.json"), JSON.stringify(fallbackInsights, null, 2), "utf8");
  report.stages.push({ step: STAGES.analyst.name, agent: STAGES.analyst.agent, status: "prepared", elapsedSec: 0 });
}

// 2) كاتب المحتوى
if ((modeArg === "full" || modeArg === "script-only") && fileExists("scripts/content-writer.mjs")) {
  const r = await runStep(STAGES.writer);
  await abortIfFailed(r, STAGES.writer);
}

// 3) مولّد الصوت
if (needsAudio && fileExists("scripts/generate-speech.mjs")) {
  const r = await runStep(STAGES.speech);
  await abortIfFailed(r, STAGES.speech);
}

// 4) المونتير: رسوم ثم رندر ثم قص ثم فحص
if (needsAudio) {
  if (fileExists("scripts/generate-scene-images.mjs")) {
    await runStep(STAGES.images);
    const scene1Img = path.join(publicDir, "scenes", "scene-1.jpg");
    if (fs.existsSync(scene1Img)) fs.copyFileSync(scene1Img, path.join(outDir, "thumbnail.jpg"));
  }
  const r = await runStep(STAGES.render);
  await abortIfFailed(r, STAGES.render);
}

// 4ب) قص الذيل الفارغ ثم فحص الفيديو. لا نشر قبل اجتياز الفحص.
const willPublish = publishFlag && (modeArg === "full" || modeArg === "publish-only");
if ((needsAudio || willPublish) && fs.existsSync(path.join(outDir, "output.mp4"))) {
  if (fileExists("scripts/trim-video.mjs")) await runStep(STAGES.trim);

  if (!fileExists("scripts/inspect-video.mjs")) {
    blockedReason = "ملف فحص الفيديو scripts/inspect-video.mjs غير موجود، ولا نشر دون فحص";
    inspectorEntries.push({
      stageId: "inspect", agent: "الفاحص التقني", step: STAGES.inspect.name, status: "failed",
      diagnosis: blockedReason, actions: [], manual: "ارفع scripts/inspect-video.mjs إلى المستودع.",
    });
    await finish(true);
  }
  const ins = await runStep(STAGES.inspect);
  inspectionPassed = ins.ok;
  videoChecks = String(ins.tail || "")
    .split("\n")
    .filter((l) => /^(•|⛔|⚠️)/.test(l.trim()))
    .map((l) => l.trim());
  if (!ins.ok) {
    const lastEntry = inspectorEntries.find((e) => e.stageId === "inspect");
    if (lastEntry) {
      lastEntry.diagnosis = "فحص الفيديو النهائي رفضه: " + (videoChecks.filter((l) => l.startsWith("⛔")).join(" ") || "راجع التفاصيل.");
      lastEntry.manual = "الفيديو لا يصلح للنشر. حمّله من artifact للمراجعة، أو أعد التشغيل بعد إصلاح السبب.";
    }
    blockedReason = "الفيديو رفضه الفاحص التقني";
    await abortIfFailed(ins, STAGES.inspect);
  }
  makeThumbnailFromVideo();
}

// 5) الناشر: لا يعمل إلا بعد اجتياز فحص الفيديو في هذه التشغيلة نفسها
if (willPublish && !inspectionPassed) {
  blockedReason = "لا نشر قبل اجتياز فحص الفيديو (لا يوجد فيديو مفحوص في هذه التشغيلة)";
  inspectorEntries.push({
    stageId: "publish-gate", agent: "الفاحص التقني", step: "بوابة النشر", status: "failed",
    diagnosis: blockedReason, actions: [],
    manual: "شغّل الوضع full ليُنتَج الفيديو ويُفحص، أو ضع out/output.mp4 سليماً قبل publish-only.",
  });
  await finish(true);
}
if (willPublish && fileExists("scripts/youtube-publisher.mjs")) {
  const r = await runStep(STAGES.publish);
  await abortIfFailed(r, STAGES.publish);
}

await finish(false);
