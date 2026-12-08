// كاتب محتوى "حكايا الإيمان" — يؤلف سيناريو حقيقياً بـ Gemini (الباقة المجانية).
// ضمانات الدقة: حقائق معتمدة لكل موضوع + الآية تُعرض من قائمة مدقَّقة (لا يولّدها النموذج)
// + مراجعة ثانية للسيناريو + مرشحات برمجية. وعند الشك يفشل الكاتب ولا ينشر معلومة غير موثوقة.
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
const historyPath = path.join(analyticsDir, "episodes-history.json");
const writerReportPath = path.join(outDir, "writer-report.json");

const MAX_ATTEMPTS = 3;
// ask: ما نطلبه من النموذج (ضيق). accept: ما نقبله فعلاً (واسع، لأن النموذج يخطئ في عدّ الكلمات بكلمة أو اثنتين).
// المجموع هو الحد الصارم لأنه يحدد طول الصوت (نحو كلمتين في الثانية والفيديو 35 ثانية).
const LIMITS = {
  ask: { hook: [6, 11], tension: [14, 22], turning: [12, 19], relief: [10, 17], total: 62 },
  accept: { hook: [5, 13], tension: [12, 26], turning: [10, 22], relief: [9, 20] },
  total: 66,
  totalMin: 40,
};
const BASE_TAGS = "#حكايا_الإيمان #قصص_الأنبياء #حسن_الظن_بالله #راحة_القلب #Shorts";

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

// خطة الرسوم لكل قصة: رسم لكل مشهد من الأربعة (ضيق، شدة، لجوء، فرج) وشارة قصيرة فوقه.
// لا وجوه ولا أشخاص: رموز طبيعية فقط (لا يُصوَّر الأنبياء ولا الصحابة).
const VISUAL_PLAN = {
  yunus: { art: ["night", "whale", "prayer", "dawn"], badges: ["لحظة ضيق", "ثلاث ظلمات", "نداء الدعاء", "نور الفرج"] },
  ayyub: { art: ["night", "night", "prayer", "dawn"], badges: ["لحظة ضيق", "بلاء وصبر", "نداء الدعاء", "كشف الضر"] },
  musa_sea: { art: ["desert", "sea", "prayer", "dawn"], badges: ["طريق الخروج", "البحر أمامهم", "اليقين", "النجاة"] },
  ibrahim_fire: { art: ["night", "fire", "prayer", "dawn"], badges: ["قوم وأصنام", "النار", "التوكل", "برداً وسلاماً"] },
  yusuf: { art: ["desert", "well", "night", "dawn"], badges: ["غيرة الإخوة", "الجب", "الصبر", "التمكين"] },
  yaqub: { art: ["night", "night", "prayer", "dawn"], badges: ["حزن وفقد", "الصبر الجميل", "الشكوى لله", "اللقاء"] },
  musa_madyan: { art: ["desert", "well", "prayer", "dawn"], badges: ["خروج خائف", "ماء مدين", "دعاء الحاجة", "الفرج"] },
  maryam: { art: ["night", "palm", "prayer", "dawn"], badges: ["المخاض والوحدة", "النخلة", "التوكل", "الطمأنينة"] },
  zakariyya: { art: ["night", "night", "prayer", "dawn"], badges: ["الشيب والكبر", "نداء خفي", "دعاء خفي", "البشارة"] },
  nuh: { art: ["sea", "ship", "prayer", "dawn"], badges: ["دعوة طويلة", "السفينة", "الثبات", "النجاة"] },
  khidr: { art: ["sea", "ship", "night", "dawn"], badges: ["رحلة العلم", "السفينة والغلام", "الصبر", "حكمة خفية"] },
  hijra: { art: ["desert", "cave", "night", "dawn"], badges: ["الهجرة", "غار ثور", "لا تحزن", "السكينة"] },
  kahf: { art: ["desert", "cave", "prayer", "dawn"], badges: ["فتية الإيمان", "الكهف", "دعاء الرحمة", "الثبات"] },
  umm_musa: { art: ["night", "sea", "prayer", "dawn"], badges: ["خوف الأم", "اليم", "ربط على القلب", "رده إليها"] },
  adam: { art: ["night", "night", "prayer", "dawn"], badges: ["الجنة والنهي", "الوسوسة", "التوبة", "القبول"] },
};
const GENERIC_PLAN = { art: ["night", "night", "prayer", "dawn"], badges: ["لحظة ضيق", "اشتداد الكرب", "نداء الدعاء", "نور الفرج"] };

