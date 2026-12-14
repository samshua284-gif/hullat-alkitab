/* اختبار 1.11: نسخ نص الصفحة كاملًا من أوله بجمل متصلة، وذاكرة OCR
   بإصدار الإعدادات الحالية لا القديمة (شكوى Hilal صفحة 31) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
const JAVA = process.env.HOME + '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* نص صفحة كاملة كما يخرج من ocrBitmap: أسطر مكسّرة بفواصل الصفحة */
const PAGE = [
  'دروس العلم في المساجد، وبدأ يأنس بذكر الله ويتحين',
  'الأوقات لكي يخلو بالله ويناجيه.',
  '',
  'نظر صاحبنا بعد فترة من هذا التغيير إلى دنياه، فوجد',
  'أنه قد أصبح يرضى بالقليل، ووجد البركة في هذا',
  'القليل، وبدلاً من أن يتعامل مع الأسباب وكل أمره لله؛',
  'واثقًا أن الرزق بيده.',
  '',
  'وتذكر صاحبنا حديث رسول الله: يؤتى بأنعم',
  'أهل الدنيا من أهل النار فيصبغ في النار صبغة ثم يقال',
  'له: يابن آدم هل رأيت خيرًا قط؟ هل مر بك نعيم قط؟',
  'فيقول: لا والله يارب.. ويؤتى بأشد الناس بؤسًا في الدنيا',
  'من أهل الجنة فيصبغ صبغة في الجنة فيقال له: يا ابن آدم',
  'هل رأيت بؤسًا قط؟ هل مر بك من شدة قط؟ فيقول: لا والله',
  'يارب ما مر بي بؤس قط، ولا رأيت شدة قط.',
  '',
  'رواه مسلم.'
].join('\n');

function boot() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {}; const calls = { copied: null };
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'reskha.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfPageText: (id, page, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ text: PAGE, low: [] })), 5),
    copyText: (text, cb) => { calls.copied = text; setTimeout(() => w.HullatCallback(cb, true, 'نُسخ'), 5); },
    pdfDelete: () => {}, pdfOcrDone: () => {},
    sharePdf: (id, t, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return { w, calls };
}

(async () => {
  const java = fs.readFileSync(JAVA, 'utf8');
  ok(/new File\(getFilesDir\(\), "ocr-v7"\)/.test(java),
     'ذاكرة OCR بإصدار الإعدادات الحالية (لا صفحات ما قبل 1.5/1.7)');
  ok(!/new File\(getFilesDir\(\), "ocr"\)/.test(java), 'لا رجوع لمجلد الذاكرة القديم');

  const { w, calls } = boot();
  const A = w.HullatApp;

  // وصل الجمل: لا تكسير بفواصل أسطر الصفحة، والفقرات منفصلة
  const reflowed = A.reflowOcrText(PAGE);
  ok(reflowed.startsWith('دروس العلم في المساجد'), 'النص يبدأ من أول الصفحة');
  ok(reflowed.includes('ويتحين الأوقات لكي يخلو بالله ويناجيه.'),
     'الجملة المكسّرة سطرين صارت متصلة');
  ok(reflowed.includes('يقال له: يابن آدم هل رأيت خيرًا قط؟'),
     'جملة الحديث متصلة عبر الأسطر');
  ok(reflowed.split('\n\n').length === 4, 'الفقرات الأربع منفصلة كما في الأصل');
  ok(!/\n(?!\n)/.test(reflowed.replace(/\n\n/g, '')) || reflowed.split('\n').length === 7,
     'لا أسطر مكسّرة داخل الفقرة');
  const wordsIn = PAGE.split(/\s+/).filter(Boolean).length;
  const wordsOut = reflowed.split(/\s+/).filter(Boolean).length;
  ok(wordsOut === wordsIn, 'لا كلمة فُقدت في الوصل (' + wordsOut + '/' + wordsIn + ')');
  ok(A.reflowOcrText('## عنوان الفصل\nأول سطر\nثاني سطر') ===
     'عنوان الفصل\nأول سطر ثاني سطر', 'العنوان منفصل والمتن موصول');

  // ورقة النسخ من الواجهة: كاملة من أولها، معروضة من أولها، وتُنسخ موصولة
  const doc = w.document;
  // استيراد كتاب PDF وفتحه ثم زر نسخ النص
  const importBtn = [...doc.querySelectorAll('button')].find(b => /استيراد كتاب/.test(b.textContent));
  ok(!!importBtn, 'زر الاستيراد موجود');
  importBtn.click(); await sleep(30);
  const book = [...doc.querySelectorAll('.book')].find(b => /reskha/.test(b.textContent));
  ok(!!book, 'الكتاب المستورد في المكتبة');
  book.click(); await sleep(30);
  doc.querySelector('#pdfCopyBtn').click(); await sleep(30);
  const ta = doc.querySelector('#copyPageText');
  ok(!!ta, 'ورقة نسخ النص مفتوحة');
  ok(ta.value.startsWith('دروس العلم'), 'الورقة تعرض النص من أول الصفحة لا نصفها الأسفل');
  ok(ta.value.includes('رواه مسلم'), 'آخر الصفحة موجود');
  ok(ta.scrollTop === 0, 'المربع ممرَّر لأوله لا لوسطه');
  ok(/نص الصفحة كاملًا/.test(doc.body.textContent), 'إعلان اكتمال النص وعدد كلماته');
  doc.querySelector('#copyPageAll').click(); await sleep(30);
  ok(calls.copied && calls.copied.startsWith('دروس العلم') &&
     calls.copied.includes('ويتحين الأوقات'),
     'المنسوخ للحافظة كامل موصول الجمل');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
