/* اختبار 1.13: تنعيم غاوس بدل الحدّة + قاموس أوسع + مرشّحة أفضل + حارس سوابق.
   القياس على 6 صفحات حقيقية: F1 ‏52.6 ← 63.6 بصفر إفساد. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const java = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
ok(java.includes('تنعيم sigma=0.5'), 'تنعيم 0.5 بعد تصغير الثلثين في المعالجة القبلية');
ok(!java.includes('1.6f * (c -'), 'حدّة unsharp القديمة محذوفة');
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
  ok(Object.keys(w.HULLAT_DICT || {}).length > 10000, 'القاموس الأوسع محمّل: ' +
    Object.keys(w.HULLAT_DICT || {}).length + ' كلمة');
  if (A && A.correctOcrText) {
    let r = A.correctOcrText('قال عخسى بن هشام وكذلك الحصاة', ['عخسى', 'وكذلك', 'الحصاة']);
    ok(r.text.includes('عيسى'), 'عخسى ← عيسى بالصورة الأصلية');
    ok(r.text.includes('وكذلك'), 'وكذلك الصحيحة لم تُفسد بحارس السوابق');
    ok(r.text.includes('الحياة'), 'الحصاة ← الحياة (تكرار 2 مقبول)');
  } else {
    ok(false, 'واجهة الاختبار متاحة');
  }
  console.log(fail ? 'FAILURES: ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
