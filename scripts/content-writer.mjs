// كاتب لقطات "حكايا الإيمان" — يؤلف قصة مصوَّرة من 10 إلى 14 لقطة 2.5D بـ Gemini (الباقة المجانية).
// لكل لقطة: تعليق صوتي قصير (≈2 إلى 3 ثوانٍ)، ووصف، وبيئة، وإضاءة، وحركة كاميرا، وزاوية.
// ضمانات الدقة: حقائق معتمدة لكل موضوع + الآية تُعرض من قائمة مدقَّقة (لا يولّدها النموذج)
// + مراجعة ثانية + مرشحات برمجية. ومحاولة تنويع إلزامية: لا لقطتان متتاليتان متشابهتان، ولا حلقة تشبه سابقتها.
// وعند الشك يفشل الكاتب ولا ينشر معلومة غير موثوقة.
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const srcDir = path.join(repoRoot, "src");
const outDir = path.join(repoRoot, "out");
const analyticsDir = path.join(repoRoot, "analytics");
fs.mkdirSync(srcDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(analyticsDir, { recursive: true });

const propsPath = path.join(srcDir, "episodeProps.ts");
const metadataPath = path.join(outDir, "metadata.txt");
const storyboardPath = path.join(outDir, "storyboard.md");
const historyPath = path.join(analyticsDir, "episodes-history.json");
const writerReportPath = path.join(outDir, "writer-report.json");

const MAX_ATTEMPTS = 3;
const BASE_TAGS = "#حكايا_الإيمان #قصص_الأنبياء #حسن_الظن_بالله #راحة_القلب #Shorts";

// ───────────── مفردات اللقطات (يجب أن تطابق محرك Shots2p5D.tsx) ─────────────
const ENVIRONMENTS = ["desert", "mountains", "cave", "sea", "ship", "fire", "well", "palm", "night-sky", "dawn"];
const LIGHTINGS = ["moonlight", "starlight", "dawn", "golden-hour", "firelight", "cave-glow", "overcast", "dusk", "midday"];
const MOVES = ["push-in", "pull-out", "pan-left", "pan-right", "tilt-up", "tilt-down", "crane-up", "orbit-left", "orbit-right"];
const ANGLES = ["low", "eye", "high", "wide", "close"];
const EXTRAS = ["birds", "clouds", "fog", "embers", "dust", "stars", "rays"];
const RELIEF_LIGHTS = ["dawn", "golden-hour", "midday"];

const ENV_AR = { desert: "صحراء", mountains: "جبال", cave: "غار", sea: "بحر", ship: "سفينة", fire: "نار", well: "جُبّ", palm: "نخيل", "night-sky": "سماء الليل", dawn: "فجر" };
const LIGHT_AR = { moonlight: "ضوء القمر", starlight: "ضوء النجوم", dawn: "ضوء الفجر", "golden-hour": "الساعة الذهبية", firelight: "ضوء النار", "cave-glow": "وهج الغار", overcast: "غائم", dusk: "الغروب", midday: "ضوء النهار" };
const MOVE_AR = { "push-in": "تقدّم نحو الهدف", "pull-out": "ابتعاد للخلف", "pan-left": "بانوراما لليسار", "pan-right": "بانوراما لليمين", "tilt-up": "ميلان للأعلى", "tilt-down": "ميلان للأسفل", "crane-up": "رفع الكاميرا", "orbit-left": "دوران لليسار", "orbit-right": "دوران لليمين" };
const ANGLE_AR = { low: "منخفضة", eye: "بمستوى النظر", high: "عالية", wide: "واسعة", close: "قريبة" };

// كل لقطة نحو كلمتين في الثانية: 5 إلى 6 كلمات ≈ 2 إلى 3 ثوانٍ. والمجموع الأقصى يحدد طول الصوت (الفيديو 35 ثانية).
const SHOT_LIMITS = { count: [10, 14], ask: [5, 6], accept: [4, 8], totalMax: 66, totalMin: 40, askTotal: 62 };
// حدود التشابه المسموحة مع آخر الحلقات
const SIMILARITY = { pos: 0.25, set: 0.5 };

// ───────────── المواضيع المعتمدة: حقائق مشهورة + آية مدقَّقة تُعرض على الشاشة فقط ─────────────
const TOPICS = [
  {
    id: "yunus", title: "يونس عليه السلام والظلمات الثلاث", keywords: ["يونس", "الحوت", "ذو النون"],
    facts: [
      "ذهب يونس عليه السلام مغاضباً قبل أن يؤذن له، وركب السفينة.",
      "أُلقي في البحر فالتقمه الحوت.",
      "نادى ربه في الظلمات بالتسبيح والاعتراف بالخطأ.",
      "استجاب الله له ونجّاه من الغم، وكذلك ينجي الله المؤمنين.",
    ],
    lesson: "التسبيح والاعتراف والدعاء بابٌ للفرج مهما اشتدت الظلمات.",
    ayah: { text: "لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ", ref: "الأنبياء: 87" },
    tags: "#قصة_يونس #ذو_النون",
  },
  {
    id: "ayyub", title: "أيوب عليه السلام وصبر البلاء", keywords: ["أيوب"],
    facts: [
      "ابتُلي أيوب عليه السلام بضرٍّ شديد وصبر عليه زمناً طويلاً.",
      "لم يشتكِ إلا إلى الله، ونادى ربه أن الضر قد مسّه وأن الله أرحم الراحمين.",
      "استجاب الله له وكشف ما به من ضر، وآتاه أهله ومثلهم معهم رحمة منه.",
    ],
    lesson: "الصبر الجميل وحسن الدعاء، وفرج الله يأتي بعد البلاء.",
    ayah: { text: "أَنِّي مَسَّنِيَ الضُّرُّ وَأَنْتَ أَرْحَمُ الرَّاحِمِينَ", ref: "الأنبياء: 83" },
    tags: "#قصة_أيوب #الصبر_الجميل",
  },
  {
    id: "musa_sea", title: "موسى عليه السلام وانفلاق البحر", keywords: ["البحر", "فرعون", "انفلاق", "العصا"],
    facts: [
      "خرج موسى عليه السلام ببني إسرائيل، فلحق بهم فرعون وجنوده.",
      "صار البحر أمامهم والعدو خلفهم، فقال أصحابه إننا لمدركون.",
      "أجاب موسى بيقين أن ربه معه وسيهديه.",
      "أوحى الله إليه أن يضرب البحر بعصاه فانفلق، فنجا موسى ومن معه، وأغرق الله فرعون وجنوده.",
    ],
    lesson: "عند اشتداد الأسباب يبقى اليقين بأن الله معنا.",
    ayah: { text: "كَلَّا إِنَّ مَعِيَ رَبِّي سَيَهْدِينِ", ref: "الشعراء: 62" },
    tags: "#قصة_موسى #اليقين",
  },
  {
    id: "ibrahim_fire", title: "إبراهيم عليه السلام والنار", keywords: ["النار", "إبراهيم", "الأصنام"],
    facts: [
      "دعا إبراهيم عليه السلام قومه إلى عبادة الله وحده، وكسر أصنامهم.",
      "قرر قومه إحراقه، فأوقدوا ناراً عظيمة وألقوه فيها.",
      "أمر الله النار أن تكون برداً وسلاماً على إبراهيم، فلم تضره.",
      "أرادوا به كيداً فجعلهم الله الأخسرين.",
    ],
    lesson: "من كان الله معه لا تضره أعظم الشدائد.",
    ayah: { text: "يَا نَارُ كُونِي بَرْدًا وَسَلَامًا عَلَى إِبْرَاهِيمَ", ref: "الأنبياء: 69" },
    tags: "#قصة_إبراهيم #التوكل",
  },
  {
    id: "yusuf", title: "يوسف عليه السلام من الجب إلى التمكين", keywords: ["يوسف", "الجب"],
    facts: [
      "غار إخوة يوسف منه فألقوه في الجب.",
      "التقطته قافلة وبيع في مصر.",
      "ابتُلي بالفتنة وبالسجن ظلماً، وصبر.",
      "ثم مكّن الله له في الأرض، وجمعه بأبيه وإخوته، وقال إن ربه لطيف لما يشاء.",
    ],
    lesson: "ما يبدو بلاءً قد يكون طريقاً لتمكين الله وفرجه.",
    ayah: { text: "وَاللَّهُ غَالِبٌ عَلَى أَمْرِهِ", ref: "يوسف: 21" },
    tags: "#قصة_يوسف #الفرج",
  },
  {
    id: "yaqub", title: "يعقوب عليه السلام والصبر الجميل", keywords: ["يعقوب", "الصبر الجميل"],
    facts: [
      "فقد يعقوب عليه السلام ابنه يوسف ثم أخاه، وابيضّت عيناه من الحزن.",
      "اختار الصبر الجميل، وشكا همه وحزنه إلى الله وحده.",
      "أمر أبناءه ألا ييأسوا من رَوح الله.",
      "ثم جمعه الله بيوسف وإخوته.",
    ],
    lesson: "لا يأس مع الله، فالصبر الجميل طريقه اللجوء إليه وحده.",
    ayah: { text: "وَلَا تَيْأَسُوا مِنْ رَوْحِ اللَّهِ", ref: "يوسف: 87" },
    tags: "#قصة_يعقوب #لا_تيأس",
  },
  {
    id: "musa_madyan", title: "موسى عليه السلام في مدين", keywords: ["مدين"],
    facts: [
      "خرج موسى عليه السلام من مصر خائفاً حتى وصل إلى ماء مدين.",
      "سقى لامرأتين ضعيفتين ثم تولى إلى الظل.",
      "دعا ربه أنه محتاج إلى ما ينزله إليه من خير.",
      "فجاءه الفرج: دعاه رجل صالح، فوجد مأوى وأماناً وعملاً.",
    ],
    lesson: "الدعاء بصدق الحاجة يفتح أبواب الرزق والأمان.",
    ayah: { text: "رَبِّ إِنِّي لِمَا أَنْزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ", ref: "القصص: 24" },
    tags: "#قصة_موسى #الرزق",
  },
  {
    id: "maryam", title: "مريم عليها السلام والنخلة", keywords: ["مريم", "النخلة"],
    facts: [
      "جاء مريم عليها السلام المخاض فلجأت إلى جذع نخلة وهي وحيدة وخائفة.",
      "ناداها من تحتها ألا تحزني، وجعل الله تحتها جدولاً.",
      "أمرها الله أن تهزّ جذع النخلة فتساقط عليها رطباً جنياً.",
    ],
    lesson: "الله يطمئن القلب ويأمر بالسعي مع التوكل عليه.",
    ayah: { text: "وَهُزِّي إِلَيْكِ بِجِذْعِ النَّخْلَةِ تُسَاقِطْ عَلَيْكِ رُطَبًا جَنِيًّا", ref: "مريم: 25" },
    tags: "#قصة_مريم #الأخذ_بالأسباب",
  },
  {
    id: "zakariyya", title: "زكريا عليه السلام والدعاء الخفي", keywords: ["زكريا", "يحيى"],
    facts: [
      "كبر سن زكريا عليه السلام واشتعل رأسه شيباً، وامرأته عاقر.",
      "نادى ربه نداءً خفياً، ولم يكن بدعاء ربه شقياً.",
      "بشّره الله بغلام اسمه يحيى.",
    ],
    lesson: "لا يستحيل على الله شيء، فالدعاء بحسن الظن يبلغ ما لا تبلغه الأسباب.",
    ayah: { text: "وَلَمْ أَكُنْ بِدُعَائِكَ رَبِّ شَقِيًّا", ref: "مريم: 4" },
    tags: "#قصة_زكريا #الدعاء",
  },
  {
    id: "nuh", title: "نوح عليه السلام وطول الصبر", keywords: ["نوح", "الطوفان"],
    facts: [
      "دعا نوح عليه السلام قومه ليلاً ونهاراً، ولبث فيهم ألف سنة إلا خمسين عاماً.",
      "لم يؤمن معه إلا قليل.",
      "أمره الله بصنع السفينة فصنعها وسخر منه قومه.",
      "ثم أغرق الله المكذبين ونجّاه ومن آمن معه.",
    ],
    lesson: "الثبات على الحق مع الصبر الطويل، والعاقبة للمتقين.",
    ayah: { text: "فَلَبِثَ فِيهِمْ أَلْفَ سَنَةٍ إِلَّا خَمْسِينَ عَامًا", ref: "العنكبوت: 14" },
    tags: "#قصة_نوح #الثبات",
  },
  {
    id: "khidr", title: "موسى والخضر: الحكمة وراء الظاهر", keywords: ["الخضر", "خرق السفينة", "قتل الغلام"],
    facts: [
      "طلب موسى عليه السلام أن يتعلم من عبد آتاه الله رحمة وعلماً، فرافقه.",
      "اشترط عليه ألا يسأله عن شيء حتى يحدثه به.",
      "خرق الخضر السفينة، ثم قتل غلاماً، ثم أقام جداراً يريد أن ينقض.",
      "ثم بيّن الأسباب: السفينة لمساكين وكان وراءهم ملك يأخذ كل سفينة غصباً.",
      "الغلام كان أبواه مؤمنين وخشي أن يرهقهما طغياناً وكفراً.",
      "الجدار لغلامين يتيمين تحته كنز لهما وكان أبوهما صالحاً، وقال: وما فعلته عن أمري.",
    ],
    lesson: "ما يبدو لنا شراً قد يحمل لطفاً خفياً، فنصبر ونحسن الظن بالله.",
    ayah: { text: "وَكَيْفَ تَصْبِرُ عَلَى مَا لَمْ تُحِطْ بِهِ خُبْرًا", ref: "الكهف: 68" },
    tags: "#قصة_موسى_والخضر #حسن_الظن",
  },
  {
    id: "hijra", title: "الهجرة والغار: إن الله معنا", keywords: ["الهجرة", "الغار", "أبو بكر"],
    facts: [
      "اشتد أذى المشركين، فهاجر النبي صلى الله عليه وسلم ومعه أبو بكر الصديق رضي الله عنه.",
      "اختبآ في غار ثور وطلبهما المشركون.",
      "طمأن النبي صاحبه بأن الله معهما.",
      "فأنزل الله سكينته عليه وحفظهما.",
    ],
    lesson: "من كان الله معه فلا خوف عليه، والسكينة تنزل في أصعب اللحظات.",
    ayah: { text: "لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا", ref: "التوبة: 40" },
    tags: "#الهجرة_النبوية #السكينة",
  },
  {
    id: "kahf", title: "أصحاب الكهف وثبات الإيمان", keywords: ["الكهف", "الفتية"],
    facts: [
      "فتية آمنوا بربهم وزادهم الله هدى.",
      "ثبّت الله قلوبهم حين أعلنوا إيمانهم، واعتزلوا قومهم لحفظ دينهم.",
      "لجأوا إلى الكهف ودعوا الله أن يؤتيهم رحمة ويهيئ لهم من أمرهم رشداً.",
      "فألقى الله عليهم نوماً طويلاً ثم بعثهم، وكانوا آية.",
    ],
    lesson: "من حفظ دينه حفظه الله ويسّر له أمره.",
    ayah: { text: "رَبَّنَا آتِنَا مِنْ لَدُنْكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًا", ref: "الكهف: 10" },
    tags: "#أصحاب_الكهف #الثبات",
  },
  {
    id: "umm_musa", title: "أم موسى وثقة الوعد", keywords: ["أم موسى", "اليم"],
    facts: [
      "خافت أم موسى على وليدها من فرعون الذي كان يقتل الأبناء.",
      "أوحى الله إليها أن ترضعه، فإذا خافت عليه ألقته في اليم ولا تخاف ولا تحزن.",
      "ربط الله على قلبها وثبّتها.",
      "ثم ردّه الله إليها لتقرّ عينها ولا تحزن.",
    ],
    lesson: "وعد الله حق، ومن توكل عليه ردّ إليه ما خاف عليه.",
    ayah: { text: "وَلَا تَخَافِي وَلَا تَحْزَنِي إِنَّا رَادُّوهُ إِلَيْكِ", ref: "القصص: 7" },
    tags: "#قصة_أم_موسى #التوكل",
  },
  {
    id: "adam", title: "آدم عليه السلام وباب التوبة", keywords: ["آدم", "التوبة"],
    facts: [
      "أسكن الله آدم عليه السلام وزوجه الجنة ونهاهما عن شجرة معينة.",
      "وسوس لهما الشيطان فأكلا منها.",
      "اعترفا بخطئهما وطلبا من الله المغفرة والرحمة.",
      "فتلقى آدم من ربه كلمات فتاب عليه.",
    ],
    lesson: "الاعتراف بالخطأ والعودة إلى الله بابها مفتوح دائماً.",
    ayah: { text: "رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ", ref: "الأعراف: 23" },
    tags: "#قصة_آدم #التوبة",
  },
];

// بيئات مقترحة لكل قصة (تناسب مكان أحداثها). الكاتب يختار منها فقط.
const SETTINGS = {
  yunus: ["sea", "ship", "night-sky", "dawn", "desert"],
  ayyub: ["desert", "night-sky", "palm", "dawn", "mountains"],
  musa_sea: ["desert", "sea", "mountains", "night-sky", "dawn"],
  ibrahim_fire: ["desert", "fire", "night-sky", "mountains", "dawn"],
  yusuf: ["desert", "well", "palm", "night-sky", "dawn", "mountains"],
  yaqub: ["desert", "night-sky", "mountains", "palm", "dawn"],
  musa_madyan: ["desert", "mountains", "well", "palm", "night-sky", "dawn"],
  maryam: ["desert", "palm", "night-sky", "dawn"],
  zakariyya: ["night-sky", "palm", "desert", "dawn"],
  nuh: ["sea", "ship", "mountains", "night-sky", "dawn"],
  khidr: ["sea", "ship", "mountains", "desert", "night-sky", "dawn"],
  hijra: ["desert", "mountains", "cave", "night-sky", "dawn"],
  kahf: ["mountains", "cave", "desert", "night-sky", "dawn"],
  umm_musa: ["sea", "night-sky", "palm", "desert", "dawn"],
  adam: ["palm", "night-sky", "mountains", "dawn", "desert"],
};


const HONORIFICS = [
  ["يونس", "عليه السلام"], ["أيوب", "عليه السلام"], ["موسى", "عليه السلام"], ["الخضر", "عليه السلام"],
  ["إبراهيم", "عليه السلام"], ["يوسف", "عليه السلام"], ["يعقوب", "عليه السلام"], ["زكريا", "عليه السلام"],
  ["يحيى", "عليه السلام"], ["نوح", "عليه السلام"], ["آدم", "عليه السلام"], ["عيسى", "عليه السلام"],
  ["هارون", "عليه السلام"], ["مريم", "عليها السلام"],
];

// ───────────── أدوات نصية ─────────────
const TASHKEEL = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const stripTashkeel = (s) => String(s || "").replace(TASHKEEL, "");
const wordList = (s) => stripTashkeel(s).split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w));
const wordCount = (s) => wordList(s).length;
const trimPunct = (w) => w.replace(/^[^\u0621-\u064A]+|[^\u0621-\u064A]+$/g, "");

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

