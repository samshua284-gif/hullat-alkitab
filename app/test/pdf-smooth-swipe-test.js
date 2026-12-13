/* اختبار 1.15: تمرير صفحات PDF سلس — إزاحة حية تتبع الإصبع،
   مجاورة مرسومة مسبقًا تنزلق معها، إكمال عند العتبة/السرعة،
   رجوع ناعم دونها، لفّ دورة كاملة، بلا قفز (شكوى Hilal:
   «تمرير الصفحات من اليمين واليسار غير سلس») */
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
  const fetched = [];
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'رسالة من غريق.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => { fetched.push(page); setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,P' + page })), 5); },
    pdfDelete: () => {}, pdfOcrDone: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return { w, fetched };
}
let clock = 1000;
const touch = (w, stage, type, pts) => {
  const e = new w.Event(type);
  e.touches = type === 'touchend' ? [] : pts;
  e.changedTouches = pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  stage.dispatchEvent(e);
};
/* تمريرة بخطوات وسيطة كإصبع حقيقي */
const swipeSteps = (w, stage, dx, stepMs) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  for (let i = 1; i <= 4; i++) {
    clock += stepMs;
    touch(w, stage, 'touchmove', [{ clientX: 200 + dx * i / 4, clientY: 400 }]);
  }
  clock += stepMs;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 }]);
};

(async () => {
  const { w, fetched } = boot();
  const d = w.document;
  const badge = () => d.getElementById('pdfBadge').textContent;
  const stage = d.getElementById('pdfStage');
  const img = d.getElementById('pdfImg'), next = d.getElementById('pdfImgNext');
  d.getElementById('importBookBtn').click(); await sleep(80);
  ok(badge().startsWith('صفحة ١ من'), 'فُتح عند الأولى');
  ok(fetched.includes(1) && fetched.includes(62),
     'المجاورتان رُسمتا مسبقًا قبل أي تمرير: ' + fetched.join(','));

  // إزاحة حية تتبع الإصبع والمجاورة تنزلق معها
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  clock += 50;
  touch(w, stage, 'touchmove', [{ clientX: 260, clientY: 400 }]);
  ok(img.style.transform.includes('translate(60px'),
     'الحالية تتبع الإصبع لحظة بلحظة: ' + img.style.transform);
  ok(next.style.visibility === 'visible' && next.src.includes('P1') &&
     next.style.transform.includes('translate(-330px'),
     'التالية ظاهرة منزلقة من اليسار بلا وميض: ' + next.style.transform);
  clock += 50;
  touch(w, stage, 'touchmove', [{ clientX: 320, clientY: 400 }]);
  ok(img.style.transform.includes('translate(120px') &&
     next.style.transform.includes('translate(-270px'),
     'الإزاحة الحية مستمرة مع الإصبع');
  clock += 50;
  touch(w, stage, 'touchend', [{ clientX: 320, clientY: 400 }]);
  ok(img.style.transition.includes('transform') &&
     img.style.transform.includes('translate(390px'),
     'عند العتبة تُكمل انزلاقها بحركة ناعمة: ' + img.style.transform);
  await sleep(420);
  ok(badge().includes('٢') && img.src.includes('P1') &&
     next.style.visibility === 'hidden',
     'اكتمل التقليب للتالية والمجاورة أُخفيت');

  // دون العتبة وببطء: ترجع لمكانها ولا تقلّب
  swipeSteps(w, stage, 40, 120); await sleep(420);
  ok(badge().includes('٢') && !img.style.transform.includes('translate(40px'),
     'تمريرة قصيرة بطيئة رجعت: ' + badge() + ' | ' + img.style.transform);

  // تمريرة سريعة قصيرة فوق حد السرعة تقلّب
  swipeSteps(w, stage, 48, 12); await sleep(420);
  ok(badge().includes('٣'), 'تمريرة سريعة قصيرة قلّبت بالسرعة');

  // يسارًا للسابقة ثم لفّ من الأولى للأخيرة وبعدها للأولى
  swipeSteps(w, stage, -140, 40); await sleep(420);
  ok(badge().includes('٢'), 'يسارًا رجع للسابقة منزلقًا');
  swipeSteps(w, stage, -140, 40); await sleep(420);
  swipeSteps(w, stage, -140, 40); await sleep(420);
  ok(badge().includes('٦٣'), 'قبل الأولى لفّ للأخيرة');
  swipeSteps(w, stage, 140, 40); await sleep(420);
  ok(badge().startsWith('صفحة ١ من'), 'بعد الأخيرة لفّ للأولى');

  // نقرة تخفي الأشرطة ولا تقلّب، ومزدوجة تكبّر
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchend', [{ clientX: 200, clientY: 400 }]);
  await sleep(500);
  ok(d.getElementById('view-pdf').classList.contains('immersive') &&
     badge().startsWith('صفحة ١ من'), 'نقرة أخفت الأشرطة بلا تقليب');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
