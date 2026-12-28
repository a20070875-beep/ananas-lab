# Protected Human English Phoneme Audio (`audio/human/en/`)

Files in this directory are verified, isolated human IPA vowel recordings sourced from Wikimedia Commons (CC BY-SA 3.0) and normalized with FFmpeg (24 kHz mono MP3, 64 kbps, `-14 LUFS`).

`tools/tts.py` MUST NOT overwrite or delete files in `audio/human/`.

- `ipa_vowel_a.mp3` — `/æ/` (`File:Near-open front unrounded vowel.ogg`, CC BY-SA 3.0)
- `ipa_vowel_e.mp3` — `/ɛ/` (`File:Open-mid front unrounded vowel.ogg`, CC BY-SA 3.0)
- `ipa_vowel_i.mp3` — `/ɪ/` (`File:Near-close near-front unrounded vowel.ogg`, CC BY-SA 3.0)
- `ipa_vowel_o.mp3` — `/ɒ/` (`File:Open back rounded vowel.ogg`, CC BY-SA 3.0)
- `ipa_vowel_u.mp3` — `/ʌ/` (`File:Open-mid back unrounded vowel.ogg`, CC BY-SA 3.0)

Consonant IPA files on Wikimedia Commons (`s`, `t`, `f`, `g`, etc.) were inspected and intentionally excluded because they are spoken as vowel-consonant syllables (`"sa, asa"`, `"ta, ata"`, `"afa"`, `"aga"`) rather than pure isolated phonics sounds.