// أسماء الأنبياء وما يلحقها عند أول ذكر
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
export function applyHonorifics(parts) {
  const seen = new Set();
  const names = new Map(HONORIFICS);
  const out = {};
  for (const key of ["hook", "tension", "turning", "relief"]) {
    const tokens = String(parts[key] || "").split(/(\s+)/);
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
    out[key] = tokens.join("");
  }
  return out;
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

function writerPrompt(topic, previousErrors) {
  const hasFacts = topic.facts.length > 0;
  const factsBlock = hasFacts
    ? topic.facts.map((f) => `- ${f}`).join("\n")
    : "- (لا توجد حقائق معتمدة مرفقة لهذا الموضوع: اكتب فقط ما هو مشهور ومتفق عليه، وإن لم تكن متأكداً من تفصيل فاتركه واكتب بصيغة عامة.)";
  return [
    'أنت كاتب سيناريو لقناة "حكايا الإيمان": فيديوهات قصيرة عمودية (نحو 30 ثانية) بنبرة هادئة دافئة تناسب الأسرة.',
    `الموضوع: ${topic.title}`,
    "الحقائق المسموح بالاعتماد عليها فقط (لا تضف غيرها):",
    factsBlock,
    topic.lesson ? `العبرة: ${topic.lesson}` : "",
    "",
    "تعليمات صارمة:",
    "1. فصحى بسيطة بلا تشكيل، جمل قصيرة تُقرأ بصوت طبيعي.",
    "2. لا تقتبس آيات ولا أحاديث ولا تنقل نصاً عن أحد (تُعرض الآية على الشاشة بشكل منفصل). لا تنسب لأي نبي قولاً أو فعلاً غير الوارد في الحقائق.",
    "3. اذكر الأنبياء بوقار واتبع اسم النبي بـ (عليه السلام) عند أول ذكر، وبـ (صلى الله عليه وسلم) لنبينا محمد، و(رضي الله عنه) للصحابي. لا تصف شكل أي نبي أو صحابي.",
    "4. لا مبالغات ولا أرقام ولا تفاصيل غير مؤكدة ولا حكم على أشخاص.",
    `5. عدد الكلمات (عدّها بدقة، وكلمات الترضّي والصلاة على النبي تُحسب): المشهد 1 (سؤال يشدّ الانتباه) من ${LIMITS.ask.hook[0]} إلى ${LIMITS.ask.hook[1]}، المشهد 2 (الشدة) من ${LIMITS.ask.tension[0]} إلى ${LIMITS.ask.tension[1]}، المشهد 3 (اللجوء والتحول) من ${LIMITS.ask.turning[0]} إلى ${LIMITS.ask.turning[1]}، المشهد 4 (الفرج والعبرة) من ${LIMITS.ask.relief[0]} إلى ${LIMITS.ask.relief[1]}. المجموع لا يتجاوز ${LIMITS.ask.total} كلمة.`,
    "6. لا تكتب جملة (اكتب الحمد لله) فالقالب يضيفها.",
    "7. كل كلمة في highlights يجب أن تكون نصاً حرفياً موجوداً داخل نص مشهدها.",
    "",
    'أخرج JSON فقط بهذا الشكل: {"title":"عنوان حتى 55 حرفاً","hook":"","tension":"","turning":"","relief":"","headlines":{"tension":"حتى 28 حرفاً","turning":"حتى 28 حرفاً","relief":"حتى 28 حرفاً"},"highlights":{"hook":["",""],"tension":["","",""],"turning":["","",""],"relief":["","",""]},"description":"جملتان تصفان الحلقة"}',
    previousErrors?.length ? `\nأخطاء محاولتك السابقة، صححها كلها:\n${previousErrors.map((e) => `- ${e}`).join("\n")}` : "",
  ].filter((l) => l !== "").join("\n");
}

function reviewerPrompt(topic, s) {
  const facts = topic.facts.length ? topic.facts.map((f) => `- ${f}`).join("\n") : "- (لا حقائق معتمدة مرفقة؛ احكم بحسب المعروف المتفق عليه فقط)";
  return [
    "أنت مراجع شرعي دقيق لسيناريو فيديو قصير. قارن السيناريو بالحقائق المعتمدة فقط.",
    `الموضوع: ${topic.title}`,
    "الحقائق المعتمدة:",
    facts,
    "",
    "السيناريو:",
    `1) ${s.hook}`,
    `2) ${s.tension}`,
    `3) ${s.turning}`,
    `4) ${s.relief}`,
    "",
    "تحقق من: (أ) كل معلومة مدعومة بالحقائق المعتمدة. (ب) لا نسبة قول أو فعل لنبي غير وارد. (ج) لا آيات ولا أحاديث منقولة نصاً. (د) لا تفاصيل أو أرقام مختلقة. (هـ) أدب العبارة مع الأنبياء والصحابة.",
    'أخرج JSON فقط: {"ok": true أو false, "issues": ["..."]}. إن شككت في أي نقطة فاجعل ok=false.',
  ].join("\n");
}

// ───────────── التحقق البرمجي ─────────────
const FORBIDDEN = /[﴿﴾«»]|رواه|قال رسول الله|قال النبي|اكتب الحمد لله/;

export function validateScript(raw, topic) {
  const errors = [];
  const s = {};
  for (const k of ["title", "hook", "tension", "turning", "relief", "description"]) {
    if (typeof raw?.[k] !== "string" || !raw[k].trim()) errors.push(`الحقل ${k} مفقود أو فارغ`);
    s[k] = String(raw?.[k] || "").trim();
  }
  s.headlines = {};
  for (const k of ["tension", "turning", "relief"]) {
    const v = String(raw?.headlines?.[k] || "").trim();
    if (!v) errors.push(`العنوان الفرعي ${k} مفقود`);
    s.headlines[k] = v.slice(0, 34);
  }
  if (errors.length) return { errors, script: s };

  Object.assign(s, applyHonorifics(s));
  let total = 0;
  for (const k of ["hook", "tension", "turning", "relief"]) {
    const n = wordCount(s[k]);
    total += n;
    const [lo, hi] = LIMITS.accept[k];
    if (n < lo || n > hi) errors.push(`عدد كلمات ${k} هو ${n} والمسموح ${lo} إلى ${hi}`);
    if (FORBIDDEN.test(s[k])) errors.push(`المشهد ${k} يحتوي اقتباساً أو عبارة ممنوعة`);
    if (/[a-zA-Z]{3,}/.test(s[k])) errors.push(`المشهد ${k} يحتوي كلمات غير عربية`);
  }
  if (total > LIMITS.total) errors.push(`المجموع ${total} كلمة ويتجاوز ${LIMITS.total}`);
  if (total < LIMITS.totalMin) errors.push(`المجموع ${total} كلمة وأقل من ${LIMITS.totalMin}`);
  if (s.title.length > 70) errors.push("العنوان أطول من 70 حرفاً");
  if (s.description.length > 400) errors.push("الوصف أطول من 400 حرف");
  if (FORBIDDEN.test(s.title) || FORBIDDEN.test(s.description)) errors.push("العنوان أو الوصف يحتوي اقتباساً أو عبارة ممنوعة");

  s.highlights = {};
  for (const k of ["hook", "tension", "turning", "relief"]) {
    const plain = stripTashkeel(s[k]);
    const given = Array.isArray(raw?.highlights?.[k]) ? raw.highlights[k] : [];
    let list = given.map((w) => stripTashkeel(String(w).trim())).filter((w) => w && plain.includes(w)).slice(0, 3);
    if (!list.length) {
      const stop = new Set(["عليه", "عليها", "السلام", "التي", "الذي", "حتى", "كانت", "فيها", "رغم", "ثم"]);
      list = wordList(s[k]).map(trimPunct).filter((w) => w.length >= 4 && !stop.has(w)).slice(0, 2);
    }
    s.highlights[k] = list;
  }
  s.totalWords = total;
  return { errors, script: s };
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

function diacritizePrompt(parts, previousErrors) {
  return [
    "شكّل النصوص العربية التالية تشكيلاً كاملاً ودقيقاً كما تُقرأ بالفصحى السليمة (الشدة والتنوين وحركة آخر الكلمة وحروف المد).",
    "ممنوع منعاً باتاً تغيير أي حرف أو كلمة أو ترتيب أو علامة ترقيم، ولا تضف ولا تحذف شيئاً: التغيير الوحيد المسموح هو إضافة الحركات.",
    "اكتب لفظ الجلالة وأسماء الأنبياء والأعلام بتشكيلها الصحيح.",
    'أخرج JSON فقط بنفس المفاتيح: {"hook":"","tension":"","turning":"","relief":""}',
    previousErrors?.length ? `أخطاء المحاولة السابقة، صححها:\n${previousErrors.map((e) => `- ${e}`).join("\n")}` : "",
    JSON.stringify(parts),
  ].filter(Boolean).join("\n");
}

// يُرجع النص المشكَّل لكل مشهد، أو null إن تعذر (فيُستخدم النص بلا تشكيل مع تنبيه)
export async function diacritizeScript(plain, ask = gemini) {
  const keys = ["hook", "tension", "turning", "relief"];
  const parts = Object.fromEntries(keys.map((k) => [k, plain[k]]));
  let errors = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = parseJson((await ask(diacritizePrompt(parts, errors), { temperature: 0 })).text);
      const out = {};
      const bad = [];
      for (const k of keys) {
        const v = String(res?.[k] || "").trim();
        if (norm(v) !== norm(plain[k])) bad.push(`المشهد ${k}: تغيّرت الحروف أو الكلمات (يجب إضافة الحركات فقط)`);
        else if (!diacriticsLookReal(v)) bad.push(`المشهد ${k}: التشكيل ناقص (يجب تشكيل كل كلمة)`);
        out[k] = v;
      }
      if (!bad.length) return out;
      errors = bad;
      console.warn(`⚠️ تشكيل، محاولة ${attempt}: ${bad.join(" | ")}`);
    } catch (e) {
      errors = [e.message];
      console.warn(`⚠️ تشكيل، محاولة ${attempt}: ${e.message}`);
    }
  }
  return null;
}

