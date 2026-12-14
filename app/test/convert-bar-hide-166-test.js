/* اختبار 1.66 بملاحظة Hilal: شريط التحويل في الخلفية لا يختفي —
   زر «إخفاء» في الشريط يخفيه والتحويل يكمل، وزر صغير «تحويل
   جارٍ» يعيده، وإشعار الاكتمال يظهر ولو كان الشريط مخفيًا،
   ولا يحجب الشريط استعمال التطبيق. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeApp(mem, blobs, hooks) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    storeRemove: k => { delete mem[k]; },
    blobPut: (n, v) => { blobs[n] = v; return true; },
    blobGet: n => blobs[n] || null,
    blobDelete: n => { delete blobs[n]; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: '3840', name: '3840.pdf', pages: 216, size: 999 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 216, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {},
    pdfOcrState: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ done: 0, pages: 216 })), 5),
    pdfOcrCancel: () => { hooks.cancelled = true; },
    pdfOcrDone: id => { hooks.doneId = id; },
    pdfOcr: (id, cb) => { hooks.ocrCb = cb; hooks.ocrId = id; }
  };
  for (const f of ['js/dict.js', 'js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
const payload = JSON.stringify({
  text: Array.from({ length: 20 }, (_, i) =>
    '## فصل ' + (i + 1) + '\n\nقال حدثنا عيسى بن هشام خرجت إلى بلخ تجارة واسعة في السوق الكبير والناس حولي كثير').join('\n\n'),
  low: []
});

(async () => {
  const mem = {}, blobs = {}, hooks = {};
  const w = makeApp(mem, blobs, hooks);
  const d = w.document;
  const books = () => JSON.parse(mem['hullat.books'] || '[]')
    .filter(b => b.author === 'من كتاب مصوّر');
  const bar = () => d.getElementById('ocrBgBar');
  const mini = () => d.getElementById('ocrBgMini');

  d.getElementById('importBookBtn').click(); await sleep(60);
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(20);
  w.HullatOcrProgress(JSON.stringify({ id: '3840', done: 73, pages: 216 }));
  d.getElementById('ocrHide').click(); await sleep(20);
  ok(bar().style.display === 'flex' &&
     d.getElementById('ocrBgLabel').textContent.includes('٧٣'),
     'شريط الخلفية ظاهر كاللقطة: ' + d.getElementById('ocrBgLabel').textContent);
  ok(!!d.getElementById('ocrBgHide') &&
     d.getElementById('ocrBgHide').textContent === 'إخفاء' &&
     d.getElementById('ocrBgHide').style.display !== 'none',
     'زر «إخفاء» في الشريط نفسه');

  /* إخفاء الشريط: يختفي والتحويل يكمل والتطبيق قابل للاستعمال */
  d.getElementById('ocrBgHide').click(); await sleep(20);
  ok(bar().style.display === 'none', 'الشريط اختفى بزر «إخفاء»');
  ok(mini().style.display === 'block' &&
     mini().textContent.includes('تحويل جارٍ'),
     'زر صغير «تحويل جارٍ» باقٍ لإعادته: ' + mini().textContent);
  d.querySelector('#mainNav button[data-view="search"]').click();
  await sleep(20);
  ok(d.getElementById('view-search').classList.contains('on') &&
     bar().style.display === 'none',
     'يستعمل التطبيق (نص نظيف) بلا شريط يحجب');
  w.HullatOcrProgress(JSON.stringify({ id: '3840', done: 150, pages: 216 }));
  ok(mini().textContent.includes('٦٩'),
     'تقدم التحويل يصل الزر الصغير وهو مخفي الشريط: ' + mini().textContent);

  /* إعادة الشريط من الزر الصغير ثم إخفاؤه ثانية */
  mini().click(); await sleep(20);
  ok(bar().style.display === 'flex' && mini().style.display === 'none' &&
     d.getElementById('ocrBgLabel').textContent.includes('١٥٠') &&
     d.getElementById('ocrBgCancel').textContent === 'إلغاء التحويل',
     'نقرة «تحويل جارٍ» أعادت الشريط بتقدمه وإلغائه');
  d.getElementById('ocrBgHide').click(); await sleep(20);
  ok(bar().style.display === 'none' && mini().style.display === 'block',
     'إخفاء ثانٍ للشريط');

  /* الاكتمال والشريط مخفي: إشعار ظاهر وكتاب مضاف */
  w.HullatCallback(hooks.ocrCb, true, payload);
  for (let i = 0; i < 100 && books().length === 0; i++) await sleep(50);
  await sleep(80);
  ok(books().length === 1, 'التحويل اكتمل والشريط مخفي وأُضيف الكتاب لمكتبتي');
  ok(bar().style.display === 'flex' && mini().style.display === 'none' &&
     d.getElementById('ocrBgLabel').textContent.includes('أُضيف') &&
     d.getElementById('ocrBgHide').style.display === 'none',
     'إشعار الاكتمال ظهر ولو كان الشريط مخفيًا');
  d.getElementById('ocrBgCancel').click(); await sleep(20);
  ok(bar().style.display === 'none' && mini().style.display === 'none',
     '«إغلاق» الإشعار أخفى الشريط والزر الصغير معًا');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