// يضيف "عليه السلام" عند أول ذكر لاسم نبي إن لم يكتبه النموذج (ويتجاوز "أم موسى")
export function applyHonorificsLines(lines) {
  const seen = new Set();
  const names = new Map(HONORIFICS);
  return lines.map((line) => {
    const tokens = String(line || "").split(/(\s+)/);
    for (let i = 0; i < tokens.length; i++) {
      const bare = stripTashkeel(trimPunct(tokens[i]));
      if (!names.has(bare) || seen.has(bare)) continue;
      const prev = stripTashkeel(trimPunct(tokens.slice(0, i).filter((t) => t.trim()).slice(-1)[0] || ""));
      if (prev === "أم" || prev === "أخت" || prev === "أخو" || prev === "أبو") continue;
      const next = stripTashkeel(trimPunct(tokens.slice(i + 1).filter((t) => t.trim())[0] || ""));
      seen.add(bare);
      if (/^(عليه|عليها|عليهما|صلى)/.test(next)) continue;
      const m = tokens[i].match(/^(.*?[\u0621-\u064A\u064B-\u065F]+)([^\u0621-\u064A\u064B-\u065F]*)$/);
      tokens[i] = m ? `${m[1]} ${names.get(bare)}${m[2]}` : `${tokens[i]} ${names.get(bare)}`;
    }
    return tokens.join("");
  });
}