// نص عام آمن (لا قصة) يُستخدم فقط إن فعّلت ALLOW_TEMPLATE_FALLBACK=1
function genericScript(topicTitle) {
  return {
    title: topicTitle.slice(0, 55),
    hook: "هل ضاقت بك الدنيا يوما وظننت أنه لا مخرج؟",
    tension: `في ${topicTitle}، تشتد المواقف وتتزاحم الظنون، ويبدو الطريق مسدودا من كل جهة.`,
    turning: "ولكن القلب المؤمن لا ييأس؛ يلجأ إلى الله بالدعاء والاستغفار وحسن الظن به سبحانه.",
    relief: "فيأتي الفرج من حيث لا تحتسب. اللهم اجعل لنا من كل ضيق مخرجا.",
    headlines: { tension: "اشتداد الموقف وضيق الأسباب", turning: "لجوء القلب إلى الله", relief: "يأتي الفرج بإذن الله" },
    highlights: { hook: ["ضاقت", "مخرج"], tension: ["الظنون", "مسدودا"], turning: ["ييأس", "بالدعاء"], relief: ["الفرج", "مخرجا"] },
    description: "تأمل قصير في معنى اللجوء إلى الله وقت الضيق وحسن الظن به.",
    totalWords: 0,
  };
}

// ───────────── بناء الملفات ─────────────
export function buildFiles(topic, s) {
  const displayTitle = topic.title.slice(0, 38);
  const verse = topic.ayah ? `﴿${topic.ayah.text}﴾ — ${topic.ayah.ref}` : "بالدعاء وحسن الظن بالله";
  const shortTitle = `${s.title.slice(0, 70)} 🤍 #حكايا_الإيمان`.slice(0, 100);
  const j = JSON.stringify;
  const v = s.voice || s; // نص الصوت (مشكَّل إن توفر)
  const plan = VISUAL_PLAN[topic.id] || GENERIC_PLAN;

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
}

