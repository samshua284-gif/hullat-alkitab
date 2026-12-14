/* اختبار 1.71: قرصة المنضّد في 1.70 أعادت التصفيح فاختفت كلمات
   وخرج Hilal لصفحات أخرى بكلمات قليلة. الآن القرصة تكبّر خط
   الصفحة نفسها وكلماتها داخلها مالئة عرضها، وما فاض يُمرَّر
   عموديًا داخلها، بلا تغيير الصفحة ولا عدد الصفحات ولا موضعه،
   والتصغير يعيدها والتقليب الأفقي عند الحجم الطبيعي كما كان. */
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
function pinch(w, body, a, b) {
  clock += 1000;
  touch(w, body, 'touchstart',
    [{ clientX: 195 - a / 2, clientY: 400 }, { clientX: 195 + a / 2, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove',
    [{ clientX: 195 - b / 2, clientY: 400 }, { clientX: 195 + b / 2, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [{ clientX: 195 + b / 2, clientY: 400 }],
    [{ clientX: 195 - b / 2, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: 195 + b / 2, clientY: 400 }]);
}
function swipe(w, body, dx, dy) {
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 195, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 195 + dx, clientY: 400 + (dy || 0) }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: 195 + dx, clientY: 400 + (dy || 0) }]);
}

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/\.wpage-fit\.fontzoom\{[^}]*overflow-y:auto/.test(css) &&
     /#bookBody\.paged\.fontzoom\{touch-action:pan-y\}/.test(css),
     'ما فاض عن الصفحة المكبّرة يُمرَّر عموديًا داخلها');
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
    ttsStop: () => {}, setImmersive: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document, body = d.getElementById('bookBody');
  const paged = () => w.HullatApp.getPaged();
  const fontPx = () => parseFloat(body.style.getPropertyValue('font-size'));
  const scaleEl = () => paged().pages[paged().idx].querySelector('.wpage-scale');
  const fitEl = () => paged().pages[paged().idx].querySelector('.wpage-fit');

  /* كتاب منضّد: فصل ينتهي في نصف صفحة وفراغ كبير تحتها كما لقطته */
  const sent = i => 'كلمة' + i + ' في مجتمع لنا نتحدث ومعنا يومئذ رجل العرب حفظا ورواية، ';
  const para = (from, n) => Array.from({ length: n }, (_, i) => sent(from + i)).join('');
  const id = w.HullatApp.addBookToLibrary({
    title: 'مقامات الاختبار', author: 'مؤلف', images: {},
    chapters: [
      { title: 'الفصل الأول', blocks: [{ type: 'p', text: para(1, 14) }] },
      { title: 'الفصل الثاني', blocks: [
        { type: 'p', text: para(101, 40) },
        { type: 'p', text: para(201, 40) } ] }
    ]
  });
  w.HullatApp.openBook(id, { fromStart: true });
  await sleep(80);
  let halfIdx = paged().pages.findIndex(pg =>
    pg.textContent.includes('كلمة1 ') && !pg.textContent.includes('الفصل الثاني'));
  if (halfIdx < 0) halfIdx = 2;
  w.HullatApp.gotoPaged(halfIdx);
  const idx0 = paged().idx, pages0 = paged().pages.length;
  const pageText0 = paged().pages[idx0].textContent;
  const markers = () => (paged().pages.map(pg => pg.textContent).join(' ')
    .match(/كلمة\d+/g) || []).length;
  const count0 = markers();
  ok(paged() && !paged().writer && fontPx() === 20 && paged().fontZoom === 1,
     'كتاب منضّد مفتوح بحجمه الطبيعي وفراغ صفحته كبير');

  /* قرصة تكبير ١٠٠ ← ١٤٠: كلمات أكبر داخل الصفحة نفسها */
  pinch(w, body, 100, 140);
  await sleep(50);
  ok(paged().fontZoom === 1.4 && scaleEl().style.fontSize === '28px' &&
     paged().zoom === 1 && fontPx() === 20,
     'القرصة كبّرت كلمات الصفحة إلى ١٤٠٪ بلا مساس بخط الإعدادات');
  ok(paged().idx === idx0 && paged().pages.length === pages0 &&
     paged().pages[idx0].textContent === pageText0,
     'لا إعادة تصفيح: الصفحة وعدد الصفحات وموضعه كما هي');
  ok(fitEl().classList.contains('fontzoom') &&
     body.classList.contains('fontzoom') &&
     !/scale\(/.test(fitEl().style.transform || '') &&
     !/scale\(/.test(scaleEl().style.transform || ''),
     'لا تحويل بصري يخفي كلمات، والفائض يُمرَّر عموديًا داخل الصفحة');
  ok(d.getElementById('pinchBadge').textContent.includes('١٤٠') &&
     markers() === count0,
     'المؤشر ١٤٠٪ ولا كلمة ضاعت أو اختفت: ' + count0);

  /* قرصة ثانية أكبر: تبقى الصفحة نفسها */
  pinch(w, body, 100, 150);
  await sleep(50);
  ok(paged().fontZoom === 2.1 && scaleEl().style.fontSize === '42px' &&
     paged().idx === idx0 && paged().pages.length === pages0,
     'قرصة ثانية إلى ٢١٠٪ في الصفحة نفسها بلا صفحات أخرى');

  /* 1.72: سحبة أفقية مقصودة وهي مكبّرة تقلّب كالطبيعي
     والكلمات تبقى مكبّرة، وعمودية للتمرير داخلها */
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 1 && paged().fontZoom === 2.1 &&
     scaleEl().style.fontSize === '42px',
     'سحبة أفقية مكبّرة قلّبت للتالية وكلماتها مكبّرة');
  swipe(w, body, -170, 0);
  await sleep(450);
  ok(paged().idx === idx0 && paged().fontZoom === 2.1,
     'سحبة يسارًا مكبّرة رجعت للسابقة مكبّرة');
  swipe(w, body, 0, -220);
  await sleep(100);
  ok(paged().idx === idx0 && paged().pages.length === pages0,
     'سحبة عمودية للتمرير داخل الصفحة بلا تقليب');

  /* تصغير يعيدها لحجمها الطبيعي */
  pinch(w, body, 210, 100);
  await sleep(50);
  ok(paged().fontZoom === 1 && scaleEl().style.fontSize === '' &&
     !fitEl().classList.contains('fontzoom') &&
     paged().idx === idx0 && paged().pages.length === pages0 &&
     markers() === count0,
     'قرصة تصغير أعادتها طبيعية في صفحتها ونصها كامل');

  /* التقليب الأفقي عند الحجم الطبيعي كما كان */
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 1 && paged().fontZoom === 1,
     'تقليب أفقي عند الحجم الطبيعي إلى الصفحة التالية');

  /* زر الحجم الطبيعي يزيل تكبير الكلمات أيضًا */
  pinch(w, body, 100, 160);
  await sleep(50);
  const zoomedIdx = paged().idx;
  d.getElementById('pagedZoomReset').click();
  await sleep(50);
  ok(paged().fontZoom === 1 && paged().idx === zoomedIdx &&
     paged().pages.length === pages0,
     'زر الحجم الطبيعي أعاد الكلمات طبيعية في صفحتها نفسها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