export function applyHonorifics(parts) {
  const keys = ["hook", "tension", "turning", "relief"];
  const out = applyHonorificsLines(keys.map((k) => parts[k] || ""));
  return Object.fromEntries(keys.map((k, i) => [k, out[i]]));
}

// ───────────── اختيار الموضوع ─────────────
function dayOfYearUtc(d = new Date()) {
  return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
}

export function pickTopic(requested, history, now = new Date()) {
  const req = stripTashkeel(requested || "").trim();
  if (req) {
    let best = null;
    let bestScore = 0;
    for (const t of TOPICS) {
      const score = t.keywords.reduce((sum, k) => (req.includes(stripTashkeel(k)) ? sum + k.length : sum), 0);
      if (score > bestScore) { best = t; bestScore = score; }
    }
    if (best) return { topic: best, source: "requested-matched" };
    return {
      topic: { id: "custom", title: req.slice(0, 60), keywords: [], facts: [], lesson: "", ayah: null, tags: "" },
      source: "requested-custom",
    };
  }
  const recent = (history?.episodes || []).slice(0, 5).map((e) => e.topicId).filter(Boolean);
  const start = dayOfYearUtc(now) % TOPICS.length;
  for (let i = 0; i < TOPICS.length; i++) {
    const t = TOPICS[(start + i) % TOPICS.length];
    if (!recent.includes(t.id)) return { topic: t, source: "rotation" };
  }
  return { topic: TOPICS[start], source: "rotation" };
}

