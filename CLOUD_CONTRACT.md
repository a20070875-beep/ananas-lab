# عقد التواصل السحابي (CLOUD_CONTRACT.md)

تم استخراج هذا العقد حرفيًا من النسخة الاحتياطية الدائمة [v7/index.html](file:///D:/ananas-lab/v7/index.html) لضمان توافق **مختبر البطل أناناس V8** بنسبة ١٠٠٪ مع نفس Google Apps Script وجدول Google Sheets دون أي كسر للتوافق.

> **تحذير أمني:** ممنوع تمامًا كتابة رابط Google Apps Script أو أي مفتاح API داخل الكود العام أو الملفات المرفوعة إلى GitHub. يُحفظ الرابط محليًا فقط داخل `localStorage` أو يُمرَّر عبر رابط واتساب عند الاستخدام.

## 1. مفاتيح التخزين المحلي (`localStorage`)

| الغرض | مفتاح V7 الأصلي | مفتاح V8 (مع قراءة احتياطية متوافقة) |
|---|---|---|
| إعدادات السحابة | `ananas_v7_cloud_config` | يقرأ بالترتيب: `ananas_v8_cloud_config` → `ananas_v7_cloud_config` → `ananas_v6_cloud_config` → `ananas_v5_cloud_config`، ويحفظ في `ananas_v8_cloud_config` و`ananas_v7_cloud_config` |
| حالة التقدم المحلي | `ananas_v7_local_state` | `ananas_v8_local_state` (مع الاحتفاظ بحالة V7 دون مسحها) |
| قائمة الانتظار دون إنترنت | `ananas_v7_offline_queue` | `ananas_v8_offline_queue` |
| سجل الجلسات المسترجع | `ananas_v7_cloud_history` | `ananas_v8_cloud_history` |

### بنية كائن الإعدادات (`cloudConfig`)
```json
{
  "url": "",
  "studentName": "أنس (أناناس)",
  "sessionTitle": "التقدم الشامل V8 — الصف الثالث الابتدائي",
  "autoSave": true
}
```

## 2. الاستيراد التلقائي من رابط واتساب (Query Parameters)
عند فتح التطبيق عبر رابط مشاركة:
```text
https://<host>/<path>/?cloud=<APPS_SCRIPT_EXEC_URL>&student=<STUDENT_NAME>
```
- يقبل المعامل `cloud` أو `sync` كرابط Google Apps Script Web App URL.
- يقبل المعامل `student` كاسم البطل.
- تُحفَظ القيم تلقائيًا في `localStorage` عند الفتح.
- تُنشئ دالة `copyShareableWhatsAppLink()` نفس الصيغة تمامًا (`${origin}${pathname}?cloud=...&student=...`) مع الحفاظ على التوافق الكامل مع أي متصفح أو جهاز.

## 3. الحفظ في السحابة (`POST`)
- **الطريقة:** `POST` إلى `cloudConfig.url`
- **الترويسة:** `Content-Type: text/plain;charset=utf-8` (لتجنب preflight في Google Apps Script)
- **خطة بديلة (Fallback):** في حال فشل `fetch` العادي بسبب CORS، يُعاد الإرسال باستخدام `mode: 'no-cors'`.
- **الحالة دون إنترنت أو عند الفشل:** يُخزَّن الـ payload داخل `QUEUE` ويُعاد إرساله تلقائيًا عند عودة حدث `online`.
- **التوقيت:** حفظ تلقائي مؤجل (`debounce`) بعد `2200ms` في وضع اللعب الفعلي، وحفظ فوري عند `mode: 'final_session'`.
- **منع الحفظ في وضع التجربة:** إذا كان `parentTestMode === true` لا يُرسَل أي شيء للسحابة ولا يُكتب في التخزين الدائم.

### حقول الـ Payload (نفس حقول V7 + إضافات V8 المتوافقة)
```json
{
  "version": "8",
  "lessonId": "religion.u1.l1",
  "student": "أنس (أناناس)",
  "studentName": "أنس (أناناس)",
  "sessionId": "2026-12-25_التقدم الشامل",
  "sessionTitle": "التقدم الشامل V8 — الصف الثالث الابتدائي",
  "overallPct": 0,
  "arabicPct": 0,
  "writingPct": 0,
  "mathPct": 0,
  "englishPct": 0,
  "religionPct": 0,
  "discoverPct": 0,
  "summary": "V8 | عربي:0% كتابة:0% حساب:0% إنجليزي:0% دين:0% اكتشف:0%",
  "obstacles": "لا توجد عقبات",
  "stars": 0,
  "mode": "autosave",
  "state": {}
}
```
> جميع الحقول الجديدة (`version`, `lessonId`) إضافية ولا تغيّر أسماء أو أنواع أي حقل أصلي في V7.

## 4. الاسترجاع من السحابة (`GET`)
- **الطلب:**
```text
GET <cloudConfig.url><?&>action=load&student=<encodeURIComponent(studentName)>
```
- **الاستجابة المتوقعة (JSON):**
```json
{
  "history": [
    {
      "timestamp": "2026-12-25T20:00:00.000Z",
      "date": "2026-12-25",
      "overallPct": 75,
      "arabicPct": 60,
      "mathPct": 80,
      "englishPct": 70
    }
  ],
  "latestState": {}
}
```
- يعرض جدول السجل الحقول: `timestamp || date`, `overallPct`, `arabicPct`, `mathPct`, `englishPct`.
- **اختبار الاتصال:** نفس طلب `GET` مع التحقق من `res.ok`.

## 5. إضافات التحصين والأمان في V8 (Pre-Publish Hardening)
- **`studentId`**: معرّف عشوائي ثابت يُولَّد محليًا (`stu_...`) ويُحفَظ في `localStorage` (`ananas_v8_student_id`).
- **`eventId`**: معرّف فريد لكل عملية مزامنة (`evt_...`) لمنع تكرار تسجيل نفس الحدث في Google Sheets.
- **نموذج Google Apps Script الآمن (للكتابة فقط + `LockService` دون إرجاع بيانات أي طالب):**
```javascript
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Events') || ss.insertSheet('Events');
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'timestamp', 'version', 'studentId', 'eventId', 'lessonId',
        'overallPct', 'religionPct', 'arabicPct', 'mathPct', 'englishPct', 'stars', 'mode'
      ]);
    }
    // منع التكرار عبر eventId
    const evId = String(body.eventId || '');
    if (evId) {
      const ids = sheet.getRange(2, 4, Math.max(1, sheet.getLastRow() - 1), 1).getValues().flat();
      if (ids.includes(evId)) {
        return ContentService.createTextOutput(JSON.stringify({ ok: true, duplicate: true }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }
    sheet.appendRow([
      new Date().toISOString(),
      String(body.version || '8'),
      String(body.studentId || ''),
      evId,
      String(body.lessonId || ''),
      Number(body.overallPct || 0),
      Number(body.religionPct || 0),
      Number(body.arabicPct || 0),
      Number(body.mathPct || 0),
      Number(body.englishPct || 0),
      Number(body.stars || 0),
      String(body.mode || 'autosave')
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  // وضع الكتابة فقط: لا يُرجِع بيانات أي طالب للعموم لحماية الخصوصية
  return ContentService.createTextOutput(JSON.stringify({ ok: true, mode: 'write-only' }))
    .setMimeType(ContentService.MimeType.JSON);
}
```
> عند استخدام وضع الكتابة فقط (Write-Only)، يعتمد التقدم الشخصي على الحفظ المحلي + زر «📥 تصدير / 📤 استيراد التقدم (JSON)» داخل إعدادات ولي الأمر.
