/* اختبار 1.30: لون متن الصفحة بعد التنضيد — لقطتا Hilal: نص
   قصيدته أزرق في محرر «اكتب كتابك» وبني بلون القالب بعد
   التنضيد، والعنوان بقي أزرق. المتن كله (فقرات وشعر وتعليق
   صورة) بلون الصفحة وخطها صراحة في القارئ وPDF، وكل صفحة
   مستقلة، وإعادة التنضيد لا تتغلب عليها نسخة تصحيح قديمة. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  /* مسودة كاللقطة: صفحة زرقاء فيها صورة بتعليق وفقرة وشعر،
     وصفحة حمراء مستقلة */
  mem['hullat.drafts'] = JSON.stringify([{
    id: 'd1', title: 'قصيده في مهجر', author: 'هلال الدرعي',
    titleStyle: { color: '#0000ff', size: 42 },
    authorStyle: { color: '#8a6d4a', size: 23 },
    style: { font: "'Noto Naskh Arabic',serif", size: 20, color: '#3d2a17', bg: '#fbf3df' },
    pages: [
      { title: 'قصيده في مهجر',
        text: '[[صورة:img1]]\n\nفي مهجراً شمسه تفل المراويح الظل فالداخل وفي خارج السور.\n\nشفت الأمل شمعه ❁ بوسط المصابيح',
        style: { font: 'serif', size: 22, color: '#0000ff', bg: '#fbf3df' },
        titleStyle: { color: '#0000ff', size: 28 } },
      { title: 'صفحة حمراء',
        text: 'نص الصفحة الحمراء فقرة كاملة هنا.\n\nبيت شعر أحمر ❁ شطره الثاني',
        style: { font: 'sans-serif', size: 17, color: '#cc0000', bg: '#fff5f5' },
        titleStyle: { color: '#cc0000', size: 28 } }
    ],
    images: { img1: { data: PNG, caption: 'في مهجرا', size: 'medium' } },
    updated: Date.now()
  }]);
  const w = boot(mem), d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click();
  await sleep(30);
  ok(d.getElementById('wrPage').style.color === 'rgb(0, 0, 255)',
     'المحرر: نص الصفحة أزرق كما في لقطته');

  /* PDF: متغير لون الصفحة وقاعدة المتن الصريحة، وتعليق بلا بني */
  d.getElementById('wrPdfEnd').click(); await sleep(60);
  const pdf = mem.__printed || '';
  ok(pdf.includes('--wpc:#0000ff') && pdf.includes('--wpc:#cc0000'),
     'PDF: لكل صفحة متغير لون متنها المستقل');
  ok(pdf.includes('.writer-chapter p,.writer-chapter .verse,.writer-chapter figcaption') &&
     pdf.includes('color:var(--wpc) !important'),
     'PDF: قاعدة متن صريحة بلون الصفحة تتغلب على القالب');
  ok(!pdf.includes('figcaption style="font-size:.9em;color:#8a6d4a') &&
     pdf.includes('color:inherit') && pdf.includes('في مهجرا'),
     'PDF: تعليق الصورة بلا لون بني مضمّن');
  ok(pdf.includes('section.writer-chapter p,section.writer-chapter .verse'),
     'PDF: قاعدة إصلاح للكتب المنضّدة قبل 1.30');

  /* التنضيد والقراءة: ألوان محسوبة فعليًا لا أنماط قسم فقط */
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  const secs = d.querySelectorAll('#bookBody section.writer-chapter');
  ok(secs.length === 2, 'القارئ: صفحتا الكتاب موجودتان');
  const col = el => el && w.getComputedStyle(el).color;
  ok(col(secs[0].querySelector('p')) === 'rgb(0, 0, 255)',
     'القارئ: فقرة الصفحة الأولى زرقاء لا بنية');
  ok(col(secs[0].querySelector('.verse')) === 'rgb(0, 0, 255)',
     'القارئ: شعر الصفحة الأولى أزرق لا بلون شعر القالب');
  ok(col(secs[0].querySelector('figcaption')) === 'rgb(0, 0, 255)',
     'القارئ: تعليق الصورة أزرق كالمحرر');
  ok(col(secs[1].querySelector('p')) === 'rgb(204, 0, 0)' &&
     col(secs[1].querySelector('.verse')) === 'rgb(204, 0, 0)',
     'القارئ: متن الصفحة الثانية أحمر مستقل');
  ok(w.getComputedStyle(secs[0].querySelector('p')).fontFamily.includes('serif') &&
     w.getComputedStyle(secs[1].querySelector('p')).fontFamily.includes('sans-serif'),
     'القارئ: خط كل صفحة كما اختارها');

  /* إعادة التنضيد بعد تصحيح: نسخة التصحيح القديمة لا تتغلب */
  const books = JSON.parse(mem['hullat.books'] || '[]');
  const bid = books[0] && books[0].id;
  mem['hullat.overrides'] = JSON.stringify({ [bid]: '<html><head><style></style></head><body><p>نسخة قديمة بنية</p></body></html>' });
  /* محاكاة وجود التصحيح في ذاكرة التطبيق الحي: إعادة إقلاع */
  const w2 = boot(mem), d2 = w2.document;
  d2.querySelector('[data-view="write"]').click();
  d2.querySelector('#draftsBox .result').click(); await sleep(30);
  d2.getElementById('wrTypesetEnd').click(); await sleep(60);
  const sec2 = d2.querySelector('#bookBody section.writer-chapter');
  ok(sec2 && w2.getComputedStyle(sec2.querySelector('p')).color === 'rgb(0, 0, 255)' &&
     !d2.getElementById('bookBody').textContent.includes('نسخة قديمة بنية'),
     'إعادة التنضيد: الجديد الأزرق يظهر لا نسخة التصحيح القديمة');
  ok(!JSON.parse(mem['hullat.overrides'] || '{}')[bid],
     'إعادة التنضيد: نسخة التصحيح القديمة مُسحت');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
