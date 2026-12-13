/* اختبار 1.32: اسم الكاتب أبيض فقط في الوضع الليلي — لقطة Hilal
   غلاف كتابه ليلًا و«هلال الدرعي» حمراء، فطلب الاسم أبيض فقط
   ليلًا و«العنوان» والعنوان و«من تأليف الكاتب» ذهبية كما هي،
   والنهاري وPDF بألوانه كما اختارها. */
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
    printHtml: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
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

  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  const col = sel => { const el = d.querySelector(sel);
    return el && w.getComputedStyle(el).color; };
  const label = '#bookBody .cover .cover-label', title = '#bookBody .cover h1',
        kicker = '#bookBody .cover .kicker', author = '#bookBody .cover .author';

  ok(col(label) === 'rgb(107, 124, 46)' && col(title) === 'rgb(138, 90, 43)' &&
     col(author) === 'rgb(204, 0, 0)',
     'نهارًا: «العنوان» زيتونية والعنوان والاسم بلونيهما كما اختارهما');

  d.getElementById('rNight').click(); await sleep(30);
  ok(col(author) === 'rgb(255, 255, 255)',
     'ليلًا: اسم الكاتب أبيض فقط (1.32)');
  ok(col(label) === 'rgb(233, 199, 102)' && col(title) === 'rgb(233, 199, 102)' &&
     col(kicker) === 'rgb(233, 199, 102)',
     'ليلًا: «العنوان» والعنوان و«من تأليف الكاتب» ذهبية كما في لقطته');

  d.getElementById('rNight').click(); await sleep(30);
  ok(col(author) === 'rgb(204, 0, 0)' && col(label) === 'rgb(107, 124, 46)',
     'عودة للنهاري: الاسم أحمر و«العنوان» زيتونية كما كانا');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
