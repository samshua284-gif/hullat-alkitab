/* اختبار 1.58: تحويل كتاب مستورد منضّدًا توقف عند آخر صفحة
   (٦٣ من ٦٣ في لقطة Hilal) وزر الإلغاء لا يفعل شيئًا. السبب:
   تنضيد الكتاب كله كان عملًا متزامنًا واحدًا (مسح القاموس كله
   لكل كلمة مشوّهة وتعبير نمطي على النص كله لكل تصحيح) جمّد
   الواجهة فبدت الورقة معلّقة، والإلغاء كان يُفحص قبل الصفحات
   غير المقروءة وحدها. الآن فهرس مرشحات ومرور واحد وتنضيد
   مقسّم والورقة حيّة، والإلغاء يعمل قراءةً وتنضيدًا وآخرَ صفحة. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  let ocrCancelled = false, ocrDoneId = null, ocrResponder = null;
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'reskha', name: 'reskha.pdf', pages: 63, size: 999 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 63, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {},
    pdfOcrState: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ done: 0, pages: 63 })), 5),
    pdfOcrCancel: () => { ocrCancelled = true; },
    pdfOcrDone: id => { ocrDoneId = id; },
    pdfOcr: (id, cb) => { if (ocrResponder) ocrResponder(id, cb); }
  };
  for (const f of ['js/dict.js', 'js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  const books = () => JSON.parse(mem['hullat.books'] || '[]').filter(b => b.author === 'من كتاب مصوّر');

  /* نص كتاب ٦٣ صفحة بكلمات مشوّهة فريدة كثيرة كما قراءة حقيقية */
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  const garble = i => { let s = '', n = i + 7; for (let k = 0; k < 5; k++) { s += letters[n % 28]; n = Math.floor(n / 28) + k * 3; } return s; };
  let gi = 0; const low = []; const pages = [];
  for (let p = 0; p < 63; p++) {
    const lines = [];
    for (let l = 0; l < 18; l++) {
      const line = [];
      for (let i = 0; i < 14; i++) {
        if ((l + i) % 3 === 0) { const g = garble(gi++); low.push(g); line.push(g); }
        else line.push('قال حدثنا عيسى بن هشام خرجت إلى بلخ تجارة'.split(' ')[i % 9]);
      }
      lines.push(line.join(' '));
    }
    pages.push(lines.join('\n'));
  }
  const payload = JSON.stringify({ text: pages.join('\n\n'), low });

  /* المصحّح نفسه: نفس النتيجة بزمن لا يجمّد */
  const t0 = Date.now();
  const r = w.HullatApp.correctOcrText(JSON.parse(payload).text, low);
  const ms = Date.now() - t0;
  ok(ms < 5000, 'تصحيح كتاب ٦٣ صفحة في ' + ms + 'ms لا تجميد (كان ~١٥٫٥ ثانية)');
  ok(r.fixed > 100, 'التصحيحات المعجمية باقية: ' + r.fixed);

  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');

  /* إلغاء في المنتصف: يوقف ويغلق ولا كتاب يُضاف */
  ocrResponder = (id, cb) => {
    w.HullatOcrProgress(JSON.stringify({ id, done: 30, pages: 63 }));
    setTimeout(() => w.HullatCallback(cb, false,
      'أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف'), 40);
  };
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(20);
  ok(d.getElementById('ocrProgLabel').textContent.includes('٣٠'), 'تقدم المنتصف ظاهر');
  d.getElementById('ocrCancel').click();
  ok(ocrCancelled, 'إلغاء المنتصف نادى الجسر');
  await sleep(80);
  ok(!d.getElementById('sheet').classList.contains('on'), 'ورقة التقدم أُغلقت بعد إلغاء المنتصف');
  ok(books().length === 0 && !ocrDoneId, 'لا كتاب أُضيف والاستئناف باقٍ (المؤقت لم يُحذف)');

  /* إلغاء عند آخر صفحة/أثناء التنضيد: لا كتاب ولا تعليق */
  ocrCancelled = false;
  ocrResponder = (id, cb) => {
    w.HullatOcrProgress(JSON.stringify({ id, done: 63, pages: 63 }));
    setTimeout(() => w.HullatCallback(cb, true, payload), 10);
  };
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(30);
  ok(d.getElementById('ocrProgLabel').textContent.includes('التنضيد'),
     'بعد ٦٣ من ٦٣ الورقة تعلن التنضيد: ' + d.getElementById('ocrProgLabel').textContent);
  d.getElementById('ocrCancel').click();
  await sleep(300);
  ok(!d.getElementById('sheet').classList.contains('on'), 'ورقة التنضيد أُغلقت بعد إلغاء الآخر');
  ok(books().length === 0 && !ocrDoneId, 'إلغاء التنضيد لم يُضف كتابًا والاستئناف باقٍ');

  /* تحويل كامل حتى النهاية: كتاب في المكتبة وورقة مغلقة */
  ocrCancelled = false;
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click();
  for (let i = 0; i < 100 && books().length === 0; i++) await sleep(100);
  ok(books().length === 1, 'الكتاب المنضّد أُضيف لمكتبته: ' + (books()[0] || {}).title);
  ok(ocrDoneId === 'reskha', 'المؤقت حُذف بعد الاكتمال وحده');
  ok(!d.getElementById('sheet').classList.contains('on'), 'ورقة التقدم أُغلقت عند الاكتمال');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

