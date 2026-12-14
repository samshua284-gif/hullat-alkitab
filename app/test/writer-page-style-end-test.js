/* اختبار 1.15: كل صفحة في «اكتب كتابك» مستقلة بلون خطها وحجمه
   ونوعه وخلفيتها (شكوى Hilal: تغيير الثانية ينطبق على الأولى)،
   الافتراضي الصفحة الحالية فقط، وزرا «تنضيد الكتاب» و«حفظ كملف
   PDF» ظاهران في نهاية الصفحات ويعملان على الكتاب كله */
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
const setStyle = (w, d, font, size, color, bg) => {
  d.getElementById('wrFont').value = font;
  d.getElementById('wrSize').value = size;
  d.getElementById('wrColor').value = color;
  d.getElementById('wrBg').value = bg;
  d.getElementById('wrColor').dispatchEvent(new w.Event('input', { bubbles: true }));
};
const savedPages = mem => JSON.parse(mem['hullat.drafts'])[0].pages;

(async () => {
  const mem = {};
  let w = boot(mem), d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'كتاب الألوان';
  const ed = d.getElementById('wrPage');
  ok(d.getElementById('wrScope').value === 'page', 'الافتراضي: هذه الصفحة فقط');

  // الأولى: أحمر كبير
  ed.innerHTML = 'صفحة حمراء كبيرة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  setStyle(w, d, 'serif', 30, '#aa0000', '#ffeecc');
  ok(ed.style.color === 'rgb(170, 0, 0)' && ed.style.fontSize === '30px',
     'الأولى أخذت لونها وحجمها في المحرر');

  // الثانية: أزرق صغير بخط آخر — دون مساس بالأولى
  d.getElementById('wrAddPage').click();
  ok(d.getElementById('wrScope').value === 'page', 'النطاق كما اختاره لا يُصفَّر عند الانتقال (1.39)');
  ed.innerHTML = 'صفحة زرقاء صغيرة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  setStyle(w, d, 'sans-serif', 16, '#0000aa', '#ddeeff');
  ok(ed.style.color === 'rgb(0, 0, 170)' && ed.style.fontSize === '16px',
     'الثانية أخذت لونها وحجمها المختلفين');
  let pages = savedPages(mem);
  ok(pages[0].style.color === '#aa0000' && pages[0].style.size === 30 &&
     pages[0].style.font === 'serif' && pages[0].style.bg === '#ffeecc',
     'المحفوظ: الأولى بنمطها كما اختار');
  ok(pages[1].style.color === '#0000aa' && pages[1].style.size === 16 &&
     pages[1].style.font === 'sans-serif' && pages[1].style.bg === '#ddeeff',
     'المحفوظ: الثانية بنمطها المستقل');

  // تنقل: كل صفحة تظهر بنمطها
  d.getElementById('wrPrev').click();
  ok(ed.style.color === 'rgb(170, 0, 0)' && ed.style.fontSize === '30px',
     'الرجوع للأولى: ما زالت حمراء كبيرة');
  d.getElementById('wrNext').click();
  ok(ed.style.color === 'rgb(0, 0, 170)' && ed.style.fontSize === '16px',
     'التالي للثانية: ما زالت زرقاء صغيرة');

  // حفظ وإعادة فتح
  await sleep(700);
  w = boot(mem); d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click(); await sleep(30);
  const ed2 = d.getElementById('wrPage');
  ok(ed2.style.color === 'rgb(170, 0, 0)' && ed2.style.fontSize === '30px',
     'بعد إعادة الفتح: الأولى بنمطها');
  d.getElementById('wrNext').click();
  ok(ed2.style.color === 'rgb(0, 0, 170)' && ed2.style.fontSize === '16px',
     'بعد إعادة الفتح: الثانية بنمطها المستقل');

  // زرا نهاية الصفحات ظاهران ويعملان على الكتاب كله
  const tEnd = d.getElementById('wrTypesetEnd'), pEnd = d.getElementById('wrPdfEnd');
  ok(tEnd && tEnd.textContent.includes('تنضيد الكتاب') &&
     pEnd && pEnd.textContent.includes('حفظ كملف PDF'),
     'زرا «تنضيد الكتاب» و«حفظ كملف PDF» في نهاية الصفحات');
  pEnd.click(); await sleep(60);
  ok(mem.__printed && mem.__printed.includes('صفحة حمراء') &&
     mem.__printed.includes('صفحة زرقاء') &&
     mem.__printed.includes('#aa0000') && mem.__printed.includes('#0000aa') &&
     mem.__printed.includes('1.875rem') && mem.__printed.includes('1rem'),
     'حفظ PDF: الصفحتان كلٌّ بلونها وحجمها المستقل');
  tEnd.click(); await sleep(60);
  ok(d.getElementById('view-reader').classList.contains('on'),
     'تنضيد الكتاب فتح المنضّد للمعاينة وأُضيف للمكتبة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
