import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const repoRoot = process.cwd();
const propsPath = path.join(repoRoot, "src", "episodeProps.ts");
const publicDir = path.join(repoRoot, "public");
const scenesImgDir = path.join(publicDir, "scenes");

fs.mkdirSync(scenesImgDir, { recursive: true });

// استخراج المشاهد وعناوينها وثيماتها من src/episodeProps.ts
function extractScenesFromProps(tsContent) {
  const sceneMatches = [
    ...tsContent.matchAll(
      /\{\s*id:\s*"([^"]+)"[\s\S]*?headline:\s*"([^"]+)"[\s\S]*?visualTheme:\s*"([^"]+)"[\s\S]*?\}/g
    ),
  ];

  if (sceneMatches.length === 0) {
    return [
      {
        id: "scene-1",
        headline: "قصة مؤثرة",
        visualTheme: "hook99",
      },
    ];
  }

  return sceneMatches.map((m, idx) => ({
    id: m[1] || `scene-${idx + 1}`,
    headline: m[2] || "",
    visualTheme: m[3] || "path",
  }));
}

// تحويل سياق المشهد إلى وصف بصري 2D مناسب دون نصوص أو وجوه واضحة
function build2DPrompt(scene, index) {
  const themeMap = {
    hook99:
      "flat 2D vector illustration, deep night ocean waves and solitary silhouette on a cliff looking toward dim horizon, dramatic moody blues and warm amber rim light, minimalist storytelling art, no text, no letters",
    shock100:
      "flat 2D vector illustration, layered dark storm clouds and deep underwater abyss with subtle distant light beam, tense atmosphere, rich indigo and gold accents, clean editorial 2D art, no text, no letters",
    path:
      "flat 2D vector illustration, winding path through twilight hills toward a soft glowing lantern light in the distance, calm reflective mood, warm gold and deep navy, no text, no letters",
    judgment:
      "flat 2D vector illustration, crossroads and scale of balance in soft dusk light, thoughtful serene mood, deep slate and warm bronze tones, clean 2D vector art, no text, no letters",
    mercy:
      "flat 2D vector illustration, warm golden dawn breaking over calm sea and open horizon, peaceful rays of light, hopeful relief mood, warm cream and gold palette, no text, no letters",
  };

  const base = themeMap[scene.visualTheme] || themeMap.path;
  return `${base}, scene ${index + 1}, high clarity, 2D graphic novel style`;
}

// توليد صورة احتياطية بـ ffmpeg في حال تعذر الوصول للـ API الخارجي
function generateFallbackImage(outPath, theme, index) {
  const bgColor = theme === "mercy" ? "0xE8CFA0" : "0x0F1C2E";
  const accentColor = "0xE0A938";
  const xOffset = 220 + ((index * 130) % 500);

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${bgColor}:s=1024x512:d=1`,
      "-f",
      "lavfi",
      "-i",
      `color=c=${accentColor}:s=280x280:d=1`,
      "-filter_complex",
      `[1:v]geq=lum='p(X,Y)':a='255*max(0, 1 - hypot(X-140,Y-140)/140)'[glow];[0:v][glow]overlay=${xOffset}:90`,
      "-frames:v",
      "1",
      outPath,
    ],
    { stdio: "ignore" }
  );
}

async function fetchImageFromPollinations(prompt, outPath) {
  const seed = Math.floor(Math.random() * 900000) + 100000;
  const encoded = encodeURIComponent(prompt);
  const url = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=512&seed=${seed}&nologo=true`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length < 2000) {
      throw new Error("Empty or invalid image buffer");
    }
    fs.writeFileSync(outPath, buffer);
    return true;
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  let scenes = [];
  if (fs.existsSync(propsPath)) {
    const tsContent = fs.readFileSync(propsPath, "utf8");
    scenes = extractScenesFromProps(tsContent);
  } else {
    scenes = [{ id: "scene-1", headline: "قصة", visualTheme: "path" }];
  }

  const manifest = {};

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const fileName = `scene-${i + 1}.jpg`;
    const outPath = path.join(scenesImgDir, fileName);
    const prompt = build2DPrompt(scene, i);

    let generated = false;
    try {
      console.log(`جاري توليد صورة 2D للمشهد ${i + 1} (${scene.id})...`);
      generated = await fetchImageFromPollinations(prompt, outPath);
    } catch (err) {
      console.warn(
        `تعذر التوليد الخارجي للمشهد ${i + 1} (${err.message})، سيتم استخدام رسم بديل.`
      );
    }

    if (!generated || !fs.existsSync(outPath)) {
      generateFallbackImage(outPath, scene.visualTheme, i);
    }

    manifest[scene.id] = `scenes/${fileName}`;
    manifest[String(i)] = `scenes/${fileName}`;
  }

  // حفظ صورة افتراضية أيضاً في public/scene-2d.jpg للتوافق
  const firstSceneImg = path.join(scenesImgDir, "scene-1.jpg");
  if (fs.existsSync(firstSceneImg)) {
    fs.copyFileSync(firstSceneImg, path.join(publicDir, "scene-2d.jpg"));
  }

  fs.writeFileSync(
    path.join(scenesImgDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );

  console.log(`تم تجهيز ${scenes.length} صور للمشاهد في public/scenes/`);
}

main();
