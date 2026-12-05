import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const outDir = path.join(repoRoot, "out");
const analyticsDir = path.join(repoRoot, "analytics");

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

const videoPath = path.join(outDir, "output.mp4");
const metadataPath = path.join(outDir, "metadata.txt");
const publishResultPath = path.join(outDir, "publish-result.json");
const historyPath = path.join(analyticsDir, "episodes-history.json");

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function parseMetadata(rawText) {
  const lines = (rawText || "").split(/\r?\n/);
  let title = "حكاية جديدة ✨ #حكايا_الإيمان";
  const descLines = [];
  let inDesc = false;

  for (const line of lines) {
    if (line.startsWith("TITLE:")) {
      title = line.replace("TITLE:", "").trim() || title;
    } else if (line.trim() === "DESCRIPTION:") {
      inDesc = true;
    } else if (inDesc) {
      descLines.push(line);
    }
  }

  const description =
    descLines.join("\n").trim() ||
    `${title}\n\n#حكايا_الإيمان #قصص_الأنبياء #Shorts`;

  return { title: title.slice(0, 95), description };
}

async function getAccessToken(clientId, clientSecret, refreshToken) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`فشل تجديد Access Token: ${res.status} — ${errText}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error("لم يتم استلام access_token من Google OAuth.");
  }
  return data.access_token;
}

async function uploadVideoToYouTube({
  accessToken,
  videoBuffer,
  title,
  description,
  privacyStatus = "public",
}) {
  const metadataPayload = {
    snippet: {
      title,
      description,
      tags: [
        "حكايا الإيمان",
        "قصص الأنبياء",
        "القرآن",
        "الصبر",
        "حسن الظن بالله",
        "Shorts",
      ],
      categoryId: "27", // Education
      defaultLanguage: "ar",
      defaultAudioLanguage: "ar",
    },
    status: {
      privacyStatus,
      selfDeclaredMadeForKids: false,
    },
  };

  // بدء جلسة رفع قابل للاستئناف (Resumable Upload)
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(videoBuffer.length),
      },
      body: JSON.stringify(metadataPayload),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`فشل تهيئة رفع الفيديو ليوتيوب: ${initRes.status} — ${errText}`);
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("لم يتم استلام رابط الرفع (location header) من يوتيوب.");
  }

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBuffer.length),
    },
    body: videoBuffer,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`فشل رفع ملف الفيديو إلى يوتيوب: ${uploadRes.status} — ${errText}`);
  }

  return await uploadRes.json();
}

async function main() {
  console.log("🚀 [الناشر] بدأ تجهيز عملية النشر إلى YouTube Shorts...");

  if (!fs.existsSync(videoPath)) {
    throw new Error("ملف الفيديو out/output.mp4 غير موجود؛ يجب تشغيل المونتير أولاً.");
  }

  const rawMeta = fs.existsSync(metadataPath)
    ? fs.readFileSync(metadataPath, "utf8")
    : "";
  const { title, description } = parseMetadata(rawMeta);
  const videoBuffer = fs.readFileSync(videoPath);

  const clientId = (process.env.YT_CLIENT_ID || "").trim();
  const clientSecret = (process.env.YT_CLIENT_SECRET || "").trim();
  const refreshToken = (process.env.YT_REFRESH_TOKEN || "").trim();
  const privacyStatus = (process.env.YT_PRIVACY_STATUS || "public").trim();

  if (!clientId || !clientSecret || !refreshToken) {
    const dryRunResult = {
      publishedAt: new Date().toISOString(),
      status: "prepared_only_missing_oauth_secrets",
      title,
      videoSizeMB: Number((videoBuffer.length / 1024 / 1024).toFixed(2)),
      note: "تم تجهيز العنوان والوصف والفيديو بنجاح؛ أضف YT_CLIENT_ID و YT_CLIENT_SECRET و YT_REFRESH_TOKEN في GitHub Secrets لتفعيل الرفع التلقائي المباشر.",
    };
    fs.writeFileSync(
      publishResultPath,
      JSON.stringify(dryRunResult, null, 2),
      "utf8"
    );
    console.log("ℹ️ بيانات OAuth الخاصة بيوتيوب غير مكتملة بعد؛ تم حفظ حزمة النشر الجاهزة في out/publish-result.json");
    return;
  }

  console.log(`📤 جاري رفع الفيديو بعنوان: ${title}`);
  const accessToken = await getAccessToken(clientId, clientSecret, refreshToken);
  const ytVideo = await uploadVideoToYouTube({
    accessToken,
    videoBuffer,
    title,
    description,
    privacyStatus,
  });

  const videoId = ytVideo?.id || "";
  const watchUrl = videoId ? `https://youtube.com/shorts/${videoId}` : "";

  const publishResult = {
    publishedAt: new Date().toISOString(),
    status: "published",
    videoId,
    watchUrl,
    title,
    privacyStatus,
  };

  fs.writeFileSync(
    publishResultPath,
    JSON.stringify(publishResult, null, 2),
    "utf8"
  );

  const history = safeReadJson(historyPath, { episodes: [] });
  if (history.episodes.length > 0) {
    history.episodes[0].publishedAt = publishResult.publishedAt;
    history.episodes[0].youtubeUrl = watchUrl;
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");
  }

  console.log(`✅ تم نشر الشورت بنجاح على يوتيوب!`);
  if (watchUrl) console.log(`🔗 الرابط: ${watchUrl}`);
}

main().catch((err) => {
  console.error(`❌ تعذر النشر: ${err.message}`);
  process.exit(1);
});
