/* اختبار 1.9: حذف ملء الفراغات الذي كان يخفي أطراف الأسطر — الصفحة
   كاملة العرض بلا إخفاء كتابة، وقرصة تكبير/تصغير وسحب وهي مكبّرة،
   ونقرة مزدوجة، وتقليب بالتمرير في كل الأحجام ويلفّ دورة كاملة (1.10) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(pageW, pageH) {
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
        { page, pages: 63, w: pageW, h: pageH, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {},
    sharePdf: (id, t, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5)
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
const tap = (w, stage, x, y) => {
  clock += 120;
  touch(w, stage, 'touchstart', [{ clientX: x, clientY: y }]);
  clock += 60;
  touch(w, stage, 'touchend', [{ clientX: x, clientY: y }]);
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
  // منتقي الصور يفتح الاستوديو مباشرة لا مدير الملفات (الكاتب وقراءة الصور)
  const java = fs.readFileSync(path.join(WWW, '../../java/com/hullat/alkitab/MainActivity.java'), 'utf8');
  ok(/MediaStore\.ACTION_PICK_IMAGES/.test(java) &&
     /ACTION_PICK,\s*\n?\s*MediaStore\.Images\.Media\.EXTERNAL_CONTENT_URI/.test(java),
     'منتقي صور النظام: Photo Picker حديثًا وACTION_PICK على الاستوديو قديمًا');
  ok((java.match(/photoPickerIntent\((false|true)\)/g) || []).length === 2,
     'إضافة صورة الكاتب وقراءة صور الصفحات كلاهما من الاستوديو');
  ok(!/pickImage[\s\S]{0,300}ACTION_OPEN_DOCUMENT/.test(java),
     'لا مدير ملفات في مواضع إضافة الصور');

  // صفحة 19 من لقطة Hilal بعد القصّ تقريبًا: 913×1459 على شاشة 390×844
  const w = boot(913, 1459);
  const d = w.document;
  const img = () => d.getElementById('pdfImg');
  const cur = () => w.HullatApp.getPdfCur();
  const badge = () => d.getElementById('pdfBadge').textContent;
  const stage = d.getElementById('pdfStage');
  d.getElementById('importBookBtn').click(); await sleep(60);

  ok(img().style.width === '390px' && img().style.left === '0px' && cur().scale === 1,
     'الصفحة كاملة العرض بلا إخفاء أول السطر ولا آخره');
  ok(parseInt(img().style.height) <= 844 && parseInt(img().style.top) >= 0,
     'الصفحة كلها داخل الشاشة عموديًا: ' + img().style.height);

  // قرصة تكبير ×2 ثم سحب وهي مكبّرة: يتحرك ولا يقلّب
  pinch(w, stage, 100, 200);
  ok(Math.abs(cur().scale - 2) < 0.01, 'قرصة كبّرت الصفحة ×2: ' + cur().scale);
  ok(d.getElementById('pdfZoomReset').style.display === 'block',
     'زر الحجم الطبيعي ظهر وهي مكبّرة');
  drag(w, stage, -120, -60);
  ok(Math.abs(cur().tx + 120) < 1 && Math.abs(cur().ty + 60) < 1 && badge().includes('١'),
     'سحب وهي مكبّرة حرّك الصفحة في الاتجاهين دون تقليب');
  drag(w, stage, 300, 0);
  ok(cur().tx <= (390 * 2 - 390) / 2 && badge().includes('١'),
     'سحب وهي مكبّرة داخل الحدود توقف عند حدّ الصفحة ولم يقلّب: tx=' + cur().tx);

  // قرصة تصغير دون الطبيعي قليلًا، وحدّها الأدنى 0.7
  pinch(w, stage, 200, 60);
  ok(cur().scale >= 0.7 && cur().scale < 1, 'قرصة صغّرت دون الطبيعي بحدّ 0.7: ' + cur().scale);
  drag(w, stage, 150, 0); await sleep(420);
  ok(badge().includes('٢'), 'تمرير وهي مصغّرة قلّب للتالية (1.10)');

  // زر الحجم الطبيعي يعيدها، والتقليب يعود
  d.getElementById('pdfZoomReset').click();
  ok(cur().scale === 1 && cur().tx === 0 && cur().ty === 0,
     'زر الحجم الطبيعي أعاد الصفحة كما كانت');
  drag(w, stage, 120, 0); await sleep(420);
  ok(badge().includes('٣'), 'تقليب يمينًا عند الحجم الطبيعي');

  // نقرة مزدوجة تكبّر ×2، ومزدوجة أخرى تعيد الطبيعي، بلا إخفاء أشرطة
  tap(w, stage, 300, 300); tap(w, stage, 300, 300);
  ok(cur().scale === 2, 'نقرة مزدوجة كبّرت ×2 عند موضع النقر');
  await sleep(500);
  ok(!d.getElementById('view-pdf').classList.contains('immersive'),
     'النقرة المزدوجة لم تخفِ الأشرطة');
  tap(w, stage, 300, 300); tap(w, stage, 300, 300);
  ok(cur().scale === 1 && cur().tx === 0, 'نقرة مزدوجة ثانية أعادت الحجم الطبيعي');

  // قرصة لأقصى تكبير 4×
  pinch(w, stage, 50, 400);
  ok(cur().scale === 4, 'أقصى تكبير بالقرصة 4×: ' + cur().scale);
  d.getElementById('pdfZoomReset').click();

  // اللفّ دورة كاملة: من الأولى يسارًا للأخيرة، ويمينًا تعود للأولى
  drag(w, stage, -120, 0); await sleep(420); // ٣ ← ٢
  drag(w, stage, -120, 0); await sleep(420); // ٢ ← ١
  drag(w, stage, -120, 0); await sleep(420); // ١ ← الأخيرة ٦٣
  ok(badge().includes('٦٣'), 'قبل الأولى تمريرة يسارًا لفت للأخيرة: ' + badge());
  drag(w, stage, 120, 0); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'),
     'بعد الأخيرة تمريرة يمينًا رجعت للأولى');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
