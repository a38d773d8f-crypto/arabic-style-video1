import sys
from TTS.api import TTS

text_file, ref_wav, out_wav = sys.argv[1], sys.argv[2], sys.argv[3]
with open(text_file, encoding="utf-8") as f:
    text = f.read().strip()

# تقسيم النص إلى مقاطع قصيرة (~150 حرف) لتجنب تقطيع الجمل الطويلة
words, chunks, cur = text.split(), [], ""
for w in words:
    if len(cur) + len(w) > 150:
        chunks.append(cur.strip())
        cur = ""
    cur += " " + w
if cur.strip():
    chunks.append(cur.strip())

tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2")
wav = []
for c in chunks:
    wav += tts.tts(text=c, speaker_wav=ref_wav, language="ar", speed=1.1)

tts.synthesizer.save_wav(wav=wav, path=out_wav)