/* 1.58 إضافة Hilal: قصيدة ١٢ بيتًا بصورة لا تُجزَّأ، والنثر الطويل يُوزَّع */
const E = require('../assets/www/js/engine.js');
const verses = Array.from({ length: 12 }, (_, i) =>
  'بيت رقم ' + (i + 1) + ' لا تتبع النفس تهويبك دروب الضياع');
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const sentence = 'هذا نص نثري طويل يشرح المشكلة ويطلب مراجعة كاملة للمشروع وفحص كل وظيفة على حدة مع الحفاظ على النص كاملا بلا حذف أي كلمة منه أبدا. ';
const book158 = { writer: true, title: 'مهجر', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im1: { data: img, size: 'medium', caption: verses.join('\n\n') } },
  chapters: [
    { title: 'لاتتبع النفس', titleStyle: { color: '#5b3df0', size: 28 },
      style: { font: 'serif', size: 24, color: '#b8860b', bg: '#fdf3d8' },
      blocks: [{ type: 'image', id: 'im1' }] },
    { title: 'نص طويل', titleStyle: { color: '#5b3df0', size: 28 },
      style: { font: 'serif', size: 17, color: '#b8860b', bg: '#fdf3d8' },
      blocks: Array.from({ length: 60 }, (_, i) =>
        ({ type: 'p', text: 'فقرة رقم ' + (i + 1) + ' ' + sentence.repeat(3) })) }] };
const html158 = E.renderBookHTML(book158);
const secs158 = [...html158.matchAll(/<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g)];
const poemSecs = secs158.filter(m => m[2].includes('لاتتبع النفس') || m[2].includes('بيت رقم'));
console.log((poemSecs.length === 1 && verses.every(v => poemSecs[0][2].includes(v)) ? 'PASS' : 'FAIL') +
  ' قصيدة ١٢ بيتًا بصورة صفحة واحدة كاملة متوازنة');
if (!(poemSecs.length === 1 && verses.every(v => poemSecs[0][2].includes(v)))) process.exit(1);
const proseSecs = secs158.filter(m => m[2].includes('فقرة رقم'));
console.log((proseSecs.length > 1 ? 'PASS' : 'FAIL') +
  ' النص النثري الطويل وُزّع صفحات: ' + proseSecs.length);
if (proseSecs.length <= 1) process.exit(1);
const print158 = E.printFitHTML(html158);
const poemPrint = [...print158.matchAll(/<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g)]
  .filter(m => m[2].includes('بيت رقم'));
console.log((poemPrint.length === 1 ? 'PASS' : 'FAIL') + ' القصيدة صفحة واحدة في HTML/PDF أيضًا');
if (poemPrint.length !== 1) process.exit(1);