export const FPS = 30;

export const cues: EpisodeCue[] = [
  {
    id: "cue-1",
    startSec: 0,
    endSec: 3,
    durationInFrames: 90,
    text: ${j(v.hook)},
    headline: ${j(displayTitle)},
    supportingText: "توقف لحظة وتأمل",
    highlightWords: ${j(s.highlights.hook)},
    visualTheme: "hook99",
  },
  {
    id: "cue-2",
    startSec: 3,
    endSec: 15,
    durationInFrames: 360,
    text: ${j(v.tension)},
    headline: ${j(s.headlines.tension)},
    supportingText: ${j(topic.title)},
    highlightWords: ${j(s.highlights.tension)},
    visualTheme: "shock100",
  },
  {
    id: "cue-3",
    startSec: 15,
    endSec: 25,
    durationInFrames: 300,
    text: ${j(v.turning)},
    headline: ${j(s.headlines.turning)},
    supportingText: ${j(verse)},
    highlightWords: ${j(s.highlights.turning)},
    visualTheme: "path",
  },
  {
    id: "cue-4",
    startSec: 25,
    endSec: 35,
    durationInFrames: 300,
    text: ${j(v.relief)},
    headline: ${j(s.headlines.relief)},
    supportingText: "ومن ضاقت به الدنيا فليستعن بالله",
    highlightWords: ${j(s.highlights.relief)},
    visualTheme: "mercy",
    showSourceNote: true,
  },
];

