/* اختبار 1.16: تنضيد «اكتب كتابك» — لون خط الصفحة وحجمه وخطها
   وخلفيتها كما اختارها الكاتب تمامًا في القارئ وPDF (كان لون
   القالب يستبدلها)، ولا حرف أول مميز (كلمة «تحسين» تاؤها بلون
   وحجم مختلفين في لقطة Hilal) */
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
const setStyle = (w, d, font, size, color, bg) => {
  d.getElementById('wrFont').value = font;
  d.getElementById('wrSize').value = size;
  d.getElementById('wrColor').value = color;
  d.getElementById('wrBg').value = bg;
  d.getElementById('wrColor').dispatchEvent(new w.Event('input', { bubbles: true }));
};

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'كتابي';
  const ed = d.getElementById('wrPage');

  // الأولى: بنفسجي كبير — تبدأ بكلمة «تحسين» كما في لقطته
  d.getElementById('wrPageTitle').value = 'الصلاة على خير الخلق';
  ed.innerHTML = 'تحسين الكتابة في هذا الكتاب بخط وألوان جميلة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  setStyle(w, d, 'serif', 28, '#5b2a86', '#f3eaff');

  // الثانية: أخضر صغير بخط وخلفية آخرين
  d.getElementById('wrAddPage').click();
  d.getElementById('wrPageTitle').value = 'صفحة ثانية';
  ed.innerHTML = 'نص الصفحة الثانية بلونها وحجمها.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  setStyle(w, d, 'sans-serif', 16, '#0a6b2d', '#e6f7ea');

  // PDF: كل صفحة بنمطها مضمّنًا في قسمها، بلا حرف أول مميز
  d.getElementById('wrPdfEnd').click(); await sleep(60);
  const pdf = mem.__printed || '';
  ok(pdf.includes('<section class="writer-chapter" id="ch1"') &&
     pdf.includes('color:#5b2a86') && pdf.includes('font-size:1.75rem') &&
     pdf.includes('background:#f3eaff') && pdf.includes('font-family:serif'),
     'PDF: الأولى بلونها وحجمها وخطها وخلفيتها كما اختارها');
  ok(pdf.includes('<section class="writer-chapter" id="ch2"') &&
     pdf.includes('color:#0a6b2d') && pdf.includes('font-size:1rem') &&
     pdf.includes('background:#e6f7ea') && pdf.includes('font-family:sans-serif'),
     'PDF: الثانية بنمطها المستقل');
  const baseIdx = pdf.indexOf('p.first::first-letter{font-size:1.7rem');
  const resetIdx = pdf.indexOf('p.first::first-letter{font-size:inherit;color:inherit');
  ok(resetIdx > baseIdx && resetIdx >= 0,
     'PDF: لا حرف أول مميز — قاعدة الإلغاء بعد قاعدة الزخرفة');
  ok(pdf.includes('تحسين الكتابة'), 'PDF: كلمة «تحسين» كاملة كما كتبها');

  // التنضيد والقراءة: القسم بنمطه، والقارئ لا يستبدل لونه
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  ok(d.getElementById('view-reader').classList.contains('on'),
     'التنضيد فتح الكتاب في القارئ');
  const secs = d.querySelectorAll('#bookBody section.writer-chapter');
  ok(secs.length === 2, 'القارئ: قسما الصفحتين موجودان');
  ok(secs[0] && secs[0].style.color === 'rgb(91, 42, 134)' &&
     secs[0].style.fontSize === '1.75rem' &&
     secs[0].style.backgroundColor === 'rgb(243, 234, 255)',
     'القارئ: الأولى بلونها وحجمها وخلفيتها');
  ok(secs[1] && secs[1].style.color === 'rgb(10, 107, 45)' &&
     secs[1].style.fontSize === '1rem',
     'القارئ: الثانية بلونها وحجمها المختلفين');
  const readerCSS = d.querySelector('#bookBody style').textContent;
  ok(readerCSS.includes('#bookBody p.first::first-letter{font-size:inherit !important'),
     'القارئ: الحرف الأول كسائر الكلمة لونًا وحجمًا');
  ok(readerCSS.includes('section.writer-chapter h2{color:inherit !important}'),
     'القارئ: عنوان الصفحة بلون الكاتب لا بلون القالب');
  const firstP = secs[0] && secs[0].querySelector('p');
  ok(firstP && firstP.textContent.startsWith('تحسين'),
     'القارئ: أول فقرة تبدأ بـ«تحسين» كاملة');

  // كتاب تراثي عادي: زخرفة الحرف الأول باقية له كما كانت
  const E = w.HullatEngine;
  const heritage = E.renderBookHTML(E.parseText('نص تراثي طويل يكفي فقرة أولى هنا.', { title: 'تراث' }), 'desert');
  ok(!heritage.includes('<section class="writer-chapter"') && !heritage.includes('<body class="writer">') &&
     !heritage.includes('p.first::first-letter{font-size:inherit'),
     'الكتب غير كتب الكاتب: لا تغيير في تنضيدها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
