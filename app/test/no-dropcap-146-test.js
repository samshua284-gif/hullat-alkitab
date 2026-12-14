/* اختبار 1.46: عيب Hilal — أول حرف يظهر مختلفًا في كل الصفحات،
   ألف «الحمد لله» ونون «نسخة ناطقة» كبيرتان ملوّنتان عن بقية
   السطر (الحرف الأول المميّز). أُزيل كليًا من كل الكتب والصفحات:
   أول حرف كغيره لونًا وحجمًا في القارئ والتنضيد وPDF، وكتبه
   الحالية تتصلح عند الفتح والتصدير بلا إعادة تنزيل أو تنضيد. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    setImmersive: () => {}, ttsStop: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

/* كتاب Hilal المنزّل قبل 1.46 كما في لقطتيه: قاعدة الحرف المميز
   مضمّنة في نسخته وألف «الحمد لله» ونون «نسخة ناطقة» أول فقرتين */
const legacy = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
  '<style>p.first::first-letter{font-size:1.7rem;color:#0f5e5c;font-weight:bold}</style></head>' +
  '<body><div class="cover"><div class="frame"><h1>صيد الخاطر</h1></div></div>' +
  '<h2 class="ch" id="ch1">مقدمة الكتاب</h2>' +
  '<p class="first">الحمد لله حمدا يبلغ رضاه وصلى الله على أشرف من اجتباه.</p>' +
  '<p class="first">نسخة ناطقة بمقدمة وفصول كثيرة في تقبل المواعظ.</p>' +
  '</body></html>';

(async () => {
  const mem = {};
  mem['hullat.books'] = JSON.stringify([
    { id: 'old1', title: 'صيد الخاطر', author: 'من ويكي مصدر', html: legacy }
  ]);
  const w = boot(mem), d = w.document;
  const E = w.HullatEngine;

  /* التنضيد الجديد: لا قاعدة حرف مميز في تراثي ولا كاتب */
  const heritage = E.renderBookHTML(
    E.parseText('الحمد لله حمدا يبلغ رضاه.\n\nنسخة ناطقة بمقدمة.', { title: 'تراث' }), 'desert');
  ok(!heritage.includes('::first-letter'),
    'تنضيد تراثي جديد: لا حرف أول مميز إطلاقًا');
  const writerBook = E.parseText('الحمد لله على كل حال.', { title: 'مهجرا', author: 'هلال الدرعي' });
  writerBook.writer = true;
  const writerHtml = E.renderBookHTML(writerBook, 'desert');
  ok(!writerHtml.includes('font-size:1.7rem'),
    'تنضيد كتاب الكاتب: لا حرف مميز كبير ملوّن');

  /* PDF كتاب قديم: قاعدة الإلغاء محقونة بعد قاعدته القديمة */
  const pdf = E.printFitHTML(legacy);
  const oldIdx = pdf.indexOf('font-size:1.7rem');
  const fixIdx = pdf.indexOf('p.first::first-letter{font-size:inherit !important');
  ok(fixIdx > oldIdx && fixIdx >= 0,
    'PDF الكتاب الحالي: إلغاء الحرف المميز محقون فيغلبه بلا إعادة تنزيل');

  /* المقامات المدمجة: القاعدة محذوفة من مصدرها */
  const maqamat = fs.readFileSync(path.join(WWW, 'books/maqamat.html'), 'utf8');
  ok(!maqamat.includes('::first-letter'),
    'المقامات المدمجة: لا حرف أول مميز في مصدرها');

  /* القارئ: فتح كتابه الحالي من المكتبة يصلحه عند الفتح */
  const card = [...d.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes('صيد الخاطر'));
  ok(!!card, 'كتابه الحالي في المكتبة');
  card.click(); await sleep(60);
  ok(d.getElementById('view-reader').classList.contains('on'), 'فُتح في القارئ');
  const css = d.querySelector('#bookBody style').textContent;
  const scopedOld = css.indexOf('font-size:1.7rem');
  const override = css.indexOf('#bookBody p.first::first-letter{font-size:inherit !important');
  ok(override > scopedOld && override >= 0,
    'القارئ: إلغاء الحرف المميز بعد قاعدة الكتاب القديمة فيغلبها');
  const paras = [...d.querySelectorAll('#bookBody p.first')].map(p => p.textContent);
  ok(paras.some(t => t.startsWith('الحمد لله')) && paras.some(t => t.startsWith('نسخة ناطقة')),
    'ألف «الحمد لله» ونون «نسخة ناطقة» في فقرتيهما كاملتين');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
