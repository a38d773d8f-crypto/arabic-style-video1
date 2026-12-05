import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const analyticsDir = path.join(repoRoot, "analytics");
const publicDir = path.join(repoRoot, "public");
const outDir = path.join(repoRoot, "out");

fs.mkdirSync(analyticsDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const propsPath = path.join(repoRoot, "src", "episodeProps.ts");
const timingPath = path.join(publicDir, "speech-timing.json");
const historyPath = path.join(analyticsDir, "episodes-history.json");
const insightsPath = path.join(analyticsDir, "insights.json");
const ideasPath = path.join(analyticsDir, "next-ideas.json");

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function inspectEpisodeSetup() {
  const findings = [];
  const fixes = [];

  let totalFrames = 0;
  let fps = 30;
  let episodeTitle = "غير محدد";
  let cueCount = 0;
  let sceneCount = 0;
  let sceneFramesSum = 0;

  if (fs.existsSync(propsPath)) {
    const raw = fs.readFileSync(propsPath, "utf8");

    const titleMatch = raw.match(/episodeTitle:\s*"([^"]+)"/);
    if (titleMatch) episodeTitle = titleMatch[1];

    const fpsMatch = raw.match(/export const FPS\s*=\s*(\d+)/);
    if (fpsMatch) fps = Number(fpsMatch[1]);

    const totalMatch = raw.match(/TOTAL_DURATION_IN_FRAMES\s*=\s*(\d+)/);
    if (totalMatch) totalFrames = Number(totalMatch[1]);

    cueCount = [...raw.matchAll(/id:\s*"cue-/g)].length;
    const sceneDurations = [...raw.matchAll(/durationInFrames:\s*(\d+)/g)].map(
      (m) => Number(m[1])
    );

    if (sceneDurations.length > 0) {
      sceneCount = sceneDurations.length;
      sceneFramesSum = sceneDurations.slice(-sceneCount).reduce((a, b) => a + b, 0);
    }

    if (cueCount === 0) {
      findings.push("لم يتم العثور على cues واضحة في src/episodeProps.ts.");
      fixes.push("تأكيد وجود مصفوفة cues متطابقة مع المشاهد لقياس التزامن بدقة.");
    }

    if (totalFrames > 0 && totalFrames < 900) {
      findings.push(
        `إجمالي الإطارات الحالي (${totalFrames}) قصير نسبياً وقد يقطع نهاية الصوت.`
      );
      fixes.push("رفع إجمالي الإطارات إلى 1050 إطاراً (35 ثانية) أو مطابقته مع مدة speech.wav.");
    }
  } else {
    findings.push("ملف src/episodeProps.ts غير موجود.");
    fixes.push("توليد ملف src/episodeProps.ts بواسطة كاتب المحتوى.");
  }

  const timingData = safeReadJson(timingPath, null);
  if (timingData && typeof timingData.durationSec === "number") {
    const audioFrames = Math.ceil(timingData.durationSec * fps);
    const activeFrames = totalFrames || sceneFramesSum || 1050;
    const diffSec = Number(((activeFrames - audioFrames) / fps).toFixed(2));

    if (audioFrames > activeFrames) {
      findings.push(
        `مدة الصوت الفعلية (${timingData.durationSec} ثانية / ${audioFrames} إطار) أطول من مدة الفيديو الحالية (${activeFrames} إطار) مما قد يقطع نهاية الصوت.`
      );
      fixes.push(
        `زيادة مدة المشهد الأخير وإجمالي الإطارات لتغطية ${audioFrames + 15} إطاراً على الأقل.`
      );
    } else if (diffSec > 8) {
      findings.push(
        `يوجد فراغ زمني تقريبي (${diffSec} ثانية) بعد انتهاء الصوت داخل مدة الفيديو.`
      );
      fixes.push("ضبط إجمالي الإطارات ليكون قريباً من نهاية الصوت مع هامش أمان 1–2 ثانية.");
    }
  } else {
    findings.push(
      "ملف public/speech-timing.json غير متوفر بعد؛ سيتم إنشاؤه عند توليد الصوت."
    );
  }

  return {
    episodeTitle,
    fps,
    totalFrames,
    cueCount,
    sceneCount,
    sceneFramesSum,
    findings,
    fixes,
  };
}

async function fetchYouTubeChannelSnapshot() {
  const apiKey = (process.env.YT_API_KEY || "").trim();
  const channelId = (process.env.YT_CHANNEL_ID || "").trim();

  if (!apiKey || !channelId) {
    return {
      connected: false,
      reason: "لم يتم ضبط YT_API_KEY أو YT_CHANNEL_ID في GitHub Secrets بعد.",
      channelStats: null,
      recentVideos: [],
    };
  }

  try {
    const channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(
      channelId
    )}&key=${encodeURIComponent(apiKey)}`;
    const chRes = await fetch(channelUrl);
    const chJson = await chRes.json();
    const item = chJson?.items?.[0];

    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(
      channelId
    )}&order=date&maxResults=8&type=video&key=${encodeURIComponent(apiKey)}`;
    const srRes = await fetch(searchUrl);
    const srJson = await srRes.json();

    const recentVideos = (srJson?.items || []).map((v) => ({
      videoId: v.id?.videoId || "",
      title: v.snippet?.title || "",
      publishedAt: v.snippet?.publishedAt || "",
    }));

    return {
      connected: Boolean(item),
      channelTitle: item?.snippet?.title || "@hikaya-aliman",
      subscribers: Number(item?.statistics?.subscriberCount || 0),
      totalViews: Number(item?.statistics?.viewCount || 0),
      videoCount: Number(item?.statistics?.videoCount || 0),
      recentVideos,
    };
  } catch (err) {
    return {
      connected: false,
      reason: `تعذر الاتصال بـ YouTube API: ${err.message}`,
      channelStats: null,
      recentVideos: [],
    };
  }
}

function buildIdeaSuggestions(history, ytSnapshot, audit) {
  const usedTitles = new Set(
    (history.episodes || []).map((e) => (e.title || "").trim())
  );
  (ytSnapshot.recentVideos || []).forEach((v) => {
    if (v.title) usedTitles.add(v.title.trim());
  });

  const candidatePool = [
    {
      id: "idea-mousa-khidr",
      topic: "قصة موسى والخضر عليهما السلام — حكمة ما وراء الظاهر",
      suggestedTitle: "لماذا خرق السفينة وقتل الغلام؟ حكمة ستغير نظرتك ✨ #قصص_الأنبياء",
      visualTheme: "path",
      hookQuestion: "هل حكمت يوماً على أمرٍ ظاهر وهو في حقيقته رحمة مخفية؟",
    },
    {
      id: "idea-ayoub-patience",
      topic: "صبر أيوب عليه السلام — كيف يكون اليقين وقت البلاء الطويل",
      suggestedTitle: "سنوات من البلاء لم تكسر يقينه.. درس في الصبر 🤍 #حكايا_الإيمان",
      visualTheme: "shock100",
      hookQuestion: "كيف يصبر القلب عندما يطول البلاء ولا يظهر السبب؟",
    },
    {
      id: "idea-istighfar-rizq",
      topic: "الاستغفار وفتح الأبواب المغلقة — أثره في الطمأنينة والرزق",
      suggestedTitle: "كلمة بسيطة تفتح الأبواب المغلقة وتريح القلب 🌿 #الاستغفار",
      visualTheme: "mercy",
      hookQuestion: "ما الكلمة التي إذا لازمتها تغيّر حالك وأنت لا تشعر؟",
    },
    {
      id: "idea-ibrahim-fire",
      topic: "إبراهيم عليه السلام في النار — برداً وسلاماً بمعية الله",
      suggestedTitle: "ألقوه في النار فصارت برداً وسلاماً.. هكذا يحفظ الله أولياءه 🔥🤍",
      visualTheme: "hook99",
      hookQuestion: "ماذا يحدث عندما يتخلى الناس ويكون الله وحده معك؟",
    },
    {
      id: "idea-husn-al-dhann",
      topic: "حسن الظن بالله عند انقطاع الأسباب",
      suggestedTitle: "إذا انقطعت بك الأسباب فتذكر أن رب الأسباب موجود ✨ #حسن_الظن_بالله",
      visualTheme: "mercy",
      hookQuestion: "ماذا تفعل إذا أُغلقت كل الأبواب أمامك فجأة؟",
    },
  ];

  const freshIdeas = candidatePool.filter(
    (item) => !usedTitles.has(item.suggestedTitle)
  );

  return {
    generatedAt: new Date().toISOString(),
    basedOnAuditIssuesCount: audit.findings.length,
    ideas: freshIdeas.length > 0 ? freshIdeas : candidatePool,
  };
}

async function main() {
  console.log("📈 [محلل يوتيوب] بدأ فحص البيانات، كشف الأخطاء، واقتراح الأفكار...");

  const history = safeReadJson(historyPath, { episodes: [] });
  const audit = inspectEpisodeSetup();
  const ytSnapshot = await fetchYouTubeChannelSnapshot();
  const ideasPayload = buildIdeaSuggestions(history, ytSnapshot, audit);

  const insightsPayload = {
    updatedAt: new Date().toISOString(),
    youtubeConnection: ytSnapshot,
    episodeAudit: audit,
    recommendedNextTopic: ideasPayload.ideas[0]?.topic || "",
    recommendedNextTitle: ideasPayload.ideas[0]?.suggestedTitle || "",
  };

  fs.writeFileSync(insightsPath, JSON.stringify(insightsPayload, null, 2), "utf8");
  fs.writeFileSync(ideasPath, JSON.stringify(ideasPayload, null, 2), "utf8");

  console.log(
    `📊 حالة الربط بيوتيوب: ${ytSnapshot.connected ? "متصل ✅" : "وضع تحليل محلي/ذكي"}`
  );
  console.log(`🔍 عدد الملاحظات الفنية المكتشفة: ${audit.findings.length}`);
  if (audit.findings.length > 0) {
    for (const f of audit.findings) console.log(`   - ملاحظة: ${f}`);
  }
  if (audit.fixes.length > 0) {
    for (const fx of audit.fixes) console.log(`   - تصحيح مقترح: ${fx}`);
  }
  console.log(
    `💡 الفكرة المقترحة القادمة: ${insightsPayload.recommendedNextTopic}`
  );
}

main();
