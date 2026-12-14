/* اختبار 1.70 محدّث 1.71: إعادة التصفيح عند القرصة أخرجت Hilal
   لصفحات أخرى بكلمات قليلة، فأُلغيت نهائيًا؛ القرصة تكبّر كلمات
   الصفحة نفسها داخلها مالئة عرضها وفراغها، وما فاض يُمرَّر
   عموديًا داخلها، والتصغير يعيدها بلا تغيير الصفحة ولا عددها. */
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

(async () => {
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
  ok(paged() && !paged().writer && fontPx() === 20,
     'كتاب منضّد مفتوح بخط الأساس');
  /* صفحة نهاية الفصل الأول: نصها قصير وفراغها كبير */
  let halfIdx = paged().pages.findIndex(pg =>
    pg.textContent.includes('كلمة1 ') && !pg.textContent.includes('الفصل الثاني'));
  if (halfIdx < 0) halfIdx = 2;
  w.HullatApp.gotoPaged(halfIdx);
  const anchor = paged().pages[paged().idx]
    .querySelector('.wpage-scale').firstElementChild
    .textContent.replace(/\s+/g, ' ').trim().slice(0, 30);
  const pagesBefore = paged().pages.length;
  const markers = () => paged().pages
    .map(pg => pg.textContent).join(' ');
  const countBefore = (markers().match(/كلمة\d+/g) || []).length;

  /* قرصة تكبير ١٠٠ ← ١٤٠: الكلمات تكبر وتملأ الفراغ */
  pinch(w, body, 100, 140);
  await sleep(50);
  ok(paged().fontZoom === 1.4 && fontPx() === 20 && paged().zoom === 1 &&
     paged().pages[paged().idx].querySelector('.wpage-scale')
       .style.fontSize === '28px',
     'القرصة كبّرت كلمات الصفحة إلى ١٤٠٪ بلا تكبير صورة ولا خط عام');
  ok(paged().pages.length === pagesBefore && paged().idx === halfIdx,
     'لا إعادة تصفيح: عدد الصفحات وموضعه كما هي: ' + pagesBefore);
  ok(paged().pages[paged().idx].textContent.replace(/\s+/g, ' ')
       .includes(anchor),
     'موضعه باقٍ في أول نص صفحته بعد التكبير');
  ok(!/scale\((?!0\.)/.test(paged().pages[paged().idx]
       .querySelector('.wpage-fit').style.transform || ''),
     'لا تحويل بصري يخفي كلمات أو أسطر خارج الشاشة');
  ok((markers().match(/كلمة\d+/g) || []).length === countBefore,
     'لا كلمة ضاعت أو اختفت بعد التكبير: ' + countBefore);

  /* قرصة ثانية أكبر ثم تصغير يعيدها، والموضع والنص باقيان */
  pinch(w, body, 100, 150);
  await sleep(50);
  ok(paged().fontZoom === 2.1 && paged().idx === halfIdx &&
     paged().pages.length === pagesBefore &&
     paged().pages[paged().idx].textContent.replace(/\s+/g, ' ')
       .includes(anchor),
     'قرصة ثانية كبّرت الكلمات إلى ٢١٠٪ وبقي في صفحته');
  pinch(w, body, 210, 100);
  await sleep(50);
  ok(fontPx() === 20 && paged().fontZoom === 1 && paged().idx === halfIdx &&
     paged().pages.length === pagesBefore &&
     paged().pages[paged().idx].textContent.replace(/\s+/g, ' ')
       .includes(anchor) &&
     (markers().match(/كلمة\d+/g) || []).length === countBefore,
     'قرصة تصغير أعادتها طبيعية وبقي موضعه ونصه كاملًا');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