// ───────────── Gemini ─────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function currentModel(force = false) {
  try {
    const mod = await import("./tech-inspector.mjs");
    if (typeof mod.resolveGeminiModel === "function") return await mod.resolveGeminiModel({ force });
  } catch {
    // نستخدم الاسم الاحتياطي
  }
  return process.env.GEMINI_MODEL || "gemini-flash-latest";
}

async function gemini(prompt, { temperature = 0.7 } = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY غير مضبوط في Secrets");
  let model = await currentModel(false);
  let jsonMode = true;
  let lastError = "";
  for (let attempt = 1; attempt <= 4; attempt++) {
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature, ...(jsonMode ? { responseMimeType: "application/json" } : {}) },
        }),
      });
    } catch (e) {
      lastError = `فشل الاتصال: ${e.message}`;
      await sleep(3000 * attempt);
      continue;
    }
    let data = null;
    try { data = await res.json(); } catch { /* تجاهل */ }
    if (res.ok) {
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("").trim();
      if (text) return { text, model };
      lastError = "رد فارغ من Gemini (ربما حجبه مرشح الأمان)";
      continue;
    }
    const msg = data?.error?.message || `HTTP ${res.status}`;
    lastError = `Gemini ${res.status}: ${msg}`;
    if (res.status === 404) { model = await currentModel(true); continue; }
    if (res.status === 400 && /mime|json/i.test(msg) && jsonMode) { jsonMode = false; continue; }
    if (res.status === 429 || res.status >= 500) { await sleep(6000 * attempt); continue; }
    break;
  }
  throw new Error(lastError || "تعذر استدعاء Gemini");
}

