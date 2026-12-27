# عقد التواصل السحابي (CLOUD_CONTRACT.md)

وثيقة المزامنة السحابية الرسمية لمنصة **مختبر البطل أناناس V9-A** مع Google Apps Script وجدول Google Sheets.

> **تحذير أمني:** ممنوع تمامًا كتابة رابط Google Apps Script أو أي مفتاح API أو رمز `cloudToken` داخل الكود العام أو الملفات المرفوعة إلى GitHub. يُحفظ الرابط محليًا فقط داخل `ananas:v1` في `localStorage`.

## 1. مفاتيح التخزين المحلي (`localStorage`) — V9-A المعزولة

تُعزَل جميع بيانات التطبيق تحت مفتاح واحد موحّد: **`ananas:v1`**:
```json
{
  "schema": 1,
  "migratedFrom": "v8",
  "migratedAt": "YYYY-MM-DD",
  "studentId": "stu_...",
  "state": { ... },
  "leitner": { "schema": 1, "skills": {}, "session": { "date": "YYYY-MM-DD", "queue": [], "pos": 0, "answered": 0, "correct": 0 } },
  "cloud": { "config": {}, "queue": [], "history": [] }
}
```
- **ترحيل آمن وتلقائي:** يقرأ التطبيق أي بيانات V8/V7 قديمة فقط إذا كان `ananas:v1` غير موجود (`raw === null`)، وينقلها تلقائيًا دون حذف أو تغيير أي معرّف درس (`lessonId`).
- **حماية التلف (`readOnly`):** إذا فشل `JSON.parse` تُحفظ نسخة `ananas:v1:corrupt:<timestamp>`. وإذا كان رقم `schema` غير معروف يُضبط `readOnly = true` ولا تُمس البيانات الموجودة.
- **التوقيت المحلي فقط:** جميع التواريخ بصيغة `YYYY-MM-DD` بالتوقيت المحلي للجهاز دون استخدام `toISOString()`.

## 2. رابط المشاركة عبر واتساب (`?cloud=` — بتأكيد ولي الأمر فقط)
```text
https://<host>/<path>/?cloud=<APPS_SCRIPT_EXEC_URL>&student=<STUDENT_NAME>
```
- يقبل التطبيق **فقط** الروابط المطابقة حرفيًا لنمط:
  `^https://script\.google\.com/macros/s/[\w-]+/exec$`
- **تأكيد إلزامي:** لا يتم استبدال أو حفظ رابط السحابة إلا بعد موافقة ولي الأمر عبر نافذة تأكيد واضحة، ويُمسح `cloudToken` القديم تلقائيًا عند تغيير الرابط حتى لا يُرسل إلى خادم جديد.
- **تنظيف شريط العنوان:** تُزال معاملات `?cloud=` و`?sync=` و`?student=` فورًا عبر `history.replaceState`.
- لا يضمّن `copyShareableWhatsAppLink()` الرمز السري `cloudToken` داخل الرابط أبدًا.

## 3. الحفظ في السحابة (`POST`) — تحقق صارم من JSON
- **الطريقة:** `POST` إلى `cloudConfig.url`
- **الترويسة:** `Content-Type: text/plain;charset=utf-8` (لتجنب preflight في Google Apps Script)
- **التحقق الصارم من الاستجابة:** لا يُعدّ الحفظ ناجحًا إلا إذا كان **`res.ok === true` و`data?.ok === true`** بعد تحليل JSON؛ حتى لا تُحذف بيانات لم تُحفظ إذا أعاد الخادم صفحة خطأ HTML بحالة HTTP 200.
- **طابور الأوفلاين المصفوفي:** يُحتفظ بالحمولة الأصلية الكاملة (مع `eventId` و`mode: 'final_session'`) داخل `ananas:v1 → .cloud.queue` (مصفوفة حتى 50 عنصرًا). وعند نجاح إرسال عنصر، يُعاد قراءة الطابور ويُحذف **ذلك العنصر فقط** حسب `eventId` حتى لا يضيع أي حدث أُضيف أثناء الإرسال.
- **منع امتلاء `localStorage`:** لا تُرسل كائنات `state` أو `leitner` داخل حمولة السحابة أو الطابور؛ النسخة الاحتياطية الكاملة تتم عبر زر «📥 تصدير JSON».
- **منع الحفظ في وضع التجربة:** إذا كان `parentTestMode === true` لا يُرسَل أي شيء للسحابة ولا يُكتب في التخزين الدائم.

