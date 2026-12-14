/* اختبار 1.64: قياس تحسينات قراءة الصور على 8 صفحات معروفة النص
   (مقامات مشكّلة ٣٠/٦٠/٢٠٠، شمائل ٣٠/٦٠/١٢٠، صفحة حقوق نشر
   كالتي في لقطة Hilal، صفحة حديثة؛ 599 كلمة، خط الأنابيب كاملًا).
   المعتمد: تصغير الصفحة لثلثي عرضها + تنعيم sigma=0.5 (F1 الكلمات
   75.7 ← 78.1، الصحيحة 417 ← 447، صفحة الحقوق كاملة كما كانت)
   + قاموس كلمات حديثة شائعة + فصل الكلمات الملتصقة.
   المرفوض بأرقامه: الحدة وحدها (79.9 لكن صفحة الحقوق 100 ← 98
   وشمائل ١٢٠ نزلت)، PSM غير 6، الحشو الأبيض، Otsu، التكبير. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const java = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
ok(java.includes('int nw = 1333'), 'تصغير الصفحة لثلثي عرضها قبل القراءة');
ok(java.includes('2 * 0.5 * 0.5'), 'تنعيم sigma=0.5 بعد التصغير');
ok(java.includes('"ocr-v7"'), 'ذاكرة OCR بإصدار جديد فتُعاد القراءة بالإعدادات المقاسة');

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const A = w.HullatApp;
  ok(!!(A && A.correctOcrText), 'واجهة المصحّح متاحة');
  if (A && A.correctOcrText) {
    /* صفحة حقوق النشر في لقطة Hilal كما خرجت مشوّهة */
    const shot = 'جميع الحقوق محموظة الطبع الأولى للناشر رقم الأيداع الترقيم الدولة ' +
      'دار التوربييع والنشر مصس السيدة زينب ش يورسعيد فاكس مكتبة السيدة ميدانالسيدة زينئب';
    const r = A.correctOcrText(shot, shot.split(' '));
    ok(r.text.includes('محفوظة') && r.text.includes('بورسعيد') && r.text.includes('مصر'),
      'المشوّهة تُصحّح: محموظة ويورسعيد ومصس');
    ok(r.text.includes('الحقوق') && r.text.includes('رقم') && r.text.includes('فاكس') &&
       r.text.includes('مكتبة') && r.text.includes('للناشر'),
      'الصحيحة لا تُفسَد: الحقوق ورقم وفاكس ومكتبة وللناشر');
    ok(r.text.includes('ميدان السيدة') && r.text.includes('زينب'),
      'الملتصقة تُفصل: ميدانالسيدة ← ميدان السيدة');
    const r2 = A.correctOcrText('قال عخسى بن هشام وكذلك الحصاة', ['عخسى', 'وكذلك', 'الحصاة']);
    ok(r2.text.includes('عيسى') && r2.text.includes('وكذلك') && r2.text.includes('الحياة'),
      'تصحيحات التراث باقية بلا إفساد');
  }
  console.log(fail ? 'FAILURES: ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
