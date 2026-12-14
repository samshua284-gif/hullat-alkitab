/* اختبار 1.33 تصحيح فهم 1.32 بأمر Hilal: «اقصد العنوان باللون
   الأبيض والاسم لايتغير كما الوضع النهاري» — كلمة «العنوان» بيضاء
   ليلًا على الغلاف واسم الكاتب يبقى بلونه النهاري الأحمر، و«من
   تأليف الكاتب» ذهبية ليلًا. وأيضًا صفحته الداخلية لم يكن يتغير
   فيها شيء ليلًا ونهارًا، فصارت ليلًا بخلفية داكنة ونص واضح،
   والنهاري وPDF بألوانه كما اختارها.
   و1.34 بأمره: «عنوان الكتاب وعنوان الصفحه لايتغير لونهم في
   الوضع الليلي» — يبقيان بلونيهما النهاريين المختارين لا ذهبيين. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
  mem['hullat.drafts'] = JSON.stringify([{
    id: 'd1', title: 'مهجر', author: 'هلال الدرعي',
    titleStyle: { color: '#8a5a2b', size: 42 },
    authorStyle: { color: '#cc0000', size: 23 },
    style: { font: 'serif', size: 20, color: '#3d2a17', bg: '#fbf3df' },
    pages: [{ title: 'في مهجرا', text: 'في مهجراً شمسه تفل المراويح',
      style: { font: 'serif', size: 20, color: '#0000ff', bg: '#fbf3df' },
      titleStyle: { color: '#0000ff', size: 28 } }],
    images: {}, updated: Date.now()
  }]);
  const w = boot(mem), d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click();
  await sleep(30);

  /* PDF بألوانه النهارية: الاسم أحمر كما اختاره */
  d.getElementById('wrPdfEnd').click(); await sleep(60);
  ok((mem.__printed || '').includes('--wac:#cc0000'),
     'PDF: اسم الكاتب بلونه النهاري الأحمر كما اختاره');
  ok((mem.__printed || '').includes('.cover .cover-label{color:#6b7c2e;font-size:1.4rem'),
     'PDF: «العنوان» مكبّرة قليلًا (1.34)');

  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  const col = sel => { const el = d.querySelector(sel);
    return el && w.getComputedStyle(el).color; };
  const label = '#bookBody .cover .cover-label', title = '#bookBody .cover h1',
        kicker = '#bookBody .cover .kicker', author = '#bookBody .cover .author';

  ok(col(label) === 'rgb(107, 124, 46)' && col(title) === 'rgb(138, 90, 43)' &&
     col(author) === 'rgb(204, 0, 0)',
     'نهارًا: «العنوان» زيتونية والعنوان والاسم بلونيهما كما اختارهما');
  ok(w.getComputedStyle(d.querySelector(label)).fontSize === '22.4px',
     'نهارًا: «العنوان» مكبّرة قليلًا 1.4rem (1.34)');

  const sec = d.querySelector('#bookBody section.writer-chapter');
  const wpage = sec.closest('.wpage');
  const bg = el => w.getComputedStyle(el).backgroundColor;
  ok(bg(wpage) === 'rgb(251, 243, 223)' &&
     col('#bookBody section.writer-chapter p') === 'rgb(0, 0, 255)',
     'نهارًا: الصفحة الداخلية بخلفيتها الفاتحة ونصها الأزرق كما اختارهما');

  d.getElementById('rNight').click(); await sleep(30);
  ok(col(label) === 'rgb(255, 255, 255)',
     'ليلًا: كلمة «العنوان» باللون الأبيض (1.33)');
  ok(w.getComputedStyle(d.querySelector(label)).fontSize === '22.4px',
     'ليلًا: «العنوان» مكبّرة قليلًا 1.4rem (1.34)');
  ok(col(author) === 'rgb(204, 0, 0)',
     'ليلًا: اسم الكاتب لا يتغير عن النهاري، يبقى أحمر كما اختاره');
  ok(col(title) === 'rgb(138, 90, 43)' && col(kicker) === 'rgb(233, 199, 102)',
     'ليلًا: عنوان الكتاب بلونه النهاري لا يتغير (1.34) و«من تأليف الكاتب» ذهبية');
  ok(bg(wpage) === 'rgb(16, 19, 28)' &&
     col('#bookBody section.writer-chapter p') === 'rgb(232, 228, 216)' &&
     col('#bookBody section.writer-chapter h2.ch.ptitle') === 'rgb(0, 0, 255)' &&
     col('#bookBody .toc a.toc-ptitle') === 'rgb(0, 0, 255)',
     'ليلًا: الصفحة الداخلية خلفية داكنة ونص واضح وعنوانها بلونه النهاري لا يتغير (1.34)');

  d.getElementById('rNight').click(); await sleep(30);
  ok(col(author) === 'rgb(204, 0, 0)' && col(label) === 'rgb(107, 124, 46)',
     'عودة للنهاري: الاسم أحمر و«العنوان» زيتونية كما كانا');
  ok(bg(wpage) === 'rgb(251, 243, 223)' &&
     col('#bookBody section.writer-chapter p') === 'rgb(0, 0, 255)',
     'عودة للنهاري: الصفحة الداخلية بخلفيتها ونصها كما اختارهما');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
