/* اختبار 1.47: قياس تحسينات قراءة الصور على 11 صفحة حقيقية معروفة النص
   (8 متن مقامات مشكّلة، صفحتا شمائل حديثة، صفحة «رسالة من غريق»).
   المعتمد: قائمة منخفضة الثقة <80 + مرشّحة قاموس بتكرار ≥1:
   F1 الكلمات 47.8 ← 50.2 (مجموعة 1.13: 52.4 ← 56.7، تحقق جديد: 44.8 ← 45.9)
   بصفر إفساد لكلمة صحيحة في المجموعتين ولا صفحة أسوأ.
   المرفوض بأرقامه: وسيط قبل التنعيم (تحقق 44.2)، sigma=1.0 (تحقق 43.7)،
   Otsu/Sauvola/غاما/تكثيف/ترقيق/حشو/عرض 1500-3000/PSM غير 6 كلها دون الأساس،
   مسافة تحرير 2 (50.4)، عتبة ثقة <90 (إفساد كلمة) و<101 (إفساد سبع). */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const java = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
ok(java.includes('if (conf < 80f) low.put(t);'), 'قائمة منخفضة الثقة <80 للتصحيح والمراجعة');
ok(java.includes('"ocr-v6"'), 'ذاكرة OCR بإصدار جديد فتُعاد القراءة بالإعدادات المقاسة');
ok(java.includes('تنعيم غاوس خفيف sigma=0.7'), 'التنعيم 0.7 باقٍ: بدائله لم تثبت على صفحات التحقق');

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
  ok(!!(A && A.correctOcrText && A.dictCandidates), 'واجهة المصحّح متاحة');
  if (A && A.correctOcrText) {
    let r = A.correctOcrText('قال عخسى بن هشام وكذلك الحصاة', ['عخسى', 'وكذلك', 'الحصاة']);
    ok(r.text.includes('عيسى') && r.text.includes('وكذلك') && r.text.includes('الحياة'),
      'تصحيحات 1.13 باقية بلا إفساد');
    /* مرشّحة التكرار 1: كلمة وردت مرة في القاموس تُقترح لخطأ بمسافة حرف */
    const dict = w.HULLAT_DICT || {};
    const bare = s => s.replace(/[ً-ٰٟـ]/g, '').replace(/[إأآ]/g, 'ا')
      .replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^ء-يٮ-ۓ]/g, '');
    let found = null;
    for (const word of Object.keys(dict)) {
      if (dict[word] !== 1) continue;
      const b = bare(word);
      if (b.length < 5 || dict[b]) continue;
      const garbled = b.slice(0, 2) + (b[2] === 'خ' ? 'ح' : 'خ') + b.slice(3);
      if (A.dictCandidates(garbled).some(c => bare(c) === b)) { found = [garbled, word]; break; }
    }
    ok(!!found, 'مرشّحة تكرار 1 تُقترح: ' + (found ? found[0] + ' ← ' + found[1] : 'لا شيء'));
  }
  console.log(fail ? 'FAILURES: ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