function parseJson(text) {
  const clean = String(text || "").replace(/```json|```/g, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("لم يرجع Gemini JSON صالحاً");
  return JSON.parse(clean.slice(start, end + 1));
}

// ───────────── البصمة والتشابه ─────────────
export const shotKey = (s) => `${s.environment}|${s.lighting}|${s.camera.move}|${s.camera.angle}`;

export function similarity(a, b) {
  const n = Math.min(a.length, b.length) || 1;
  let same = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++;
  const A = new Set(a);
  const B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  const uni = new Set([...A, ...B]).size || 1;
  return { pos: same / n, set: inter / uni };
}

function hash32(str) {
  let h = 2166136261;
  for (const c of String(str)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ───────────── الطلبات ─────────────
const sanitizeLine = (t) => String(t || "").replace(/["“”]/g, "").replace(/\s+/g, " ").trim();

function directorPrompt(topic, previousErrors, recentSequences) {
  const hasFacts = topic.facts.length > 0;
  const factsBlock = hasFacts
    ? topic.facts.map((f) => `- ${f}`).join("\n")
    : "- (لا توجد حقائق معتمدة مرفقة لهذا الموضوع: اكتب فقط ما هو مشهور ومتفق عليه، وإن لم تكن متأكداً من تفصيل فاتركه واكتب بصيغة عامة.)";
  const settings = SETTINGS[topic.id] || ENVIRONMENTS;
  const recent = (recentSequences || []).slice(0, 2).map((seq, i) => `  الحلقة السابقة ${i + 1}: ${seq.map((k) => k.split("|").slice(0, 3).join("/")).join(" ← ")}`);
  return [
    'أنت مخرج ومؤلف قصة مصوَّرة لقناة "حكايا الإيمان": فيديو عمودي قصير (نحو 30 ثانية) بنبرة هادئة دافئة تناسب الأسرة، يُرسم بمشاهد 2.5D (طبقات بعمق وحركة كاميرا وإضاءة).',
    `الموضوع: ${topic.title}`,
    "الحقائق المسموح بالاعتماد عليها فقط (لا تضف غيرها):",
    factsBlock,
    topic.lesson ? `العبرة: ${topic.lesson}` : "",
    "",
    `المطلوب: قائمة لقطات عددها 12 (ويُقبل من ${SHOT_LIMITS.count[0]} إلى ${SHOT_LIMITS.count[1]}). كل لقطة تدوم من 2 إلى 3 ثوانٍ، وتحمل تعليقاً صوتياً قصيراً.`,
    "",
    "قواعد التعليق الصوتي (text):",
    "1. فصحى بسيطة بلا تشكيل، جملة قصيرة لكل لقطة، وتتصل اللقطات فتحكي القصة بتسلسل: سؤال يشد الانتباه، ثم الشدة، ثم اللجوء إلى الله، ثم الفرج والعبرة.",
    `2. عدد كلمات كل لقطة من ${SHOT_LIMITS.ask[0]} إلى ${SHOT_LIMITS.ask[1]} (عدّها بدقة، وكلمات الترضّي والصلاة على النبي تُحسب). مجموع الكلمات في كل اللقطات لا يتجاوز ${SHOT_LIMITS.askTotal}.`,
    "3. لا تقتبس آيات ولا أحاديث ولا تنقل نصاً عن أحد (تُعرض الآية على الشاشة بشكل منفصل). لا تنسب لأي نبي قولاً أو فعلاً غير الوارد في الحقائق.",
    "4. اذكر الأنبياء بوقار واتبع اسم النبي بـ (عليه السلام) عند أول ذكر، وبـ (صلى الله عليه وسلم) لنبينا محمد، و(رضي الله عنه) للصحابي.",
    "5. لا مبالغات ولا أرقام ولا تفاصيل غير مؤكدة. لا تكتب جملة (اكتب الحمد لله) فالقالب يضيفها.",
    "",
    "قواعد التصوير (لكل لقطة):",
    `- environment من: ${settings.join("، ")} (اختر منها فقط).`,
    `- lighting من: ${LIGHTINGS.join("، ")}.`,
    `- camera.move من: ${MOVES.join("، ")}. و camera.angle من: ${ANGLES.join("، ")}.`,
    `- extras (اختياري، حتى 2) من: ${EXTRAS.join("، ")}.`,
    "- description: وصف بصري عربي للقطة (جملة أو جملتان) يذكر ما يظهر في الأفق والمقدمة وحركة الكاميرا وزاويتها والإضاءة. ممنوع تصوير أي شخص أو وجه أو ظل إنسان؛ رموز الطبيعة والأماكن فقط (غار، جبل، بحر، سفينة، نار، نخلة، نجوم...).",
    "- لكل لقطة 2 إلى 3 كلمات في highlights، كل كلمة نص حرفي موجود في تعليق اللقطة.",
    "",
    "قواعد التنويع (إلزامية، وسأرفض القائمة إن خالفتها):",
    "- لا تتكرر حركة الكاميرا في لقطتين متتاليتين، ولا الزاوية، ويجب أن تتغير البيئة أو الإضاءة بينهما.",
    "- استخدم 5 حركات مختلفة على الأقل و3 زوايا مختلفة على الأقل، وبيئات متنوعة من القائمة.",
    `- تدرّج الإضاءة مع القصة: بداية ليلية أو غروب أو غائمة، وفي اللجوء إلى الله سماء الليل أو النجوم، وإضاءة اللقطة الأخيرة من: ${RELIEF_LIGHTS.join("، ")}.`,
    recent.length ? `- تجنب تكرار ترتيب الحلقتين السابقتين (بيئة/إضاءة/حركة لكل لقطة):\n${recent.join("\n")}` : "",
    "",
    'أخرج JSON فقط: {"title":"عنوان حتى 55 حرفاً","description":"جملتان تصفان الحلقة","shots":[{"text":"","description":"","environment":"","lighting":"","camera":{"move":"","angle":""},"extras":[],"highlights":["",""]}]}',
    previousErrors?.length ? `\nأخطاء محاولتك السابقة، صححها كلها:\n${previousErrors.map((e) => `- ${e}`).join("\n")}` : "",
  ].filter((l) => l !== "").join("\n");
}

function reviewerPrompt(topic, title, shots) {
  const facts = topic.facts.length ? topic.facts.map((f) => `- ${f}`).join("\n") : "- (لا حقائق معتمدة مرفقة؛ احكم بحسب المعروف المتفق عليه فقط)";
  return [
    "أنت مراجع شرعي دقيق لقصة مصوَّرة قصيرة. قارنها بالحقائق المعتمدة فقط.",
    `الموضوع: ${topic.title}`,
    "الحقائق المعتمدة:",
    facts,
    "",
    "اللقطات (التعليق الصوتي ثم وصف المشهد):",
    ...shots.map((s, i) => `${i + 1}) ${s.text}\n   المشهد: ${s.description}`),
    "",
    "تحقق من: (أ) كل معلومة في التعليق مدعومة بالحقائق المعتمدة. (ب) لا نسبة قول أو فعل لنبي غير وارد. (ج) لا آيات ولا أحاديث منقولة نصاً. (د) لا تفاصيل أو أرقام مختلقة. (هـ) أدب العبارة مع الأنبياء والصحابة. (و) لا يصوّر أي وصف مشهد شخصاً أو وجهاً أو نبياً أو صحابياً.",
    'أخرج JSON فقط: {"ok": true أو false, "issues": ["..."]}. إن شككت في أي نقطة فاجعل ok=false.',
  ].join("\n");
}

// ───────────── التحقق البرمجي ─────────────
const FORBIDDEN = /[﴿﴾«»]|رواه|قال رسول الله|قال النبي|اكتب الحمد لله/;
const PEOPLE = /(وجه|وجوه|ملامح|يظهر (النبي|الرجل|رجل|شخص|امرأة|الصحابي)|صورة (النبي|الصحابي)|يجسّد|تمثيل (النبي|الصحابي))/;
const STOP = new Set(["عليه", "عليها", "السلام", "التي", "الذي", "حتى", "كانت", "فيها", "رغم", "ثم"]);

export function validateShots(raw, topic, recentSequences = []) {
  const errors = [];
  const title = String(raw?.title || "").trim();
  const description = String(raw?.description || "").trim();
  if (!title) errors.push("العنوان مفقود");
  if (!description) errors.push("وصف الحلقة مفقود");
  if (title.length > 70) errors.push("العنوان أطول من 70 حرفاً");
  if (description.length > 400) errors.push("وصف الحلقة أطول من 400 حرف");
  if (FORBIDDEN.test(title) || FORBIDDEN.test(description)) errors.push("العنوان أو الوصف يحتوي اقتباساً أو عبارة ممنوعة");

  const list = Array.isArray(raw?.shots) ? raw.shots : [];
  const n = list.length;
  if (n < SHOT_LIMITS.count[0] || n > SHOT_LIMITS.count[1]) {
    errors.push(`عدد اللقطات ${n} والمسموح ${SHOT_LIMITS.count[0]} إلى ${SHOT_LIMITS.count[1]}`);
  }
  const settings = SETTINGS[topic.id] || ENVIRONMENTS;
  const texts = applyHonorificsLines(list.map((s) => sanitizeLine(s?.text)));
  const shots = [];
  let total = 0;
  list.forEach((r, i) => {
    const tag = `لقطة ${i + 1}`;
    const text = texts[i];
    const desc = String(r?.description || "").trim();
    const env = String(r?.environment || "");
    const light = String(r?.lighting || "");
    const move = String(r?.camera?.move || "");
    const angle = String(r?.camera?.angle || "");
    if (!text) errors.push(`${tag}: التعليق مفقود`);
    if (!desc) errors.push(`${tag}: الوصف مفقود`);
    if (!ENVIRONMENTS.includes(env)) errors.push(`${tag}: بيئة غير معروفة "${env}"`);
    else if (!settings.includes(env)) errors.push(`${tag}: البيئة "${env}" ليست من بيئات هذه القصة (${settings.join("، ")})`);
    if (!LIGHTINGS.includes(light)) errors.push(`${tag}: إضاءة غير معروفة "${light}"`);
    if (!MOVES.includes(move)) errors.push(`${tag}: حركة كاميرا غير معروفة "${move}"`);
    if (!ANGLES.includes(angle)) errors.push(`${tag}: زاوية غير معروفة "${angle}"`);
    const w = wordCount(text);
    total += w;
    if (w < SHOT_LIMITS.accept[0] || w > SHOT_LIMITS.accept[1]) errors.push(`${tag}: عدد الكلمات ${w} والمسموح ${SHOT_LIMITS.accept[0]} إلى ${SHOT_LIMITS.accept[1]}`);
    if (FORBIDDEN.test(text) || FORBIDDEN.test(desc)) errors.push(`${tag}: اقتباس أو عبارة ممنوعة`);
    if (/[a-zA-Z]{3,}/.test(text)) errors.push(`${tag}: كلمات غير عربية في التعليق`);
    if (PEOPLE.test(desc)) errors.push(`${tag}: الوصف يصوّر شخصاً أو وجهاً (ممنوع؛ رموز الطبيعة فقط)`);
    const plain = stripTashkeel(text);
    let hl = (Array.isArray(r?.highlights) ? r.highlights : []).map((x) => stripTashkeel(String(x).trim())).filter((x) => x && plain.includes(x)).slice(0, 3);
    if (!hl.length) hl = wordList(text).map(trimPunct).filter((x) => x.length >= 4 && !STOP.has(x)).slice(0, 2);
    shots.push({
      text,
      description: desc,
      environment: env,
      lighting: light,
      camera: { move, angle },
      extras: (Array.isArray(r?.extras) ? r.extras : []).filter((x) => EXTRAS.includes(x)).slice(0, 2),
      highlightWords: hl,
    });
  });
  if (total > SHOT_LIMITS.totalMax) errors.push(`مجموع الكلمات ${total} ويتجاوز ${SHOT_LIMITS.totalMax} (طول الصوت)`);
  if (n && total < SHOT_LIMITS.totalMin) errors.push(`مجموع الكلمات ${total} وأقل من ${SHOT_LIMITS.totalMin}`);

  // قواعد التنويع بين اللقطات المتتالية
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1];
    const b = shots[i];
    if (a.camera.move === b.camera.move) errors.push(`لقطة ${i} و${i + 1}: حركة الكاميرا نفسها (${b.camera.move})`);
    if (a.camera.angle === b.camera.angle) errors.push(`لقطة ${i} و${i + 1}: الزاوية نفسها (${b.camera.angle})`);
    if (a.environment === b.environment && a.lighting === b.lighting) errors.push(`لقطة ${i} و${i + 1}: البيئة والإضاءة نفسهما`);
  }
  if (shots.length >= SHOT_LIMITS.count[0]) {
    if (new Set(shots.map((s) => s.camera.move)).size < 5) errors.push("يجب استخدام 5 حركات كاميرا مختلفة على الأقل");
    if (new Set(shots.map((s) => s.camera.angle)).size < 3) errors.push("يجب استخدام 3 زوايا مختلفة على الأقل");
    const need = Math.min(4, settings.length);
    if (new Set(shots.map((s) => s.environment)).size < need) errors.push(`يجب استخدام ${need} بيئات مختلفة على الأقل`);
    if (!RELIEF_LIGHTS.includes(shots[shots.length - 1].lighting)) errors.push(`إضاءة اللقطة الأخيرة يجب أن تكون من: ${RELIEF_LIGHTS.join("، ")}`);
  }

  // ألا تشبه الحلقة آخر الحلقات
  const sig = shots.map(shotKey);
  let worst = { pos: 0, set: 0 };
  recentSequences.forEach((prev, k) => {
    const sim = similarity(sig, prev);
    if (sim.pos > worst.pos) worst.pos = sim.pos;
    if (sim.set > worst.set) worst.set = sim.set;
    if (sim.pos > SIMILARITY.pos || sim.set > SIMILARITY.set) {
      errors.push(`الحلقة تشبه الحلقة السابقة رقم ${k + 1} (تطابق مواضع ${Math.round(sim.pos * 100)}%، تشابه مجموعة ${Math.round(sim.set * 100)}%): غيّر البيئات والإضاءات والحركات`);
    }
  });
  return { errors, title, description, shots, total, similarity: worst };
}

// ───────────── التشكيل: يحسّن نطق الصوت. الشاشة تُجرّد التشكيل تلقائياً ─────────────
const MARKS = /[\u064B-\u0652]/g;
const LETTERS = /[\u0621-\u064A]/g;
const norm = (t) => stripTashkeel(t).replace(/\s+/g, " ").trim();

export function diacriticsLookReal(text) {
  const letters = (String(text).match(LETTERS) || []).length;
  const marks = (String(text).match(MARKS) || []).length;
  return letters > 0 && marks / letters >= 0.6;
}

function diacritizePrompt(obj, previousErrors) {
  return [
    "شكّل النصوص العربية التالية تشكيلاً كاملاً ودقيقاً كما تُقرأ بالفصحى السليمة (الشدة والتنوين وحركة آخر الكلمة وحروف المد).",
    "ممنوع منعاً باتاً تغيير أي حرف أو كلمة أو ترتيب أو علامة ترقيم، ولا تضف ولا تحذف شيئاً: التغيير الوحيد المسموح هو إضافة الحركات.",
    "اكتب لفظ الجلالة وأسماء الأنبياء والأعلام بتشكيلها الصحيح.",
    "أخرج JSON فقط بنفس المفاتيح تماماً.",
    previousErrors?.length ? `أخطاء المحاولة السابقة، صححها:\n${previousErrors.map((e) => `- ${e}`).join("\n")}` : "",
    JSON.stringify(obj),
  ].filter(Boolean).join("\n");
}

// يُرجع مصفوفة النصوص المشكَّلة، أو null إن تعذر (فيُستخدم النص بلا تشكيل مع تنبيه)
export async function diacritizeLines(lines, ask = gemini) {
  const keys = lines.map((_, i) => `l${i + 1}`);
  const obj = Object.fromEntries(keys.map((k, i) => [k, lines[i]]));
  let errors = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = parseJson((await ask(diacritizePrompt(obj, errors), { temperature: 0 })).text);
      const out = [];
      const bad = [];
      keys.forEach((k, i) => {
        const v = String(res?.[k] || "").trim();
        if (norm(v) !== norm(lines[i])) bad.push(`${k}: تغيّرت الحروف أو الكلمات (يجب إضافة الحركات فقط)`);
        else if (!diacriticsLookReal(v)) bad.push(`${k}: التشكيل ناقص (يجب تشكيل كل كلمة)`);
        out.push(v);
      });
      if (!bad.length) return out;
      errors = bad.slice(0, 6);
      console.warn(`⚠️ تشكيل، محاولة ${attempt}: ${bad.slice(0, 3).join(" | ")}`);
    } catch (e) {
      errors = [e.message];
      console.warn(`⚠️ تشكيل، محاولة ${attempt}: ${e.message}`);
    }
  }
  return null;
}

// قصة عامة آمنة (بلا أحداث) تُستخدم فقط إن فعّلت ALLOW_TEMPLATE_FALLBACK=1
function genericShots() {
  const S = (text, environment, lighting, move, angle, extras = []) => ({
    text, description: `${ENV_AR[environment]} بـ${LIGHT_AR[lighting]}، ${MOVE_AR[move]}.`, environment, lighting, camera: { move, angle }, extras, highlightWords: [],
  });
  const shots = [
    S("هل ضاقت بك الدنيا يوما؟", "desert", "dusk", "push-in", "wide"),
    S("وظننت أنه لا مخرج", "mountains", "overcast", "pan-left", "low", ["fog"]),
    S("تشتد المواقف وتتزاحم الظنون", "sea", "moonlight", "tilt-up", "eye"),
    S("ويبدو الطريق مسدودا", "cave", "cave-glow", "orbit-right", "high", ["rays"]),
    S("لكن القلب المؤمن لا ييأس", "night-sky", "starlight", "pull-out", "close"),
    S("يلجأ إلى الله بالدعاء", "palm", "moonlight", "crane-up", "wide", ["stars"]),
    S("ويحسن الظن بربه", "desert", "starlight", "pan-right", "low"),
    S("فيأتي الفرج من حيث لا تحتسب", "mountains", "dawn", "push-in", "eye", ["clouds"]),
    S("وينشرح الصدر بعد الضيق", "dawn", "golden-hour", "orbit-left", "wide", ["birds"]),
    S("اللهم اجعل لنا من كل ضيق مخرجا", "dawn", "midday", "tilt-down", "high"),
  ];
  return { title: "ومن ضاقت به الدنيا", description: "تأمل قصير في معنى اللجوء إلى الله وقت الضيق وحسن الظن به.", shots };
}

// ───────────── بناء الملفات ─────────────
export function buildFiles(topic, ep) {
  const j = JSON.stringify;
  const verse = topic.ayah ? { ayah: topic.ayah.text, ref: topic.ayah.ref } : null;
  const shortTitle = `${ep.title.slice(0, 70)} 🤍 #حكايا_الإيمان`.slice(0, 100);
  const voice = ep.shots.map((s) => s.voice || s.text);

  const shotsTs = ep.shots
    .map(
      (s, i) => `  {
    id: ${j(s.id)},
    text: ${j(voice[i])},
    caption: ${j(stripTashkeel(s.text))},
    description: ${j(s.description)},
    environment: ${j(s.environment)},
    lighting: ${j(s.lighting)},
    camera: { move: ${j(s.camera.move)}, angle: ${j(s.camera.angle)} },
    extras: ${j(s.extras)},
    seed: ${s.seed},
    highlightWords: ${j(s.highlightWords)},${s.showVerse ? "\n    showVerse: true," : ""}${s.showCta ? "\n    showCta: true," : ""}
  },`
    )
    .join("\n");

  const tsContent = `export interface EpisodeCue {
  id: string;
  startSec: number;
  endSec: number;
  durationInFrames: number;
  text: string;
  headline: string;
  supportingText?: string;
  highlightWords: string[];
  visualTheme: "hook99" | "shock100" | "path" | "judgment" | "mercy";
  showSourceNote?: boolean;
}

export type ArtKind =
  | "cliff" | "whale" | "prayer" | "dawn"
  | "cave" | "sea" | "ship" | "fire" | "well" | "desert" | "palm" | "night";

export interface EpisodeScene {
  id: string;
  headline: string;
  supportingText?: string;
  badgeText?: string;
  art?: ArtKind;
  narration: string;
  durationInFrames: number;
  highlightWords: string[];
  visualTheme: "hook99" | "shock100" | "path" | "judgment" | "mercy";
  showSourceNote?: boolean;
}

export type Environment =
  | "desert" | "mountains" | "cave" | "sea" | "ship"
  | "fire" | "well" | "palm" | "night-sky" | "dawn";
export type Lighting =
  | "moonlight" | "starlight" | "dawn" | "golden-hour" | "firelight"
  | "cave-glow" | "overcast" | "dusk" | "midday";
export type CameraMove =
  | "push-in" | "pull-out" | "pan-left" | "pan-right"
  | "tilt-up" | "tilt-down" | "crane-up" | "orbit-left" | "orbit-right";
export type CameraAngle = "low" | "eye" | "high" | "wide" | "close";
export type Extra = "birds" | "clouds" | "fog" | "embers" | "dust" | "stars" | "rays";

export interface EpisodeShot {
  id: string;
  text: string;
  caption?: string;
  description: string;
  environment: Environment;
  lighting: Lighting;
  camera: { move: CameraMove; angle: CameraAngle; intensity?: number };
  extras?: Extra[];
  seed: number;
  highlightWords: string[];
  showVerse?: boolean;
  showCta?: boolean;
}

export interface HikayaEpisodeProps {
  seriesTitle: string;
  channelHandle: string;
  episodeTitle: string;
  ctaText: string;
  sourceLabel: string;
  audioSrc: string;
  fps: number;
  width: number;
  height: number;
  palette: {
    primary: string;
    accent: string;
    background: string;
    ink: string;
  };
  cues: EpisodeCue[];
  scenes: EpisodeScene[];
  shots?: EpisodeShot[];
  verse?: { ayah: string; ref: string };
}

export const FPS = 30;

export const cues: EpisodeCue[] = [];

export const scenes: EpisodeScene[] = [];

export const shots: EpisodeShot[] = [
${shotsTs}
];

export const episodeProps: HikayaEpisodeProps = {
  seriesTitle: "حكايا الإيمان",
  channelHandle: "@hikaya-aliman",
  episodeTitle: ${j(shortTitle)},
  ctaText: "اكتب الحمد لله إن أراح هذا قلبك",
  sourceLabel: ${j(`حكايا الإيمان — ${topic.title}${topic.ayah ? ` — ${topic.ayah.ref}` : ""}`)},
  audioSrc: "speech.wav",
  fps: FPS,
  width: 1080,
  height: 1920,
  palette: {
    primary: "#1E3A5F",
    accent: "#E0A938",
    background: "#F6EFE4",
    ink: "#151922",
  },
  cues,
  scenes,
  shots,
  verse: ${verse ? j(verse) : "undefined"},
};

export const TOTAL_DURATION_IN_FRAMES = 1050;
`;

  const description = [
    ep.title,
    "",
    ep.description,
    "",
    ...(topic.ayah ? [`﴿${topic.ayah.text}﴾ [${topic.ayah.ref}]`, ""] : []),
    'اكتب "الحمد لله" إن أراح هذا قلبك، واشترك في القناة لتصلك قصة جديدة.',
    "",
    `${BASE_TAGS} ${topic.tags || ""}`.trim(),
  ].join("\n");
  const metadataContent = [`TITLE: ${shortTitle}`, "", "DESCRIPTION:", description].join("\n");
  return { tsContent, metadataContent, shortTitle };
}

export function buildStoryboard(topic, ep, extra = {}) {
  const words = ep.shots.map((s) => wordCount(s.text));
  const secs = (w) => (w / 2).toFixed(1);
  const lines = [
    `# القصة المصوَّرة: ${topic.title}`,
    "",
    `- **عدد اللقطات:** ${ep.shots.length} | **الكلمات:** ${words.reduce((a, b) => a + b, 0)} | **المدة التقديرية:** ${secs(words.reduce((a, b) => a + b, 0))} ثانية`,
    `- **بذرة الحلقة:** ${extra.runSeed ?? ""} (تغيّر أشكال الجبال والنجوم والكثبان في كل حلقة)`,
    "",
  ];
  ep.shots.forEach((s, i) => {
    lines.push(`### لقطة ${i + 1} — ≈${secs(words[i])} ثانية`);
    lines.push(`- **التعليق:** ${s.text}`);
    lines.push(`- **الوصف:** ${s.description}`);
    lines.push(`- **البيئة:** ${ENV_AR[s.environment]} | **الإضاءة:** ${LIGHT_AR[s.lighting]}`);
    lines.push(`- **حركة الكاميرا:** ${MOVE_AR[s.camera.move]} | **الزاوية:** ${ANGLE_AR[s.camera.angle]}${s.extras?.length ? ` | **مؤثرات:** ${s.extras.join("، ")}` : ""}`);
    if (s.showVerse && topic.ayah) lines.push(`- **على الشاشة:** ﴿${topic.ayah.text}﴾ — ${topic.ayah.ref}`);
    lines.push("");
  });
  return lines.join("\n");
}

// ───────────── التشغيل ─────────────
async function main() {
  console.log("🎬 [كاتب المحتوى] بدأ تأليف القصة المصوَّرة...");
  const history = safeReadJson(historyPath, { episodes: [] });
  const requested = (process.env.TOPIC || "").trim();
  const { topic, source } = pickTopic(requested, history);
  console.log(`📌 الموضوع: ${topic.title} (${source === "rotation" ? "اختاره الكاتب بالتناوب" : source === "requested-matched" ? "طلبته أنت وله حقائق معتمدة" : "طلبته أنت ولا حقائق معتمدة له: تشدد المراجعة"})`);

  const recentSequences = (history.episodes || []).slice(0, 5).map((e) => e.signature).filter((s) => Array.isArray(s) && s.length);
  const runSeed = Number(process.env.WRITER_SEED) || (Date.now() % 2147483647);
  const report = { createdAt: new Date().toISOString(), topicId: topic.id, source, attempts: 0, reviewer: null, usedGemini: false, model: null, runSeed };

  let ep = null;
  try {
    let errors = [];
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !ep; attempt++) {
      report.attempts = attempt;
      const gen = await gemini(directorPrompt(topic, errors, recentSequences), { temperature: attempt === 1 ? 0.8 : attempt === 2 ? 0.5 : 0.3 });
      report.model = gen.model;
      let parsed;
      try { parsed = parseJson(gen.text); } catch (e) { errors = [e.message]; console.warn(`⚠️ محاولة ${attempt}: ${e.message}`); continue; }
      const v = validateShots(parsed, topic, recentSequences);
      report.similarity = v.similarity;
      if (v.errors.length) { errors = v.errors.slice(0, 12); console.warn(`⚠️ محاولة ${attempt}: ${v.errors.slice(0, 4).join(" | ")}${v.errors.length > 4 ? ` (+${v.errors.length - 4})` : ""}`); continue; }

      let verdict = null;
      for (let r = 1; r <= 3 && !verdict; r++) {
        try { verdict = parseJson((await gemini(reviewerPrompt(topic, v.title, v.shots), { temperature: 0 })).text); }
        catch (e) { console.warn(`⚠️ تعذرت المراجعة (${r}): ${e.message}`); await sleep(2000); }
      }
      report.reviewer = verdict;
      if (!verdict) { errors = ["تعذرت مراجعة القصة تقنياً"]; break; }
      if (verdict.ok !== true) {
        errors = (verdict.issues || ["رفض المراجع القصة"]).map((i) => `المراجع: ${i}`);
        console.warn(`⚠️ المراجع رفض محاولة ${attempt}: ${errors.join(" | ")}`);
        continue;
      }
      ep = { title: v.title, description: v.description, shots: v.shots, total: v.total };
      report.usedGemini = true;
    }
    if (!ep) throw new Error(`لم تُعتمد قصة بعد ${MAX_ATTEMPTS} محاولات. آخر الملاحظات: ${errors.join(" | ")}`);
  } catch (err) {
    if (process.env.ALLOW_TEMPLATE_FALLBACK === "1") {
      console.warn(`⚠️ ${err.message}\n   سيُستخدم النص العام الاحتياطي (ALLOW_TEMPLATE_FALLBACK=1).`);
      const g = genericShots();
      ep = { title: g.title, description: g.description, shots: g.shots, total: g.shots.reduce((a, s) => a + wordCount(s.text), 0) };
      report.fallback = true;
    } else {
      report.error = err.message;
      fs.writeFileSync(writerReportPath, JSON.stringify(report, null, 2), "utf8");
      console.error(`❌ [كاتب المحتوى] لن تُكتب قصة غير موثوقة: ${err.message}`);
      console.error("   لم يتغير src/episodeProps.ts. تحقق من GEMINI_API_KEY، أو أعد التشغيل.");
      process.exit(1);
    }
  }

  // معرّفات وبذور فريدة لكل لقطة (تضمن أن شكل الحلقة لا يطابق ما قبلها حتى لو تكرر الموضوع)
  ep.shots.forEach((s, i) => {
    s.id = `shot-${String(i + 1).padStart(2, "0")}`;
    s.seed = (hash32(`${topic.id}:${runSeed}:${i}`) % 2147483000) + 1;
  });
  // الآية تظهر عند لحظة اللجوء إلى الله (لقطة سماء الليل الأقرب إلى 60% من القصة)، ثم اللقطة التالية
  if (topic.ayah) {
    const n = ep.shots.length;
    const target = Math.round(0.62 * (n - 1));
    let idx = target;
    let best = 99;
    ep.shots.forEach((s, i) => {
      if (s.environment === "night-sky" && i < n - 1 && Math.abs(i - target) < best) { best = Math.abs(i - target); idx = i; }
    });
    ep.shots[idx].showVerse = true;
    if (idx + 1 < n - 1) ep.shots[idx + 1].showVerse = true;
  }
  ep.shots[ep.shots.length - 1].showCta = true;

  // تشكيل النص للصوت (الشاشة تعرض نصاً بلا تشكيل)
  const voice = await diacritizeLines(ep.shots.map((s) => s.text));
  if (voice) {
    ep.shots.forEach((s, i) => { s.voice = voice[i]; });
    report.diacritized = true;
  } else {
    report.diacritized = false;
    console.warn("⚠️ تعذر التشكيل الموثوق: سيُستخدم النص بلا تشكيل (قد يتأثر النطق).");
  }

  const built = buildFiles(topic, ep);
  fs.writeFileSync(propsPath, built.tsContent, "utf8");
  fs.writeFileSync(metadataPath, built.metadataContent, "utf8");
  const storyboard = buildStoryboard(topic, ep, { runSeed });
  fs.writeFileSync(storyboardPath, storyboard, "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, storyboard + "\n"); } catch { /* تجاهل */ }
  }

  const signature = ep.shots.map(shotKey);
  report.totalWords = ep.total;
  report.shots = ep.shots.length;
  report.signature = signature;
  fs.writeFileSync(writerReportPath, JSON.stringify(report, null, 2), "utf8");

  history.episodes = Array.isArray(history.episodes) ? history.episodes : [];
  history.episodes.unshift({ createdAt: report.createdAt, topicId: topic.id, topic: topic.title, title: built.shortTitle, totalFrames: 1050, runSeed, signature });
  history.episodes = history.episodes.slice(0, 50);
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");

  console.log(`✅ تم تحديث src/episodeProps.ts: ${ep.shots.length} لقطة، ${ep.total} كلمة (≈${(ep.total / 2).toFixed(0)} ثانية)`);
  console.log(`📝 العنوان: ${built.shortTitle}`);
  console.log("📄 العنوان والوصف في out/metadata.txt، والقصة المصورة في out/storyboard.md");
}

import { fileURLToPath } from "node:url";
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
