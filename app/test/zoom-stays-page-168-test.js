/* اختبار 1.68: شكوى Hilal «عند تكبير الصفحات تختفي الكتابة
   وأحيانًا تخرج إلى صفحة أخرى». الأسباب: صفحة قصيرة تُكبَّر حول
   مركز منطقة فارغة فتطير كتابتها، وحدود سحب بقياس الشاشة تخرج
   المحتوى كله، وسحبة تقليب حيّة تحت القرصة تقلّب عند رفع إصبع.
   الآن التكبير حول منتصف الإصبعين بأصل أعلى الوسط وحدود بقياس
   المحتوى الفعلي، والقرصة تلغي أي تقليب جارٍ في القارئين. */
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
const dim = (el, prop, v) =>
  Object.defineProperty(el, prop, { value: v, configurable: true });

function bootWriter() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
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
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  /* ---- قارئ المنضّد: صفحة قصيرة مكبّرة ---- */
  const w = bootWriter(), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = {
    writer: true, title: 'مهجر', author: 'هلال', kicker: 'من تأليف الشاعر',
    images: {},
    chapters: [
      { title: 'لاتتبع النفس', blocks: [{ type: 'p', text: 'لا تتبع النفس تهويبك دروب الضياع' }], style },
      { title: 'ثانية', blocks: [{ type: 'p', text: 'صفحة ثانية للتقليب المقصود.' }], style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const paged = () => w.HullatApp.getPaged();
  const pages = d.querySelectorAll('#bookBody .wpage');
  pages.forEach(p => {
    dim(p.querySelector('.wpage-fit'), 'clientHeight', 700);
    dim(p.querySelector('.wpage-fit'), 'clientWidth', 350);
    dim(p.querySelector('.wpage-scale'), 'scrollWidth', 350);
    dim(p.querySelector('.wpage-scale'), 'scrollHeight', 300);
  });
  w.HullatApp.fitPagedPages();
  w.HullatApp.gotoPaged(2); /* صفحة القصيدة القصيرة */
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/#bookBody\.paged \.wpage-fit\{[^}]*transform-origin:top center/.test(css),
     'أصل التكبير أعلى الوسط حيث يبدأ المحتوى لا مركز الفراغ');

  /* قرصة ×٢ على الصفحة القصيرة: محتواها ٣٠٠×٢=٦٠٠ داخل ٧٠٠،
     فلا إزاحة عمودية تطرد الكتابة خارج الشاشة */
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 145, clientY: 400 }, { clientX: 245, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 95, clientY: 400 }, { clientX: 295, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [{ clientX: 295, clientY: 400 }], [{ clientX: 95, clientY: 400 }]);
  await sleep(30);
  ok(paged().zoom === 2 && paged().idx === 2,
     'قرصة كبّرت الصفحة القصيرة ×٢ وبقيت صفحتها: ' + paged().zoom);
  ok(paged().ty === 0,
     'الكتابة لم تطر: لا إزاحة عمودية والمحتوى المكبّر داخل الشاشة، ty=' + paged().ty);

  /* الإصبع الباقي بعد القرصة يسحب من موضعه ولا يقلّب */
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 245, clientY: 300 }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: 245, clientY: 300 }]);
  await sleep(420);
  ok(paged().idx === 2 && paged().tx < 0 && paged().ty === 0,
     'سحب الإصبع الباقي حرّك المكبّرة داخل صفحتها بلا تقليب: ' +
     paged().tx + ',' + paged().ty);

  /* سحب عنيف لأسفل وهي مكبّرة: المحتوى لا يخرج من الشاشة */
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 200, clientY: 200 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 200, clientY: 800 }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: 200, clientY: 800 }]);
  await sleep(420);
  ok(paged().idx === 2 && paged().ty === 0,
     'سحب لأسفل لم يخرج الكتابة من الشاشة ولم يقلّب');

  /* قرصة تبدأ وإصبعه الأول ساحب الصفحة: لا تقليب تحت القرصة */
  w.HullatApp.resetPagedZoom();
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 120, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 220, clientY: 400 }]); /* سحبة تقليب جارية */
  clock += 60;
  touch(w, body, 'touchstart', [{ clientX: 170, clientY: 400 }, { clientX: 270, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 120, clientY: 400 }, { clientX: 320, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: 120, clientY: 400 }]);
  await sleep(500);
  ok(paged().idx === 2 && paged().zoom === 2,
     'قرصة أثناء سحبة تقليب كبّرت وبقيت الصفحة نفسها: idx=' + paged().idx);

  /* عند الحافة سحبة مقصودة أبعد تقلّب كما كان */
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 300, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: -600, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: -600, clientY: 400 }]);
  await sleep(500);
  ok(paged().idx === 1 && paged().zoom === 1,
     'عند حافة المكبّرة سحبة مقصودة أبعد قلّبت للسابقة بحجمها الطبيعي');

  /* ---- كتاب منضّد غير كاتب: قرصة أثناء سحبة لا تقلّب ---- */
  const w2 = bootWriter(), d2 = w2.document;
  d2.querySelectorAll('#libGrid .book')[1].click();
  await sleep(80);
  const body2 = d2.getElementById('bookBody');
  const paged2 = () => w2.HullatApp.getPaged();
  w2.HullatApp.gotoPaged(2);
  const firstText = paged2().pages[2].textContent.replace(/\s+/g, ' ').trim().slice(0, 30);
  clock += 1000;
  touch(w2, body2, 'touchstart', [{ clientX: 120, clientY: 400 }]);
  clock += 60;
  touch(w2, body2, 'touchmove', [{ clientX: 230, clientY: 400 }]);
  clock += 60;
  touch(w2, body2, 'touchstart', [{ clientX: 150, clientY: 400 }, { clientX: 250, clientY: 400 }]);
  clock += 60;
  touch(w2, body2, 'touchmove', [{ clientX: 125, clientY: 400 }, { clientX: 275, clientY: 400 }]);
  clock += 60;
  touch(w2, body2, 'touchend', [], [{ clientX: 125, clientY: 400 }]);
  await sleep(600);
  ok(paged2().pages[paged2().idx].textContent.replace(/\s+/g, ' ').includes(firstText),
     'كتاب منضّد: قرصة أثناء سحبة لم تخرج من نص الصفحة نفسها');

  /* ---- قارئ المستورد PDF ---- */
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const wp = dom.window, mem = {};
  Object.defineProperty(wp, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(wp, 'innerHeight', { value: 844, configurable: true });
  wp.HTMLElement.prototype.scrollIntoView = function () {};
  wp.scrollTo = function () {};
  wp.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    pickBookFile: cb => setTimeout(() => wp.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'reskha.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (bid, page, width, cb) => setTimeout(() =>
      wp.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    wp.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const dp = wp.document, stage = dp.getElementById('pdfStage');
  const cur = () => wp.HullatApp.getPdfCur();
  const badge = () => dp.getElementById('pdfBadge').textContent;
  dp.getElementById('importBookBtn').click();
  await sleep(80);
  ok(badge().startsWith('صفحة ١ من'), 'المستورد على صفحته الأولى');

  /* سحبة تقليب جارية ثم قرصة: تبقى الصفحة نفسها مكبّرة */
  clock += 1000;
  touch(wp, stage, 'touchstart', [{ clientX: 120, clientY: 400 }]);
  clock += 60;
  touch(wp, stage, 'touchmove', [{ clientX: 230, clientY: 400 }]);
  clock += 60;
  touch(wp, stage, 'touchstart', [{ clientX: 250, clientY: 300 }, { clientX: 350, clientY: 300 }]);
  clock += 60;
  touch(wp, stage, 'touchmove', [{ clientX: 200, clientY: 300 }, { clientX: 400, clientY: 300 }]);
  clock += 60;
  touch(wp, stage, 'touchend', [{ clientX: 400, clientY: 300 }], [{ clientX: 200, clientY: 300 }]);
  await sleep(500);
  ok(cur().scale === 2 && badge().startsWith('صفحة ١ من'),
     'مستورد: قرصة أثناء سحبة كبّرت وبقيت الصفحة الأولى');
  /* التكبير حول منتصف الإصبعين (٣٠٠،٣٠٠): الكلمة بينهما ثابتة */
  ok(Math.abs(cur().tx + 105) < 1 && Math.abs(cur().ty - 122) < 2,
     'منتصف الإصبعين ثابت مكانه مكبّرًا: ' + cur().tx + ',' + Math.round(cur().ty));

  /* الإصبع الباقي يسحب داخل الصفحة ولا يقلّب */
  clock += 60;
  touch(wp, stage, 'touchmove', [{ clientX: 350, clientY: 260 }]);
  clock += 60;
  touch(wp, stage, 'touchend', [], [{ clientX: 350, clientY: 260 }]);
  await sleep(500);
  ok(badge().startsWith('صفحة ١ من') && Math.abs(cur().tx + 155) < 1,
     'سحب الإصبع الباقي حرّك المستوردة داخل صفحتها: tx=' + Math.round(cur().tx));

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
