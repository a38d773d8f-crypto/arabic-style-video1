export const FPS = 30;
export const DURATION_SEC = 44.16;
export const TOTAL_FRAMES = Math.ceil(DURATION_SEC * FPS); // 1325

export type Mood = "calm" | "dark" | "fire";
export type VisualKind =
  | "timer"
  | "message"
  | "pause"
  | "anger"
  | "phone"
  | "morning"
  | "fight"
  | "shield";

export interface Cue {
  start: number;
  end: number;
  text: string;
  mood: Mood;
  visual: VisualKind;
  highlight: string[];
}

export interface HikayaProps {
  channel: string;
  audioFile: string;
  audioFile: "speech.wav";
  cues: Cue[];
}

export const HikayaProps: HikayaProps = {
  channel: "@Hikaya-aliman",
  
  cues: [
    { start: 0.0, end: 6.0, mood: "dark", visual: "timer",
      text: "أسرع قرار خسر فيه صاحبه كان في ثلاث دقائق، لا خسارة مال ولا ضياع فرصة، بل خسارة راحة بال استمرت شهوراً.",
      highlight: ["ثلاث", "دقائق", "شهوراً"] },
    { start: 6.0, end: 11.5, mood: "dark", visual: "message",
      text: "رسالة واحدة وصلت منتصف الليل، وكلمة استفزت الكبرياء، وأصابع تكتب رداً قاسياً بسرعة.",
      highlight: ["منتصف", "الليل", "استفزت"] },
    { start: 11.5, end: 15.0, mood: "fire", visual: "fight",
      text: "وزر الإرسال جاهز، وثانية واحدة تفصل بين الهدوء والانفجار.",
      highlight: ["ثانية", "الانفجار"] },
    { start: 15.0, end: 19.0, mood: "calm", visual: "pause",
      text: "توقف، تنفس، واسأل نفسك: هل هذا الرد يرفعك أم يجرك لمعركة لا رابح فيها؟",
      highlight: ["توقف", "تنفس"] },
    { start: 19.0, end: 23.0, mood: "fire", visual: "anger",
      text: "غضب اللحظة يعميك عن الصورة الكاملة، والانتصار الحقيقي أحياناً في كلمة لم تُكتب.",
      highlight: ["غضب", "الانتصار"] },
    { start: 23.0, end: 27.0, mood: "dark", visual: "phone",
      text: "مُسح الرد، وأُغلق الهاتف، ونام كما هو بقلب أخف وعقل أهدأ.",
      highlight: ["مُسح", "أُغلق"] },
    { start: 27.0, end: 31.0, mood: "calm", visual: "morning",
      text: "في الصباح تغير كل شيء، الخصم ينتظر ردة فعل ولم يجد شيئاً.",
      highlight: ["الصباح", "شيئاً"] },
    { start: 31.0, end: 34.0, mood: "calm", visual: "morning",
      text: "ومن لا يلتقط الطُعم لا يُصطاد.",
      highlight: ["يُصطاد"] },
    { start: 34.0, end: 38.5, mood: "fire", visual: "anger",
      text: "نصف معاركنا نخسرها لأننا نرد في ذروة الانفعال، وضبط النفس ليس ضعفاً بل قوة من يملك زمام نفسه.",
      highlight: ["ذروة", "ضبط", "قوة"] },
    { start: 38.5, end: 44.16, mood: "calm", visual: "shield",
      text: "قبل أن ترد، اسأل: هل يستحق السلام الداخلي أن يدفعه ثمناً؟",
      highlight: ["السلام", "الداخلي"] },
  ],
};
