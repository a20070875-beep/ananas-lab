# قائمة الأصوات البشرية الإنجليزية المطلوبة (`audio/human/en/`)

هذا الملف مرجع سريع لولي الأمر. جميع مفاتيح `engp.*` مُستبعدة تمامًا من `tools/tts.py`، وتُقرأ مباشرةً من `audio/human/en/` عبر [phonemes-map.json](../data/phonemes-map.json).

## ✅ جاهز ومحمي بالفعل (5 حروف علة قصيرة)
| # | المفتاح | الملف | الصوت / المثال |
|---|---------|-------|----------------|
| ✓ | `en.human.v.a` | `audio/human/en/ipa_vowel_a.mp3` | short a — `ant, cat` |
| ✓ | `en.human.v.e` | `audio/human/en/ipa_vowel_e.mp3` | short e — `egg, pen` |
| ✓ | `en.human.v.i` | `audio/human/en/ipa_vowel_i.mp3` | short i — `pin, sit` |
| ✓ | `en.human.v.o` | `audio/human/en/ipa_vowel_o.mp3` | short o — `dog, pot` |
| ✓ | `en.human.v.u` | `audio/human/en/ipa_vowel_u.mp3` | short u — `sun, cup` |

## 🎙️ المطلوب إضافته (31 صوتًا أساسيًا باللهجة الأمريكية — بصوت رجل واضح وبدون إضافة حركة زائدة)

### أولًا: السواكن الأساسية (18 صوتًا)
| # | المفتاح | اسم الملف داخل `audio/human/en/` | المثال والإرشاد النطقي |
|---|---------|----------------------------------|------------------------|
| 1 | `engp.b` | `b.mp3` | **b** — `bag, bat` (صوت مجهور قصير بدون "buh") |
| 2 | `engp.d` | `d.mp3` | **d** — `dad, dog` (نقر لطيف قصير بدون "duh") |
| 3 | `engp.f` | `f.mp3` | **f** — `fan, fish` (هواء ناعم مستمر ~0.6s) |
| 4 | `engp.g` | `g.mp3` | **g** — `go, leg` (جيم مصرية قاسية قصيرة بدون "guh") |
| 5 | `engp.h` | `h.mp3` | **h** — `hat, hen` (نَفَس هواء هادئ قصير) |
| 6 | `engp.j` | `j.mp3` | **j** — `jam, jump` (صوت خاطف قصير) |
| 7 | `engp.k` | `k.mp3` | **k** — `cat, kit` (صوت همسي قصير بدون "kuh") |
| 8 | `engp.l` | `l.mp3` | **l** — `leg, lamp` (صوت مستمر ~0.6s) |
| 9 | `engp.m` | `m.mp3` | **m** — `map, moon` (ميم مستمرة ~0.6s) |
| 10 | `engp.n` | `n.mp3` | **n** — `net, pan` (نون مستمرة ~0.6s) |
| 11 | `engp.p` | `p.mp3` | **p** — `pan, pin` (نفخة هواء قوية بدون "puh") |
| 12 | `engp.r` | `r.mp3` | **r** — `red, rain` (راء أمريكية مستمرة بدون حركة) |
| 13 | `engp.s` | `s.mp3` | **s** — `sun, sat` (سين مستمرة ناعمة ~0.6s) |
| 14 | `engp.t` | `t.mp3` | **t** — `tap, ten` (نقر خفيف قصير بدون "tuh") |
| 15 | `engp.v` | `v.mp3` | **v** — `van, vet` (اهتزاز مستمر ~0.6s) |
| 16 | `engp.w` | `w.mp3` | **w** — `web, win` (انزلاق شفوي قصير) |
| 17 | `engp.y` | `y.mp3` | **y** — `yes, yellow` (ياء انزلاقية قصيرة) |
| 18 | `engp.z` | `z.mp3` | **z** — `zip, zoo` (أزيز مستمر ~0.6s) |

### ثانيًا: الأصوات المركّبة Digraphs (5 أصوات)
| # | المفتاح | اسم الملف داخل `audio/human/en/` | المثال والإرشاد النطقي |
|---|---------|----------------------------------|------------------------|
| 19 | `engp.sh` | `sh.mp3` | **sh** — `ship, fish` (شين مستمرة ناعمة ~0.6s) |
| 20 | `engp.ch` | `ch.mp3` | **ch** — `chat, chip` (صوت تش خاطف قصير) |
| 21 | `engp.th_unv` | `th_unv.mp3` | **th مهموس (ث)** — `thumb, thin` (هواء فقط ~0.6s) |
| 22 | `engp.th_v` | `th_v.mp3` | **th مجهور (ذ)** — `this, that` (مع اهتزاز ~0.6s) |
| 23 | `engp.ng` | `ng.mp3` | **ng** — `ring, king` (صوت أنفي مستمر ~0.6s) |

### ثالثًا: فرق العلة الطويلة والمركّبة و Bossy R (8 أصوات)
| # | المفتاح | اسم الملف داخل `audio/human/en/` | المثال والإرشاد النطقي |
|---|---------|----------------------------------|------------------------|
| 24 | `engp.oo_short` | `oo_short.mp3` | **short oo** — `book, look` (صوت نقي قصير) |
| 25 | `engp.oo_long` | `oo_long.mp3` | **long oo** — `moon, blue, new` (صوت نقي طويل) |
| 26 | `engp.oi` | `oi.mp3` | **oi / oy** — `coin, boy` (صوت مزدوج واضح) |
| 27 | `engp.ow_diph` | `ow_diph.mp3` | **ow / ou** — `cow, cloud` (صوت مزدوج واضح) |
| 28 | `engp.au` | `au.mp3` | **au / aw** — `saw, draw` (نطق أمريكي واضح) |
| 29 | `engp.ar` | `ar.mp3` | **ar** — `car, star` (راء أمريكية ملوّنة) |
| 30 | `engp.or` | `or.mp3` | **or** — `corn, horn` (راء أمريكية ملوّنة) |
| 31 | `engp.ur` | `ur.mp3` | **ur / er / ir** — `fur, her, bird` (راء أمريكية ملوّنة) |

---

## 🔄 الأصوات المربوطة تلقائيًا (لا تحتاج ملفات مستقلة)
- **الحروف الطويلة (Long Vowels):** `a_e, e_e, i_e, o_e, u_e, ai, ay, ee, ea, y_long_e, igh, ie, y_long_i, oa, ow_long` تُربط تلقائيًا بأسماء الحروف `engn.a..engn.u`.
- **الأسماء البديلة (Aliases):** `c→k`, `ck→k`, `ph→f`, `wh→w`, `kn→n`, `wr→r`, `mb→m`, `ce→s`, `ge→j`, `tch→ch`, `dge→j`, `ff→f`, `ll→l`, `ss→s`, `zz→z`, `ue→oo_long`, `ew→oo_long`, `er→ur`, `ir→ur`, `aw→au`, `oy→oi`, `ou→ow_diph`.
- **التتابعات المركّبة (Sequences):** `bl, cl, fl, pl, gl, sl, br, cr, dr, fr, gr, pr, tr, sm, sn, sp, st, sk, sw, str, nd, nt, mp, nk, x→[k,s], qu→[k,w]` تُشغَّل تلقائيًا بالتتابع عبر عنصر `<audio>` واحد مشترك متوافق مع iOS Safari.

> بمجرد وضع أي ملف MP3 بالاسم المطابق داخل `audio/human/en/`، يكتشفه `tools/tts.py` و`tools/validate.py` تلقائيًا، ويمنحه الأولوية الدائمة في `manifest.json` دون أن يكتب فوقه أبدًا.