### حقول الـ Payload المرسلة (`POST`)
```json
{
  "version": "9-a",
  "studentId": "stu_...",
  "eventId": "evt_...",
  "lessonId": "religion.u1.l1",
  "student": "أنس (أناناس)",
  "studentName": "أنس (أناناس)",
  "sessionId": "2026-12-27_التقدم الشامل",
  "sessionTitle": "التقدم الشامل V9-A — الصف الثالث الابتدائي",
  "overallPct": 0,
  "arabicPct": 0,
  "writingPct": 0,
  "mathPct": 0,
  "englishPct": 0,
  "religionPct": 0,
  "discoverPct": 0,
  "summary": "V9-A | دين:0% عربي:0% حساب:0% إنجليزي:0% تأسيس:0%",
  "obstacles": "لا توجد عقبات",
  "stars": 0,
  "mode": "autosave"
}
```

## 4. وضع الكتابة فقط (Write-Only) والاسترجاع المشروط (`GET`)
- **افتراضيًا: Write-Only.** طلب `action=load` معطّل ما لم يُدخل ولي الأمر رمزًا سريًا `cloudToken` محليًا في إعدادات السحابة (لا يُكتب في المستودع أبدًا).
- يعيد `doGet` افتراضيًا: `{"ok":true,"mode":"write-only"}`.
- عند تفعيل الاسترجاع عبر `READ_TOKEN` في Script Properties، يُدمج التقدم بأعلى قيمة فقط لكل درس دون مسح أي درس ودون استبدال `studentId` المحلي.

## 5. حماية Formula Injection ونموذج Google Apps Script الآمن
- **Client + Server:** تُعقَّم كل قيمة نصية بشكل متكرر (`sanitizeDeep` في `js/cloud.js` و`safeCell` في `.gs`) بإضافة `'` قبل أي نص يبدأ بـ (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **استجابة JSON دائمة في `doPost`:** وجود `try / catch` يضمن إرجاع `{ ok: true }` أو `{ ok: false, error: ... }` دائمًا كـ JSON دون صفحة خطأ HTML أبدًا.

```javascript
function safeCell(v) {
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  var s = String(v === undefined || v === null ? '' : v);
  if (/^[\s\t\r]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Events') || ss.insertSheet('Events');
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'timestamp', 'version', 'studentId', 'eventId', 'lessonId',
        'overallPct', 'religionPct', 'arabicPct', 'mathPct', 'englishPct', 'stars', 'mode'
      ]);
    }
    var evId = safeCell(body.eventId || '');
    if (evId && sheet.getLastRow() >= 2) {
      var ids = sheet.getRange(2, 4, sheet.getLastRow() - 1, 1).getValues().flat();
      if (ids.includes(evId)) {
        return jsonOut({ ok: true, duplicate: true });
      }
    }
    var tz = ss.getSpreadsheetTimeZone() || 'Africa/Cairo';
    var localStamp = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow([
      localStamp,
      safeCell(body.version || '9-a'),
      safeCell(body.studentId || ''),
      evId,
      safeCell(body.lessonId || ''),
      Number(body.overallPct || 0),
      Number(body.religionPct || 0),
      Number(body.arabicPct || 0),
      Number(body.mathPct || 0),
      Number(body.englishPct || 0),
      Number(body.stars || 0),
      safeCell(body.mode || 'autosave')
    ]);
    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function doGet(e) {
  var expected = PropertiesService.getScriptProperties().getProperty('READ_TOKEN') || '';
  var supplied = (e && e.parameter && e.parameter.token) ? String(e.parameter.token) : '';
  if (!expected || supplied !== expected) {
    return jsonOut({ ok: true, mode: 'write-only' });
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Events');
    if (!sheet || sheet.getLastRow() < 2) {
      return jsonOut({ ok: true, history: [] });
    }
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    var history = rows.slice(-30).map(function(r) {
      return {
        timestamp: safeCell(r[0]),
        version: safeCell(r[1]),
        studentId: safeCell(r[2]),
        eventId: safeCell(r[3]),
        lessonId: safeCell(r[4]),
        overallPct: Number(r[5] || 0),
        religionPct: Number(r[6] || 0),
        arabicPct: Number(r[7] || 0),
        mathPct: Number(r[8] || 0),
        englishPct: Number(r[9] || 0),
        stars: Number(r[10] || 0),
        mode: safeCell(r[11])
      };
    });
    return jsonOut({ ok: true, history: history });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
```
