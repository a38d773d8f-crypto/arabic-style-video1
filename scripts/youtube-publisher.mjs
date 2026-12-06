import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, "out");
const STUDIO_DIR = path.join(OUT_DIR, "studio-export");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function findRenderedVideo() {
  const candidates = [
    path.join(OUT_DIR, "output.mp4"),
    path.join(ROOT_DIR, "output.mp4"),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
      return filePath;
    }
  }

  if (fs.existsSync(OUT_DIR)) {
    const files = fs.readdirSync(OUT_DIR);
    const mp4File = files.find((f) => f.toLowerCase().endsWith(".mp4"));
    if (mp4File) {
      const fullPath = path.join(OUT_DIR, mp4File);
      if (fs.statSync(fullPath).size > 0) {
        return fullPath;
      }
    }
  }

  return null;
}

function buildMetadata(videoPath, extraMeta = {}) {
  const stats = fs.statSync(videoPath);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  const title =
    String(extraMeta.title || process.env.VIDEO_TITLE || "").trim() ||
    "حكاية الإيمان — حلقة جاهزة للنشر";
  const description =
    String(extraMeta.description || process.env.VIDEO_DESCRIPTION || "").trim() ||
    "تم تجهيز الفيديو محلياً للاستوديو دون الحاجة لمصادقة يوتيوب.";

  return {
    mode: "device-studio-export",
    status: "ready_for_download",
    sourceVideoPath: path.relative(ROOT_DIR, videoPath),
    studioExportPath: path.relative(
      ROOT_DIR,
      path.join(STUDIO_DIR, "hikaya-studio-ready.mp4")
    ),
    fileSizeMB: Number(sizeMB),
    recommendedPrivacy: "Private",
    title,
    description,
    preparedAt: new Date().toISOString(),
  };
}

export async function publishToDeviceStudio(extraMeta = {}) {
  ensureDir(OUT_DIR);
  ensureDir(STUDIO_DIR);

  const sourceVideo = findRenderedVideo();
  if (!sourceVideo) {
    const msg =
      "[الناشر] لم يتم العثور على ملف فيديو جاهز (out/output.mp4) لتجهيزه للاستوديو.";
    console.error(msg);
    return {
      ok: false,
      error: msg,
    };
  }

  const targetVideo = path.join(STUDIO_DIR, "hikaya-studio-ready.mp4");
  fs.copyFileSync(sourceVideo, targetVideo);

  const metadata = buildMetadata(targetVideo, extraMeta);
  fs.writeFileSync(
    path.join(STUDIO_DIR, "publish-info.json"),
    JSON.stringify(metadata, null, 2),
    "utf8"
  );

  const txtSummary = [
    "جاهز للحفظ في استوديو الجهاز",
    `المسار المصدري: ${metadata.sourceVideoPath}`,
    `نسخة الاستوديو: ${metadata.studioExportPath}`,
    `الحجم: ${metadata.fileSizeMB} MB`,
    `العنوان المقترح: ${metadata.title}`,
    `حالة النشر المقترحة: ${metadata.recommendedPrivacy}`,
    "طريقة الحفظ من الجوال: افتح ملخص التشغيل في GitHub Actions -> نزّل Artifacts -> احفظ ملف .mp4 في الاستوديو.",
  ].join("\n");

  fs.writeFileSync(path.join(STUDIO_DIR, "publish-info.txt"), txtSummary, "utf8");

  console.log("✅ [الناشر] تم تجهيز الفيديو للاستوديو بنجاح وتجاوز مصادقة OAuth.");
  console.log(`📁 ملف الاستوديو: ${metadata.studioExportPath} (${metadata.fileSizeMB} MB)`);
  console.log("📲 لتحميله إلى استوديو الجوال: نزّل ملفات Artifacts من صفحة التشغيل في GitHub Actions ثم احفظ الفيديو في الاستوديو.");

  return {
    ok: true,
    ...metadata,
  };
}

export async function publishVideo(options = {}) {
  return publishToDeviceStudio(options);
}

export default publishToDeviceStudio;

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const result = await publishToDeviceStudio();
  if (!result.ok) {
    process.exit(1);
  }
}
