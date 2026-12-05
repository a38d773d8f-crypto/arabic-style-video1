import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const outDir = path.join(repoRoot, "out");
const analyticsDir = path.join(repoRoot, "analytics");
const publicDir = path.join(repoRoot, "public");

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

const videoPath = path.join(outDir, "output.mp4");
const metadataPath = path.join(outDir, "metadata.txt");
const publishResultPath = path.join(outDir, "publish-result.json");
const publisherNoticePath = path.join(outDir, "publisher-to-director.json");
const historyPath = path.join(analyticsDir, "episodes-history.json");

const thumbnailCandidates = [
  path.join(outDir, "thumbnail.jpg"),
  path.join(outDir, "thumbnail.png"),
  path.join(publicDir, "thumbnail.jpg"),
  path.join(publicDir, "scenes", "scene-1.jpg"),
];

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function findThumbnailPath() {
  for (const candidate of thumbnailCandidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function buildSeoPackage(rawText) {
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

  let description = descLines.join("\n").trim();

  const requiredHashtags = [
    "#حكايا_الإيمان",
    "#قصص_الأنبياء",
    "#القرآن",
    "#الصبر",
    "#حسن_الظن_بالله",
    "#راحة_القلب",
    "#Shorts",
  ];

  if (!description) {
    description = [
      title,
      "",
      "قصة مؤثرة من سلسلة حكايا الإيمان تلامس القلب وتجدد اليقين بالله.",
      "اكتب الحمد لله إن أراح هذا قلبك، واشترك لتصلك حكاية جديدة.",
    ].join("\n");
  }

  const missingTags = requiredHashtags.filter(
    (tag) => !description.includes(tag)
  );
  if (missingTags.length > 0) {
    description = `${description}\n\n${missingTags.join(" ")}`.trim();
  }

  const dynamicWords = title
    .replace(/[#@✨🤍🌊🌿🔥•·،.؟!:\-—()]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  const tags = Array.from(
    new Set([
      "حكايا الإيمان",
      "قصص الأنبياء",
      "قصص إسلامية",
      "القرآن الكريم",
      "الصبر والفرج",
      "حسن الظن بالله",
      "راحة القلب",
      "مواعظ",
      "تطوير الذات",
      "Shorts",
      ...dynamicWords,
    ])
  ).slice(0, 25);

  return {
    title: title.slice(0, 95),
    description: description.slice(0, 4800),
    tags,
  };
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

async function uploadVideoPrivate({
  accessToken,
  videoBuffer,
  title,
  description,
  tags,
}) {
  const metadataPayload = {
    snippet: {
      title,
      description,
      tags,
      categoryId: "27",
      defaultLanguage: "ar",
      defaultAudioLanguage: "ar",
    },
    status: {
      privacyStatus: "private",
      selfDeclaredMadeForKids: false,
    },
  };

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
    throw new Error(
      `فشل تهيئة رفع الفيديو ليوتيوب: ${initRes.status} — ${errText}`
    );
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("لم يتم استلام رابط الرفع من يوتيوب.");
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
    throw new Error(
      `فشل رفع ملف الفيديو إلى يوتيوب: ${uploadRes.status} — ${errText}`
    );
  }

  return await uploadRes.json();
}

async function uploadThumbnail({ accessToken, videoId, thumbPath }) {
  if (!videoId || !thumbPath || !fs.existsSync(thumbPath)) {
    return { uploaded: false, reason: "لا توجد صورة غلاف مرفقة" };
  }

  const ext = path.extname(thumbPath).toLowerCase();
  const mimeType = ext === ".png" ? "image/png" : "image/jpeg";
  const thumbBuffer = fs.readFileSync(thumbPath);

  const res = await fetch(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
      videoId
    )}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": mimeType,
        "Content-Length": String(thumbBuffer.length),
      },
      body: thumbBuffer,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return {
      uploaded: false,
      reason: `تعذر تعيين صورة الغلاف تلقائياً (${res.status}): ${errText}`,
    };
  }

  return { uploaded: true, file: path.basename(thumbPath) };
}

