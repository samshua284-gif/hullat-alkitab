/* اختبار 1.75: شارة «الحجم الطبيعي · النسبة٪» كانت تظهر مع كل
   تمرير/تقليب وهي مكبّرة (لقطة Hilal ١٢٨٪): إكمال التقليب يعيد
   تطبيق التكبير نفسه على الصفحة الجديدة فبدا حجمًا جديدًا. الآن
   الشارة عند تغيير الحجم بالقرصة وحده ثم تختفي وحدها، ولا تظهر
   مع التقليب يمينًا/يسارًا ولا التمرير ولا السحب أبدًا، في
   القارئ المنضّد والمستورد معًا */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let clock = 1000;
const touch = (w, el, type, pts, changed) => {
  const e = new w.Event(type, { bubbles: true, cancelable: true });
  e.touches = pts; e.changedTouches = changed || pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  el.dispatchEvent(e);
};
function pinch(w, el, a, b) {
  clock += 1000;
  touch(w, el, 'touchstart',
    [{ clientX: 195 - a / 2, clientY: 400 }, { clientX: 195 + a / 2, clientY: 400 }]);
  clock += 60;
  touch(w, el, 'touchmove',
    [{ clientX: 195 - b / 2, clientY: 400 }, { clientX: 195 + b / 2, clientY: 400 }]);
  clock += 60;
  touch(w, el, 'touchend', [{ clientX: 195 + b / 2, clientY: 400 }],
    [{ clientX: 195 - b / 2, clientY: 400 }]);
  clock += 60;
  touch(w, el, 'touchend', [], [{ clientX: 195 + b / 2, clientY: 400 }]);
}
function swipe(w, el, dx, dy) {
  clock += 1000;
  touch(w, el, 'touchstart', [{ clientX: 195, clientY: 400 }]);
  clock += 60;
  touch(w, el, 'touchmove', [{ clientX: 195 + dx, clientY: 400 + (dy || 0) }]);
  clock += 60;
  touch(w, el, 'touchend', [], [{ clientX: 195 + dx, clientY: 400 + (dy || 0) }]);
}
function boot() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, mem = {};
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'reskha.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  /* القارئ المنضّد */
  const w = boot(), d = w.document, body = d.getElementById('bookBody');
  const chip = d.getElementById('pagedZoomReset');
  const paged = () => w.HullatApp.getPaged();
  const sent = i => 'كلمة' + i + ' في مجتمع لنا نتحدث ومعنا يومئذ رجل العرب حفظا ورواية، ';
  const para = (from, n) => Array.from({ length: n }, (_, i) => sent(from + i)).join('');
  const id = w.HullatApp.addBookToLibrary({
    title: 'مقامات الاختبار', author: 'مؤلف', images: {},
    chapters: [
      { title: 'الفصل الأول', blocks: [{ type: 'p', text: para(1, 40) }] },
      { title: 'الفصل الثاني', blocks: [{ type: 'p', text: para(101, 40) }] },
      { title: 'الفصل الثالث', blocks: [{ type: 'p', text: para(201, 40) }] }
    ]
  });
  w.HullatApp.openBook(id, { fromStart: true });
  await sleep(80);
  w.HullatApp.gotoPaged(2);
  const idx0 = paged().idx;
  ok(chip.style.display === 'none', 'منضّد: لا شارة عند الحجم الطبيعي');

  pinch(w, body, 100, 128); /* كاللقطة: ١٢٨٪ */
  await sleep(50);
  ok(Math.abs(paged().fontZoom - 1.28) < 0.01 && chip.style.display === 'block' &&
     chip.textContent.includes('١٢٨'),
     'منضّد: الشارة ظهرت عند التكبير ١٢٨٪: ' + chip.textContent);
  await sleep(2800);
  ok(chip.style.display === 'none' && Math.abs(paged().fontZoom - 1.28) < 0.01,
     'منضّد: الشارة اختفت وحدها والتكبير باقٍ');

  swipe(w, body, 170, 0); /* تقليب يمينًا وهي مكبّرة */
  await sleep(500);
  ok(paged().idx === idx0 + 1 && Math.abs(paged().fontZoom - 1.28) < 0.01 &&
     chip.style.display === 'none',
     'منضّد: تقليب يمينًا مكبّرة لم يُظهر الشارة');
  swipe(w, body, 170, 0);
  await sleep(500);
  ok(paged().idx === idx0 + 2 && chip.style.display === 'none',
     'منضّد: تقليب ثانٍ لم يُظهر الشارة');
  swipe(w, body, -170, 0);
  await sleep(500);
  ok(paged().idx === idx0 + 1 && chip.style.display === 'none',
     'منضّد: تقليب يسارًا لم يُظهر الشارة');
  swipe(w, body, 0, -220); /* تمرير عمودي داخلها */
  await sleep(200);
  ok(chip.style.display === 'none', 'منضّد: التمرير العمودي لم يُظهر الشارة');

  pinch(w, body, 100, 125); /* تغيير حجم جديد: ١٢٨٪ ← ١٦٠٪ */
  await sleep(50);
  ok(Math.abs(paged().fontZoom - 1.6) < 0.01 && chip.style.display === 'block' &&
     chip.textContent.includes('١٦٠'),
     'منضّد: الشارة عادت عند تغيير الحجم وحده: ' + chip.textContent);
  chip.click();
  ok(paged().fontZoom === 1 && chip.style.display === 'none',
     'منضّد: نقرة الشارة أعادت الحجم الطبيعي وأخفتها');
  swipe(w, body, 170, 0);
  await sleep(500);
  ok(chip.style.display === 'none', 'منضّد: تقليب عند الطبيعي بلا شارة');

  /* كتاب الكاتب بعد التنضيد (إضافة Hilal): الشارة لا تظهر مع
     التمرير، عند التكبير والتصغير وحدهما ثم تختفي */
  const wstyle = { font: 'serif', size: 24, color: '#23403d', bg: '#fbf3df' };
  const wid = w.HullatApp.addBookToLibrary({
    writer: true, title: 'مهجر', author: 'هلال', kicker: 'من تأليف الشاعر',
    images: {},
    chapters: [
      { title: 'لاتتبع النفس', style: wstyle, blocks: [
        { type: 'verse', lines: [['لا تتبع النفس تهويبك دروب الضياع'],
          ['ما يمتلي بطن كافر والفقارى جياع']] } ] },
      { title: 'ثانية', style: wstyle,
        blocks: [{ type: 'p', text: 'صفحة ثانية للكاتب.' }] },
      { title: 'ثالثة', style: wstyle,
        blocks: [{ type: 'p', text: 'صفحة ثالثة للكاتب.' }] }
    ] });
  w.HullatApp.openBook(wid, { fromStart: true, fromWriter: true });
  await sleep(80);
  w.HullatApp.gotoPaged(2);
  const wIdx = paged().idx;
  ok(paged().writer && chip.style.display === 'none',
     'كاتب: لا شارة عند الحجم الطبيعي بعد التنضيد');
  pinch(w, body, 100, 128);
  await sleep(50);
  ok(Math.abs(paged().fontZoom - 1.28) < 0.01 && chip.style.display === 'block',
     'كاتب: الشارة ظهرت عند التكبير وحده: ' + chip.textContent);
  await sleep(2800);
  ok(chip.style.display === 'none' && Math.abs(paged().fontZoom - 1.28) < 0.01,
     'كاتب: الشارة اختفت وحدها والتكبير باقٍ');
  swipe(w, body, 170, 0);
  await sleep(500);
  ok(paged().idx === wIdx + 1 && Math.abs(paged().fontZoom - 1.28) < 0.01 &&
     chip.style.display === 'none',
     'كاتب: تقليب يمينًا مكبّرة لم يُظهر الشارة');
  swipe(w, body, -170, 0);
  await sleep(500);
  ok(paged().idx === wIdx && chip.style.display === 'none',
     'كاتب: تقليب يسارًا لم يُظهر الشارة');
  swipe(w, body, 0, -220);
  await sleep(200);
  ok(chip.style.display === 'none', 'كاتب: التمرير العمودي لم يُظهر الشارة');
  pinch(w, body, 128, 100); /* تصغير للطبيعي */
  await sleep(50);
  ok(paged().fontZoom === 1 && chip.style.display === 'none',
     'كاتب: التصغير للطبيعي بلا شارة باقية');

  /* قارئ المستورد PDF */
  const w2 = boot(), d2 = w2.document;
  const stage = d2.getElementById('pdfStage');
  const chip2 = d2.getElementById('pdfZoomReset');
  const cur = () => w2.HullatApp.getPdfCur();
  d2.getElementById('importBookBtn').click(); await sleep(80);
  ok(cur() && cur().scale === 1 && chip2.style.display === 'none',
     'مستورد: لا شارة عند الحجم الطبيعي');
  pinch(w2, stage, 100, 200);
  await sleep(50);
  ok(Math.abs(cur().scale - 2) < 0.01 && chip2.style.display === 'block',
     'مستورد: الشارة ظهرت عند التكبير: ' + chip2.textContent);
  await sleep(2800);
  ok(chip2.style.display === 'none' && Math.abs(cur().scale - 2) < 0.01,
     'مستورد: الشارة اختفت وحدها والتكبير باقٍ');
  swipe(w2, stage, -80, -40); /* سحب المكبّرة */
  await sleep(200);
  ok(chip2.style.display === 'none', 'مستورد: سحب المكبّرة لم يُظهر الشارة');
  pinch(w2, stage, 100, 150); /* تغيير حجم جديد */
  await sleep(50);
  ok(cur().scale > 2 && chip2.style.display === 'block',
     'مستورد: الشارة عادت عند تغيير الحجم وحده: ' + chip2.textContent);
  chip2.click();
  ok(cur().scale === 1 && chip2.style.display === 'none',
     'مستورد: نقرة الشارة أعادت الحجم الطبيعي وأخفتها');
  const page0 = cur().page;
  swipe(w2, stage, 170, 0); /* تقليب عند الطبيعي */
  await sleep(600);
  ok(cur().page !== page0 && chip2.style.display === 'none',
     'مستورد: تقليب الصفحة لم يُظهر الشارة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
