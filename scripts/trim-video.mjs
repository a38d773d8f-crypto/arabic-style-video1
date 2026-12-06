#!/usr/bin/env node
// Hikaya trimmer: cuts the empty tail of a rendered video (blank frames AND silent audio).
// It never cuts narration: it keeps everything up to the last visible content or last sound.
// Usage: node scripts/trim-video.mjs out/output.mp4
// This script never fails the workflow; on any problem it leaves the video untouched.

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const file = process.argv[2] || 'out/output.mp4';
const PAD = 0.5; // seconds kept after the last content

function run(cmd, args, encoding = 'utf8') {
  return spawnSync(cmd, args, { encoding, maxBuffer: 512 * 1024 * 1024 });
}

function say(msg) {
  console.log(msg);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, msg + '\n');
}

function lastVisibleSecond() {
  const W = 64;
  const H = 114;
  const raw = run('ffmpeg', ['-v', 'error', '-i', file, '-an', '-vf', 'fps=1,scale=' + W + ':' + H + ',format=gray', '-f', 'rawvideo', '-'], 'buffer');
  const buf = raw.stdout || Buffer.alloc(0);
  const size = W * H;
  const n = Math.floor(buf.length / size);
  let last = -1;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < size; j++) sum += buf[i * size + j];
    const mean = sum / size;
    let sq = 0;
    for (let j = 0; j < size; j++) sq += (buf[i * size + j] - mean) ** 2;
    if (Math.sqrt(sq / size) >= 1.5) last = i;
  }
  return last;
}

function lastSoundSecond(duration) {
  const out = run('ffmpeg', ['-hide_banner', '-i', file, '-vn', '-af', 'silencedetect=noise=-40dB:d=0.5', '-f', 'null', '-']).stderr || '';
  const starts = [...out.matchAll(/silence_start:\s*(-?[\d.]+)/g)].map((m) => Math.max(0, parseFloat(m[1])));
  const ends = [...out.matchAll(/silence_end:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
  if (!starts.length) return duration; // sound until the very end
  const lastStart = starts[starts.length - 1];
  const trailing = ends.length < starts.length || ends[ends.length - 1] >= duration - 0.15;
  return trailing ? lastStart : duration;
}

function main() {
  if (!fs.existsSync(file)) return say('✂️ المونتير: الملف غير موجود، تخطّى.');

  const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]).stdout);
  const duration = Number(probe.format.duration) || 0;
  const hasAudio = (probe.streams || []).some((s) => s.codec_type === 'audio');

  const lastVisible = lastVisibleSecond();
  if (lastVisible < 0) return say('✂️ المونتير: كل الإطارات فارغة، لا قص (سيتولى المفتش الرفض).');

  const visualEnd = lastVisible + 1;
  const audioEnd = hasAudio ? lastSoundSecond(duration) : 0;
  const keep = Math.min(duration, Math.max(visualEnd, audioEnd) + PAD);

  if (keep < 5) return say('✂️ المونتير: النتيجة قصيرة جداً، لا قص.');
  if (duration - keep < 1.5) return say('✂️ المونتير: لا ذيل فارغ يستحق القص (' + duration.toFixed(1) + ' ثانية).');

  const tmp = file.replace(/\.mp4$/i, '') + '.trimmed.mp4';
  const r = run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-t', keep.toFixed(2),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', tmp]);
  if (r.status !== 0 || !fs.existsSync(tmp) || fs.statSync(tmp).size < 50 * 1024) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    return say('✂️ المونتير: فشل القص، تُرك الفيديو كما هو.');
  }
  fs.renameSync(tmp, file);
  say('✂️ المونتير: قُصّ الفيديو من ' + duration.toFixed(1) + ' إلى ' + keep.toFixed(1) + ' ثانية (آخر مشهد عند ' + visualEnd + 'ث، آخر صوت عند ' + audioEnd.toFixed(1) + 'ث).');
}

try {
  main();
} catch (e) {
  console.log('✂️ المونتير: خطأ غير متوقع، تُرك الفيديو كما هو: ' + e.message);
}