async function main() {
  console.log("🚀 [الناشر] بدأ تجهيز الفيديو ورفعه كمسودة خاصة (Private)...");

  if (!fs.existsSync(videoPath)) {
    throw new Error(
      "ملف الفيديو out/output.mp4 غير موجود؛ يجب تشغيل المونتير أولاً."
    );
  }

  const rawMeta = fs.existsSync(metadataPath)
    ? fs.readFileSync(metadataPath, "utf8")
    : "";
  const seo = buildSeoPackage(rawMeta);
  const videoBuffer = fs.readFileSync(videoPath);
  const thumbPath = findThumbnailPath();

  const clientId = (process.env.YT_CLIENT_ID || "").trim();
  const clientSecret = (process.env.YT_CLIENT_SECRET || "").trim();
  const refreshToken = (process.env.YT_REFRESH_TOKEN || "").trim();

  if (!clientId || !clientSecret || !refreshToken) {
    const stagedResult = {
      reportedAt: new Date().toISOString(),
      status: "staged_private_ready_for_secrets",
      privacyStatus: "private",
      title: seo.title,
      description: seo.description,
      tags: seo.tags,
      thumbnailPath: thumbPath ? path.basename(thumbPath) : null,
      videoSizeMB: Number((videoBuffer.length / 1024 / 1024).toFixed(2)),
      note: "تم تجهيز العنوان والوصف والهشتاغات والكلمات المفتاحية وصورة الغلاف؛ أضف YT_CLIENT_ID و YT_CLIENT_SECRET و YT_REFRESH_TOKEN في GitHub Secrets لرفعه خاصاً تلقائياً.",
    };

    fs.writeFileSync(
      publishResultPath,
      JSON.stringify(stagedResult, null, 2),
      "utf8"
    );
    fs.writeFileSync(
      publisherNoticePath,
      JSON.stringify(
        {
          from: "الناشر",
          to: "المدير التنفيذي",
          completed: true,
          privacyStatus: "private",
          videoId: "",
          watchUrl: "",
          title: seo.title,
          thumbnailStatus: stagedResult.thumbnailPath || "غير متوفرة",
          message:
            "تم تجهيز حزمة النشر الكاملة (العنوان، الوصف، الهشتاغات، الكلمات المفتاحية، والغلاف) بانتظار مفاتيح YouTube OAuth لإتمام الرفع الخاص.",
        },
        null,
        2
      ),
      "utf8"
    );
    console.log(
      "ℹ️ تم تجهيز حزمة النشر الكاملة في out/publish-result.json وإبلاغ المدير التنفيذي."
    );
    return;
  }

  console.log(`📤 جاري رفع الفيديو بشكل خاص (Private): ${seo.title}`);
  const accessToken = await getAccessToken(clientId, clientSecret, refreshToken);
  const ytVideo = await uploadVideoPrivate({
    accessToken,
    videoBuffer,
    title: seo.title,
    description: seo.description,
    tags: seo.tags,
  });

  const videoId = ytVideo?.id || "";
  const watchUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : "";
  const shortsUrl = videoId ? `https://youtube.com/shorts/${videoId}` : "";

  const thumbResult = await uploadThumbnail({
    accessToken,
    videoId,
    thumbPath,
  });

  const publishResult = {
    publishedAt: new Date().toISOString(),
    status: "uploaded_private_awaiting_review",
    privacyStatus: "private",
    videoId,
    watchUrl,
    shortsUrl,
    title: seo.title,
    tagsCount: seo.tags.length,
    thumbnail: thumbResult,
  };

  fs.writeFileSync(
    publishResultPath,
    JSON.stringify(publishResult, null, 2),
    "utf8"
  );

  const noticeToDirector = {
    from: "الناشر",
    to: "المدير التنفيذي",
    completed: true,
    privacyStatus: "private",
    videoId,
    watchUrl,
    shortsUrl,
    title: seo.title,
    thumbnailUploaded: thumbResult.uploaded,
    message: `تم رفع الفيديو (${seo.title}) على يوتيوب بشكل خاص (Private) مع العنوان والوصف والهشتاغات والكلمات المفتاحية${
      thumbResult.uploaded ? " وصورة الغلاف" : ""
    }، وهو جاهز لمراجعة المستخدم قبل قرار النشر العام.`,
  };

  fs.writeFileSync(
    publisherNoticePath,
    JSON.stringify(noticeToDirector, null, 2),
    "utf8"
  );

  const history = safeReadJson(historyPath, { episodes: [] });
  if (history.episodes.length > 0) {
    history.episodes[0].uploadedPrivateAt = publishResult.publishedAt;
    history.episodes[0].privacyStatus = "private";
    history.episodes[0].youtubeUrl = shortsUrl || watchUrl;
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");
  }

  console.log("✅ [الناشر] تم الرفع الخاص وإبلاغ المدير التنفيذي بنجاح.");
  if (shortsUrl) console.log(`🔗 رابط المراجعة الخاص: ${shortsUrl}`);
}

main().catch((err) => {
  console.error(`❌ تعذر النشر: ${err.message}`);
  process.exit(1);
});