export const scenes: EpisodeScene[] = [
  {
    id: "scene-1-hook",
    art: ${j(plan.art[0])},
    badgeText: ${j(plan.badges[0])},
    headline: ${j(displayTitle)},
    supportingText: "توقف لحظة وتأمل",
    narration: ${j(v.hook)},
    durationInFrames: 90,
    highlightWords: ${j(s.highlights.hook)},
    visualTheme: "hook99",
  },
  {
    id: "scene-2-tension",
    art: ${j(plan.art[1])},
    badgeText: ${j(plan.badges[1])},
    headline: ${j(s.headlines.tension)},
    supportingText: ${j(topic.title)},
    narration: ${j(v.tension)},
    durationInFrames: 360,
    highlightWords: ${j(s.highlights.tension)},
    visualTheme: "shock100",
  },
  {
    id: "scene-3-turning",
    art: ${j(plan.art[2])},
    badgeText: ${j(plan.badges[2])},
    headline: ${j(s.headlines.turning)},
    supportingText: ${j(verse)},
    narration: ${j(v.turning)},
    durationInFrames: 300,
    highlightWords: ${j(s.highlights.turning)},
    visualTheme: "path",
  },
  {
    id: "scene-4-relief",
    art: ${j(plan.art[3])},
    badgeText: ${j(plan.badges[3])},
    headline: ${j(s.headlines.relief)},
    supportingText: "ومن ضاقت به الدنيا فليستعن بالله",
    narration: ${j(v.relief)},
    durationInFrames: 300,
    highlightWords: ${j(s.highlights.relief)},
    visualTheme: "mercy",
    showSourceNote: true,
  },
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
};

