/* اختبار 1.72: 1.71 جميلة لكن بعد تكبير الكلمات توقف تمرير
   الصفحة يمينًا ويسارًا عند Hilal. الآن سحبة أفقية مقصودة وهي
   مكبّرة تقلّب كالطبيعي والكلمات تبقى مكبّرة مالئة الفراغ،
   وعمودية تمرير داخلها، وصغيرة أو قطرية لا تخرجه. */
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
  ok(/#bookBody\.paged \.wpage-fit\.fontzoom section\.writer-chapter\{font-size:1em/.test(css),
     'قسم صفحة الكاتب يأخذ خط التكبير فتكبر أبياته معه');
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

  pinch(w, body, 100, 160);
  await sleep(50);
  ok(paged().fontZoom === 1.6 && scaleEl().style.fontSize === '32px' &&
     paged().idx === idx0,
     'كلمات مكبّرة ١٦٠٪ داخل صفحتها');

  /* سحبة أفقية صغيرة لا تقلّب */
  swipe(w, body, 40, 0);
  await sleep(450);
  ok(paged().idx === idx0 && paged().fontZoom === 1.6,
     'سحبة أفقية صغيرة مكبّرة لم تقلّب');

  /* سحبة قطرية غالبها عمودي: تمرير داخلها لا تقليب */
  swipe(w, body, 90, -160);
  await sleep(450);
  ok(paged().idx === idx0 && paged().fontZoom === 1.6,
     'سحبة قطرية عمودية الغلبة لم تخرجه لصفحة أخرى');

  /* سحبة عمودية للتمرير داخل الصفحة */
  swipe(w, body, 0, -220);
  await sleep(100);
  ok(paged().idx === idx0 && fitEl().classList.contains('fontzoom'),
     'تمرير عمودي داخل الصفحة المكبّرة باقٍ');

  /* سحبة يمينًا مقصودة: التالية وكلماتها مكبّرة */
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 1 && paged().fontZoom === 1.6 &&
     scaleEl().style.fontSize === '32px' &&
     fitEl().classList.contains('fontzoom') &&
     paged().pages.length === pages0 && markers() === count0,
     'يمينًا مكبّرة قلّبت للتالية وكلماتها مكبّرة مالئة الفراغ');

  /* وسحبة يمينًا أخرى تكمل، ثم يسارًا ترجع */
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 2 && paged().fontZoom === 1.6,
     'يمينًا ثانية مكبّرة قلّبت للتالية أيضًا');
  swipe(w, body, -170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 1 && paged().fontZoom === 1.6 &&
     scaleEl().style.fontSize === '32px',
     'يسارًا مكبّرة رجعت للسابقة وكلماتها مكبّرة');

  /* تصغير يعيد طبيعيًا والتقليب كما كان */
  pinch(w, body, 160, 100);
  await sleep(50);
  ok(paged().fontZoom === 1 && scaleEl().style.fontSize === '',
     'تصغير أعادها طبيعية');
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === idx0 + 2 && paged().fontZoom === 1,
     'تقليب عند الحجم الطبيعي كما كان');

  /* كتاب الكاتب (سؤال Hilal): تكبير الكلمات نفسه، أبيات بلا تجزئة */
  const wstyle = { font: 'serif', size: 24, color: '#23403d', bg: '#fbf3df' };
  const wid = w.HullatApp.addBookToLibrary({
    writer: true, title: 'مهجر', author: 'هلال', kicker: 'من تأليف الشاعر',
    images: {},
    chapters: [
      { title: 'لاتتبع النفس', style: wstyle, blocks: [
        { type: 'verse', lines: [['لا تتبع النفس تهويبك دروب الضياع'],
          ['ما يمتلي بطن كافر والفقارى جياع'],
          ['والقلب حطاب ليل ونار جمره زواع']] } ] },
      { title: 'ثانية', style: wstyle,
        blocks: [{ type: 'p', text: 'صفحة ثانية للكاتب.' }] }
    ] });
  w.HullatApp.openBook(wid, { fromStart: true, fromWriter: true });
  await sleep(80);
  w.HullatApp.gotoPaged(2);
  const wIdx = paged().idx, wPages = paged().pages.length;
  ok(paged().writer && paged().pages[wIdx].textContent.includes('لا تتبع النفس'),
     'كتاب الكاتب مفتوح على صفحة القصيدة');
  pinch(w, body, 100, 160);
  await sleep(50);
  ok(paged().fontZoom === 1.6 && scaleEl().style.fontSize === '38.4px' &&
     fitEl().classList.contains('fontzoom') &&
     paged().idx === wIdx && paged().pages.length === wPages &&
     paged().pages[wIdx].textContent.includes('والقلب حطاب ليل'),
     'كلمات القصيدة كبرت من حجم صفحتها المختار وأبياتها كلها في صفحتها');
  swipe(w, body, 0, -220);
  await sleep(100);
  ok(paged().idx === wIdx, 'تمرير عمودي داخل صفحة القصيدة المكبّرة');
  swipe(w, body, 170, 0);
  await sleep(450);
  ok(paged().idx === wIdx + 1 && paged().fontZoom === 1.6 &&
     scaleEl().style.fontSize === '38.4px',
     'يمينًا مكبّرة قلّبت لصفحة الكاتب التالية وكلماتها مكبّرة');
  swipe(w, body, -170, 0);
  await sleep(450);
  ok(paged().idx === wIdx && paged().fontZoom === 1.6 &&
     paged().pages[wIdx].textContent.includes('ما يمتلي بطن كافر'),
     'يسارًا مكبّرة رجعت للقصيدة بأبياتها كاملة');
  pinch(w, body, 160, 100);
  await sleep(50);
  ok(paged().fontZoom === 1 && scaleEl().style.fontSize === '' &&
     paged().idx === wIdx,
     'تصغير أعاد قصيدة الكاتب لحجمها المختار في صفحتها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
