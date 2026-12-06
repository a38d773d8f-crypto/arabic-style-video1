#!/usr/bin/env node
// Technical inspector for Hikaya: checks a rendered video before publishing.
// Usage: node scripts/inspect-video.mjs out/output.mp4
// Exit code 1 = the video must NOT be published.

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const file = process.argv[2] || 'out/output.mp4';
const problems = [];
const warnings = [];
const notes = [];

function run(cmd, args, encoding = 'utf8') {
  return spawnSync(cmd, args, { encoding, maxBuffer: 512 * 1024 * 1024 });
}

function finish() {
  const lines = [];
  lines.push(problems.length ? '❌ فشل فحص الفيديو' : '✅ اجتاز الفيديو الفحص');
  notes.forEach((n) => lines.push('• ' + n));
  problems.forEach((p) => lines.push('⛔ ' + p));
  warnings.forEach((w) => lines.push('⚠️ ' + w));
  const text = lines.join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  }
  process.exit(problems.length ? 1 : 0);
}

// 1) file exists and is not tiny
if (!fs.existsSync(file)) {
  problems.push('الملف غير موجود: ' + file);
  finish();
}
const size = fs.statSync(file).size;
notes.push('الحجم: ' + (size / 1048576).toFixed(2) + ' MB');
if (size < 100 * 1024) problems.push('حجم الفيديو صغير جداً، غالباً الريندر فشل.');

// 2) streams and duration
const probe = run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
let meta;
try {
  meta = JSON.parse(probe.stdout);
} catch {
  problems.push('تعذّر قراءة الفيديو (ملف تالف).');
  finish();
}
const v = (meta.streams || []).find((s) => s.codec_type === 'video');
const a = (meta.streams || []).find((s) => s.codec_type === 'audio');
const duration = Number(meta.format && meta.format.duration) || 0;
notes.push('المدة: ' + duration.toFixed(1) + ' ثانية');

if (!v) {
  problems.push('لا يوجد مسار فيديو.');
} else {
  notes.push('الأبعاد: ' + v.width + '×' + v.height);
  if (v.width !== 1080 || v.height !== 1920) warnings.push('الأبعاد ليست 1080×1920 (عمودي).');
}
if (duration < 5) problems.push('المدة قصيرة جداً.');
if (duration > 180) warnings.push('المدة أطول من 3 دقائق.');

// 3) audio: must exist and must not be silent
if (!a) {
  problems.push('لا يوجد مسار صوت في الفيديو.');
} else {
  const vol = run('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-']).stderr || '';
  const mean = parseFloat((vol.match(/mean_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  const max = parseFloat((vol.match(/max_volume:\s*(-?[\d.]+) dB/) || [])[1]);
  notes.push('مستوى الصوت: متوسط ' + mean + ' dB، أعلى ' + max + ' dB');
  if (Number.isNaN(max) || max < -45) {
    problems.push('الصوت صامت تماماً (لا كلام ولا موسيقى).');
  } else {
    if (mean < -35) warnings.push('الصوت منخفض جداً.');
    const sil = run('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'silencedetect=noise=-40dB:d=1', '-f', 'null', '-']).stderr || '';
    let silent = 0;
    for (const m of sil.matchAll(/silence_duration:\s*([\d.]+)/g)) silent += parseFloat(m[1]);
    if (duration > 0 && silent / duration > 0.4) {
      warnings.push('أكثر من 40% من المدة صمت (' + silent.toFixed(0) + ' ثانية).');
    }
  }
}

// 4) blank frames: sample 1 frame per second, flag frames with no visual content
const W = 64;
const H = 114;
const raw = run('ffmpeg', ['-v', 'error', '-i', file, '-an', '-vf', 'fps=1,scale=' + W + ':' + H + ',format=gray', '-f', 'rawvideo', '-'], 'buffer');
const buf = raw.stdout || Buffer.alloc(0);
const fsz = W * H;
const n = Math.floor(buf.length / fsz);
if (n > 0) {
  let blank = 0;
  let lastContent = -1;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < fsz; j++) sum += buf[i * fsz + j];
    const mean = sum / fsz;
    let sq = 0;
    for (let j = 0; j < fsz; j++) sq += (buf[i * fsz + j] - mean) ** 2;
    const std = Math.sqrt(sq / fsz);
    if (std < 1.5) blank++;
    else lastContent = i;
  }
  const tail = n - 1 - lastContent;
  notes.push('إطارات فارغة: ' + blank + ' من ' + n);
  if (lastContent === -1) {
    problems.push('كل الإطارات فارغة.');
  } else if (tail >= 3) {
    problems.push('المحتوى المرئي ينتهي عند الثانية ' + (lastContent + 1) + ' بينما مدة الفيديو ' + duration.toFixed(0) + ' ثانية.');
  } else if (blank / n > 0.15) {
    problems.push('أكثر من 15% من الإطارات فارغة (' + blank + ' ثانية).');
  }
}

finish();
