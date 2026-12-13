/* اختبار 1.35: شارة «الحجم الطبيعي · النسبة٪» تظهر عند التكبير أو
   التصغير ثم تختفي وحدها بعد نحو ٢٫٥ ثانية إن لم تُنقر فلا تحجب
   الصفحة، وتعود عند تغيير الحجم من جديد، ونقرتها قبل اختفائها
   تعيد الحجم الطبيعي — في نمط الصفحات وقارئ المستورد معًا */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(withPdf) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'رسالة من غريق.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
let clock = 1000;
const touch = (w, stage, type, pts) => {
  const e = new w.Event(type);
  e.touches = type === 'touchend' ? [] : pts;
  e.changedTouches = pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  stage.dispatchEvent(e);
};
const pinch = async (w, stage, d0, d1) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 195 - d0 / 2, clientY: 400 }, { clientX: 195 + d0 / 2, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchmove', [{ clientX: 195 - d1 / 2, clientY: 400 }, { clientX: 195 + d1 / 2, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchend', [{ clientX: 195 - d1 / 2, clientY: 400 }]);
  await sleep(30);
};
const drag = async (w, stage, dx, dy) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchmove', [{ clientX: 200 + dx, clientY: 400 + (dy || 0) }]);
  clock += 60;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 + (dy || 0) }]);
  await sleep(30);
};

(async () => {
  /* نمط الصفحات (كتاب الكاتب) */
  const w = boot(), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = {
    writer: true, title: 'مهجر', author: 'هلال الدرعي', kicker: 'من تأليف الكاتب', note: '',
    images: {},
    chapters: [{ title: 'قصيده مهجر', blocks: [{ type: 'p', text: 'في مهجراً شمسه تفل المراويح' }], style }]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const chip = d.getElementById('pagedZoomReset');
  const paged = () => w.HullatApp.getPaged();
  w.HullatApp.gotoPaged(2);
  ok(chip.style.display === 'none', 'نمط الصفحات: لا شارة عند الحجم الطبيعي');

  await pinch(w, body, 100, 173); /* كاللقطة: ١٧٣٪ */
  ok(Math.abs(paged().zoom - 1.73) < 0.01 && chip.style.display === 'block' &&
     chip.textContent.includes('١٧٣'),
     'نمط الصفحات: الشارة ظهرت عند التكبير ١٧٣٪: ' + chip.textContent);
  await sleep(1000);
  ok(chip.style.display === 'block', 'نمط الصفحات: الشارة باقية بعد ثانية');
  await sleep(1800);
  ok(chip.style.display === 'none' && Math.abs(paged().zoom - 1.73) < 0.01,
     'نمط الصفحات: الشارة اختفت وحدها بعد نحو ٢٫٥ ثانية والتكبير باقٍ');

  await drag(w, body, -60, -40);
  ok(chip.style.display === 'none', 'نمط الصفحات: السحب وحده لا يعيد الشارة');

  await pinch(w, body, 100, 120);
  ok(chip.style.display === 'block' && paged().zoom > 1.73,
     'نمط الصفحات: الشارة عادت عند تغيير الحجم من جديد: ' + chip.textContent);
  chip.click();
  ok(paged().zoom === 1 && chip.style.display === 'none',
     'نمط الصفحات: نقرة الشارة قبل اختفائها أعادت الحجم الطبيعي وأخفتها');

  await pinch(w, body, 200, 160);
  ok(paged().zoom === 0.8 && chip.style.display === 'block',
     'نمط الصفحات: الشارة ظهرت عند التصغير أيضًا: ' + chip.textContent);
  await sleep(2800);
  ok(chip.style.display === 'none' && paged().zoom === 0.8,
     'نمط الصفحات: شارة التصغير اختفت وحدها وبقي التصغير');

  /* قارئ المستورد PDF */
  const w2 = boot(true), d2 = w2.document;
  const stage = d2.getElementById('pdfStage');
  const chip2 = d2.getElementById('pdfZoomReset');
  const cur = () => w2.HullatApp.getPdfCur();
  d2.getElementById('importBookBtn').click(); await sleep(60);
  ok(cur() && cur().scale === 1 && chip2.style.display === 'none',
     'المستورد: لا شارة عند الحجم الطبيعي');

  await pinch(w2, stage, 100, 200);
  ok(Math.abs(cur().scale - 2) < 0.01 && chip2.style.display === 'block',
     'المستورد: الشارة ظهرت عند التكبير: ' + chip2.textContent);
  await sleep(1000);
  ok(chip2.style.display === 'block', 'المستورد: الشارة باقية بعد ثانية');
  await sleep(1800);
  ok(chip2.style.display === 'none' && Math.abs(cur().scale - 2) < 0.01,
     'المستورد: الشارة اختفت وحدها بعد نحو ٢٫٥ ثانية والتكبير باقٍ');

  await drag(w2, stage, -80, -40);
  ok(chip2.style.display === 'none', 'المستورد: السحب وحده لا يعيد الشارة');

  await pinch(w2, stage, 100, 150);
  ok(chip2.style.display === 'block' && cur().scale > 2,
     'المستورد: الشارة عادت عند تغيير الحجم من جديد: ' + chip2.textContent);
  chip2.click();
  ok(cur().scale === 1 && chip2.style.display === 'none',
     'المستورد: نقرة الشارة قبل اختفائها أعادت الحجم الطبيعي وأخفتها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
