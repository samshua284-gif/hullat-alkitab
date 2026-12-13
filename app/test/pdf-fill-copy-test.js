/* اختبار 1.8: منع تحديد الواجهة شاملًا، ملء صفحة PDF ارتفاع الشاشة مع
   سحب الفائض عرضًا والتقليب عند الطرف، ونسخ نص الصفحة بـ OCR */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(pageW, pageH) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  const calls = { copied: null, pageTextFor: null };
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'رسالة من غريق.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: pageW, h: pageH, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfPageText: (id, page, cb) => { calls.pageTextFor = page; setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ text:
        'الحمد لله على عباده الذين اصطفى وبعد\nفإن من مكر الشيطان أن يحاربنا بسلاحنا',
        low: [] })), 5); },
    copyText: (text, cb) => { calls.copied = text; setTimeout(() => w.HullatCallback(cb, true, 'نُسخ'), 5); },
    pdfDelete: () => {}, pdfOcrDone: () => {},
    sharePdf: (id, t, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return { w, mem, calls };
}
const drag = (w, stage, dx) => {
  const s = new w.Event('touchstart');
  s.touches = [{ clientX: 200, clientY: 400 }]; s.timeStamp = 1000;
  const m = new w.Event('touchmove');
  m.touches = [{ clientX: 200 + dx, clientY: 402 }]; m.timeStamp = 1100;
  const e = new w.Event('touchend');
  e.changedTouches = [{ clientX: 200 + dx, clientY: 402 }]; e.touches = []; e.timeStamp = 1200;
  stage.dispatchEvent(s); stage.dispatchEvent(m); stage.dispatchEvent(e);
};

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  // 1) منع التحديد شامل الواجهة، والاستثناء نص الكتاب وحقول التحرير وورقة النسخ
  ok(/body\{[^}]*-webkit-user-select:none;user-select:none\}/.test(css),
     'جسم التطبيق كله غير قابل للتحديد');
  ok(/\.sheet,\.sheet \*/.test(css) && /\.grid,\.book,\.bookcover/.test(css),
     'الأوراق وبطاقات المكتبة وأوراق الخيارات غير قابلة للتحديد');
  ok(/#bookBody\{[^}]*user-select:text/.test(css),
     'نص الكتاب المنضّد يبقى قابلًا للتحديد بالضغط المطوّل');
  ok(/input,textarea,select\{-webkit-user-select:text;user-select:text/.test(css),
     'حقول الكتابة وورقة نسخ نص الصفحة قابلة للتحديد');

  // 2) صفحة بهوامش كصفحة لقطته بعد القصّ: 913×1459 على شاشة 390×844
  const { w, calls } = boot(913, 1459);
  const d = w.document;
  const badge = () => d.getElementById('pdfBadge').textContent;
  const img = () => d.getElementById('pdfImg');
  d.getElementById('importBookBtn').click(); await sleep(60);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');
  ok(img().style.height === '844px' && img().style.top === '0px',
     'الصفحة تملأ ارتفاع الشاشة كاملًا بلا فراغ علوي/سفلي: ' + img().style.height);
  const expectW = Math.round(844 * 913 / 1459); // 528
  ok(img().style.width === expectW + 'px', 'العرض بنسبة أبعاد الصفحة مكبّرًا: ' + img().style.width);
  ok(img().style.left === (390 - expectW) + 'px',
     'البدء من يمين الصفحة (أول السطر العربي) والفائض يسارًا للسحب: ' + img().style.left);
  const cur = () => w.HullatApp.getPdfCur();
  ok(cur().overflow === true, 'الفائض عرضًا معروف فيُسحب ولا يُقصّ حرف');
  const stage = d.getElementById('pdfStage');
  drag(w, stage, 100); await sleep(30);
  ok(cur().panX === 390 - expectW + 100 && badge().includes('١'),
     'سحب يمينًا حرّك الصفحة داخل عرضها دون تقليب: panX=' + cur().panX);
  drag(w, stage, 100); await sleep(30);
  ok(cur().panX === 0 && badge().includes('١'),
     'بلغ الطرف الأيسر (نهاية الأسطر) وما زال في الصفحة نفسها');
  drag(w, stage, 100); await sleep(60);
  ok(badge().includes('٢') && cur().panX === 390 - expectW,
     'سحب أبعد عند الطرف قلّب للصفحة التالية وعاد لبداية أسطرها');
  drag(w, stage, -100); await sleep(60);
  ok(badge().includes('١'), 'سحب يسارًا عند الطرف الأيمن رجع للسابقة');
  // نقرة تخفي الأشرطة ولا تقلّب
  drag(w, stage, 2); await sleep(30);
  ok(d.getElementById('view-pdf').classList.contains('immersive') && badge().includes('١'),
     'نقرة أخفت الأشرطة دون تقليب');
  drag(w, stage, 2); await sleep(30);

  // ورقة العلامات: نصّها داخل .sheet غير القابلة للتحديد (CSS أعلاه)
  d.getElementById('pdfMark').click(); await sleep(20);
  ok(d.getElementById('sheet').classList.contains('on') &&
     d.getElementById('sheet').textContent.includes('علامة عند الصفحة الحالية'),
     'ورقة العلامات فتحت بلا تحديد');
  d.getElementById('scrim').click(); await sleep(20);

  // 3) نسخ نص الصفحة
  ok(!!d.getElementById('pdfCopyBtn'), 'زر «نسخ النص» في شريط قارئ PDF');
  d.getElementById('pdfCopyBtn').click(); await sleep(60);
  ok(calls.pageTextFor === 0, 'قُرئ نص الصفحة الحالية بـ OCR');
  const ta = d.getElementById('copyPageText');
  ok(!!ta && ta.value.includes('الحمد لله على عباده الذين اصطفى'),
     'ورقة نسخ نص الصفحة تعرض النص المقروء');
  ok(d.getElementById('sheet').textContent.includes('قد تخطئ في الخط القديم'),
     'تنبيه صادق عن أخطاء قراءة الخط القديم');
  d.getElementById('copyPageAll').click(); await sleep(30);
  ok(calls.copied && calls.copied.includes('فإن من مكر الشيطان'),
     'زر النسخ وضع النص كله في حافظة الهاتف');
  ok(!!d.getElementById('sharePageText'), 'زر مشاركة النص موجود');
  d.getElementById('scrim').click();

  // صفحة ضيقة بلا فائض: تملأ الارتفاع وتتوسط، والتمرير يقلّب مباشرة
  const b2 = boot(600, 1400);
  const d2 = b2.w.document;
  d2.getElementById('importBookBtn').click(); await sleep(60);
  const img2 = d2.getElementById('pdfImg');
  const w2 = Math.round(844 * 600 / 1400); // 362
  ok(img2.style.height === '844px' && img2.style.width === w2 + 'px' &&
     img2.style.left === Math.round((390 - w2) / 2) + 'px',
     'صفحة ضيقة تملأ الارتفاع وتتوسط بلا فائض');
  drag(b2.w, d2.getElementById('pdfStage'), 120); await sleep(60);
  ok(d2.getElementById('pdfBadge').textContent.includes('٢'),
     'بلا فائض التمرير يمينًا يقلّب مباشرة كما كان');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
