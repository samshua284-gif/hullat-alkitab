/* اختبار 1.10: تقليب صفحة PDF بالتمرير في كل الأحجام — مصغّرة 70٪
   وطبيعية تقلّب مباشرة وتلفّ، ومكبّرة السحب داخل الحدود يحرّك فقط
   وعند الطرف تمريرة أبعد تقلّب (شكوى Hilal: «عند التكبير او التصغير
   يتوقف تمرير الصفحه») */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot() {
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
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'رسالة من غريق.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
let clock = 1000;
const touch = (w, stage, type, pts) => {
  const e = new w.Event(type);
  e.touches = type === 'touchend' ? [] : pts;
  e.changedTouches = pts;
  e.timeStamp = clock;
  stage.dispatchEvent(e);
};
const drag = (w, stage, dx, dy) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  clock += 80;
  touch(w, stage, 'touchmove', [{ clientX: 200 + dx, clientY: 400 + (dy || 0) }]);
  clock += 80;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 + (dy || 0) }]);
};
const pinch = (w, stage, from, to) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 195 - from / 2, clientY: 422 },
                                  { clientX: 195 + from / 2, clientY: 422 }]);
  clock += 80;
  touch(w, stage, 'touchmove', [{ clientX: 195 - to / 2, clientY: 422 },
                                 { clientX: 195 + to / 2, clientY: 422 }]);
  clock += 80;
  touch(w, stage, 'touchend', [{ clientX: 195 - to / 2, clientY: 422 }]);
};

(async () => {
  const w = boot();
  const d = w.document;
  const cur = () => w.HullatApp.getPdfCur();
  const badge = () => d.getElementById('pdfBadge').textContent;
  const stage = d.getElementById('pdfStage');
  d.getElementById('importBookBtn').click(); await sleep(60);
  ok(badge().includes('١'), 'فُتح الكتاب عند الصفحة الأولى');

  // طبيعية: يمينًا التالية ويسارًا السابقة
  drag(w, stage, 120, 0); await sleep(420);
  ok(badge().includes('٢'), 'طبيعية: تمرير يمينًا قلّب للتالية');
  drag(w, stage, -120, 0); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'طبيعية: تمرير يسارًا رجع للسابقة');

  // مصغّرة 70٪ كما في لقطة Hilal: التمرير يقلّب ويلفّ
  pinch(w, stage, 200, 100);
  ok(Math.abs(cur().scale - 0.7) < 0.01, 'صُغّرت الصفحة إلى 70٪: ' + cur().scale);
  drag(w, stage, 120, 0); await sleep(420);
  ok(badge().includes('٢'), 'مصغّرة 70٪: تمرير يمينًا قلّب للتالية');
  pinch(w, stage, 200, 100); // الصفحة الجديدة طبيعية، صغّرها مجددًا
  drag(w, stage, -120, 0); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'مصغّرة 70٪: تمرير يسارًا رجع للسابقة');
  pinch(w, stage, 200, 100);
  drag(w, stage, -120, 0); await sleep(420);
  ok(badge().includes('٦٣'), 'مصغّرة: قبل الأولى لفّت للأخيرة');
  pinch(w, stage, 200, 100);
  drag(w, stage, 120, 0); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'مصغّرة: بعد الأخيرة لفّت للأولى');

  // مكبّرة ×2: سحب داخل الحدود يحرّك فقط
  pinch(w, stage, 100, 200);
  ok(Math.abs(cur().scale - 2) < 0.01, 'كُبّرت الصفحة ×2');
  drag(w, stage, -120, -40); await sleep(420);
  ok(cur().tx === -120 && badge().startsWith('صفحة ١ من'),
     'مكبّرة: سحب داخل الحدود حرّك الصفحة ولم يقلّب');
  // بلغت طرفها الأيسر (tx عند حدّه) ومرّر أبعد يسارًا: السابقة (لفّ للأخيرة)
  drag(w, stage, -80, 0); await sleep(420); // tx: -120 ← -195 (الحد)
  ok(cur().tx === -195 && badge().startsWith('صفحة ١ من'),
     'مكبّرة: بلوغ الطرف وحده لم يقلّب بعد');
  drag(w, stage, -100, 0); await sleep(420); // تجاوز الطرف
  ok(badge().includes('٦٣'), 'مكبّرة عند الطرف: تمرير أبعد يسارًا قلّب للسابقة ولفّ');

  // مكبّرة مجددًا: عند الطرف الأيمن تمرير أبعد يمينًا يقلّب للتالية
  pinch(w, stage, 100, 200);
  drag(w, stage, 195, 0); await sleep(420); // tx إلى +195 الحد
  ok(cur().tx === 195 && badge().includes('٦٣'),
     'مكبّرة: سحب لبلوغ الطرف الأيمن لم يقلّب');
  drag(w, stage, 40, 0); await sleep(420); // تجاوز صغير دون العتبة
  ok(badge().includes('٦٣'), 'مكبّرة: تجاوز صغير للطرف لم يقلّب');
  drag(w, stage, 100, 0); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'مكبّرة عند الطرف: تمرير أبعد يمينًا قلّب للتالية ولفّ');

  // سحب عمودي مكبّرة عند الطرف لا يقلّب
  pinch(w, stage, 100, 200);
  drag(w, stage, 195, 0); await sleep(420);
  drag(w, stage, 30, 160); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'مكبّرة: سحب عمودي عند الطرف لم يقلّب');
  d.getElementById('pdfZoomReset').click();
  ok(cur().scale === 1, 'زر الحجم الطبيعي باقٍ يعمل');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