export const TOTAL_DURATION_IN_FRAMES = 1050;
`;

  const description = [
    s.title,
    "",
    s.description,
    "",
    ...(topic.ayah ? [`﴿${topic.ayah.text}﴾ [${topic.ayah.ref}]`, ""] : []),
    'اكتب "الحمد لله" إن أراح هذا قلبك، واشترك في القناة لتصلك قصة جديدة.',
    "",
    `${BASE_TAGS} ${topic.tags || ""}`.trim(),
  ].join("\n");

  const metadataContent = [`TITLE: ${shortTitle}`, "", "DESCRIPTION:", description].join("\n");
  return { tsContent, metadataContent, shortTitle };
}

// ───────────── التشغيل ─────────────
async function main() {
  console.log("✍️ [كاتب المحتوى] بدأ تأليف السيناريو...");
  const history = safeReadJson(historyPath, { episodes: [] });
  const requested = (process.env.TOPIC || "").trim();
  const { topic, source } = pickTopic(requested, history);
  console.log(`📌 الموضوع: ${topic.title} (${source === "rotation" ? "اختاره الكاتب بالتناوب" : source === "requested-matched" ? "طلبته أنت وله حقائق معتمدة" : "طلبته أنت ولا حقائق معتمدة له: تشدد المراجعة"})`);

  const report = { createdAt: new Date().toISOString(), topicId: topic.id, source, attempts: 0, reviewer: null, usedGemini: false, model: null };
  let script = null;

  try {
    let errors = [];
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !script; attempt++) {
      report.attempts = attempt;
      const gen = await gemini(writerPrompt(topic, errors), { temperature: attempt === 1 ? 0.7 : attempt === 2 ? 0.4 : 0.2 });
      report.model = gen.model;
      let parsed;
      try { parsed = parseJson(gen.text); } catch (e) { errors = [e.message]; console.warn(`⚠️ محاولة ${attempt}: ${e.message}`); continue; }
      const v = validateScript(parsed, topic);
      if (v.errors.length) { errors = v.errors; console.warn(`⚠️ محاولة ${attempt}: ${v.errors.join(" | ")}`); continue; }

      // مراجعة ثانية: لا يُعتمد السيناريو إلا بموافقة المراجع
      let verdict = null;
      for (let r = 1; r <= 3 && !verdict; r++) {
        try { verdict = parseJson((await gemini(reviewerPrompt(topic, v.script), { temperature: 0 })).text); }
        catch (e) { console.warn(`⚠️ تعذرت المراجعة (${r}): ${e.message}`); await sleep(2000); }
      }
      report.reviewer = verdict;
      if (!verdict) { errors = ["تعذرت مراجعة السيناريو تقنياً"]; break; }
      if (verdict.ok !== true) {
        errors = (verdict.issues || ["رفض المراجع السيناريو"]).map((i) => `المراجع: ${i}`);
        console.warn(`⚠️ المراجع رفض محاولة ${attempt}: ${errors.join(" | ")}`);
        continue;
      }
      script = v.script;
      report.usedGemini = true;
      const voice = await diacritizeScript(script);
      if (voice) {
        script.voice = voice;
        report.diacritized = true;
      } else {
        report.diacritized = false;
        console.warn("⚠️ تعذر التشكيل الموثوق: سيُستخدم النص بلا تشكيل (قد يتأثر النطق).");
      }
    }
    if (!script) throw new Error(`لم يُعتمد سيناريو بعد ${MAX_ATTEMPTS} محاولات. آخر الملاحظات: ${errors.join(" | ")}`);
  } catch (err) {
    if (process.env.ALLOW_TEMPLATE_FALLBACK === "1") {
      console.warn(`⚠️ ${err.message}\n   سيُستخدم النص العام الاحتياطي (ALLOW_TEMPLATE_FALLBACK=1).`);
      script = genericScript(topic.title);
      report.fallback = true;
    } else {
      report.error = err.message;
      fs.writeFileSync(writerReportPath, JSON.stringify(report, null, 2), "utf8");
      console.error(`❌ [كاتب المحتوى] لن يُكتب سيناريو غير موثوق: ${err.message}`);
      console.error("   لم يتغير src/episodeProps.ts. تحقق من GEMINI_API_KEY، أو أعد التشغيل.");
      process.exit(1);
    }
  }

  const built = buildFiles(topic, script);
  fs.writeFileSync(propsPath, built.tsContent, "utf8");
  fs.writeFileSync(metadataPath, built.metadataContent, "utf8");
  report.totalWords = script.totalWords;
  fs.writeFileSync(writerReportPath, JSON.stringify(report, null, 2), "utf8");

  history.episodes = Array.isArray(history.episodes) ? history.episodes : [];
  history.episodes.unshift({ createdAt: report.createdAt, topicId: topic.id, topic: topic.title, title: built.shortTitle, totalFrames: 1050 });
  history.episodes = history.episodes.slice(0, 50);
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");

  console.log(`✅ تم تحديث src/episodeProps.ts (${script.totalWords || "؟"} كلمة)`);
  console.log(`📝 العنوان: ${built.shortTitle}`);
  console.log("📄 تم حفظ العنوان والوصف في out/metadata.txt");
}

import { fileURLToPath } from "node:url";
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
