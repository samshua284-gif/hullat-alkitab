/* اختبار 1.74: عيب Hilal — بعد تنزيل كتاب من ويكي مصدر وفتحه
   في مكتبتي لا يفتح ويعلّق التطبيق («أعين ألا فابكي لصخر بدرة»
   و«شريت القنا» في لقطته). الكتاب المنزّل قصيدة صغيرة/متوسطة:
   عناصره دون عتبة التقدير ١٥٠ وصفحاته دون ٦٠، فكانت جاهزية
   الخط تطلق إعادة تصفيح كاملة، وكل إعادة تصفيح تسجّل وعد
   جاهزية الخط نفسه من جديد — حلقة لا نهائية تجمّد الواجهة.
   الكتب الكبيرة والمحوّلة نجت لأنها مقدَّرة أو صفحاتها >٦٠.
   الآن جاهزية الخط وتحميل صورة ملاءمة خفيفة فقط كالكتب الكبيرة،
   ويفتح الكتاب المنزّل من مكتبة كبيرة ويُقلَّب بمحتواه كاملًا. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const E = require('../assets/www/js/engine.js');

/* كتاب منزّل حديثًا: قصيدة الخنساء بأبياتها، عناصر قليلة */
let verses = '';
for (let i = 1; i <= 24; i++)
  verses += 'أعين ألا فابكي لصخر بدرة ' + i + ' ❁ إذا الخيل من طول الوجيف اقشعرت\n';
const poemText = '## أعين ألا فابكي لصخر بدرة\n\n' + verses +
  '\n## شريت القنا\n\nشريت القنا من قبل أن يشترى القنا ❁ ونلت المنى بالبيض لا بالتمني\n';
const poemBook = E.parseText(poemText,
  { title: 'أعين ألا فابكي لصخر بدرة', author: 'من ويكي مصدر' });
const poemHtml = E.renderBookHTML(poemBook, 'desert');
const poemEls = new JSDOM(poemHtml).window.document.body
  .querySelectorAll('*').length;

/* مكتبة كبيرة كما مكتبته: كتاب ضخم بجانب المنزّل */
const para = 'قال ابن الجوزي رحمه الله تعالى في هذا الفصل كلامًا نافعًا. ';
let toc = '', chapters = '';
for (let i = 1; i <= 373; i++) {
  toc += '<li><a href="#ch' + i + '">فصل ' + i + '</a></li>';
  chapters += '<section id="ch' + i + '"><h2 class="ch">فصل ' + i +
    '</h2><p>' + para.repeat(6) + '</p></section>';
}
const bigHtml = '<!DOCTYPE html><html dir="rtl"><head><style>body{}</style></head><body>' +
  '<div class="cover"><div class="frame"><h1>صيد الخاطر</h1></div></div>' +
  '<h2 class="toc-title">الفهرس</h2><ul class="toc">' + toc + '</ul>' +
  chapters + '</body></html>';

function swipe(w, el, dx) {
  const t = (x, y) => ({ clientX: x, clientY: y });
  const ev = (type, touches, changed) => {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    e.touches = touches; e.changedTouches = changed || touches;
    el.dispatchEvent(e);
  };
  ev('touchstart', [t(200, 400)]);
  ev('touchmove', [t(200 + dx / 2, 402)]);
  ev('touchmove', [t(200 + dx, 404)]);
  ev('touchend', [], [t(200 + dx, 404)]);
}

(async () => {
  ok(poemEls <= 150, 'عناصر المنزّل دون عتبة التقدير: ' + poemEls);

  const mem = { 'hullat.books': JSON.stringify([
    { id: 'upoem', title: 'أعين ألا فابكي لصخر بدرة',
      author: 'من ويكي مصدر', html: poemHtml },
    { id: 'ubig', title: 'صيد الخاطر', author: 'ابن الجوزي', html: bigHtml }]) };
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  /* خط جاهز فعلًا كما هاتف Hilal بعد فتح التطبيق */
  Object.defineProperty(w.document, 'fonts', {
    value: { ready: Promise.resolve() }, configurable: true });
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {}, ttsSpeak: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document, body = d.getElementById('bookBody');

  const t0 = Date.now();
  w.HullatApp.openBook('upoem');
  const paged1 = w.HullatApp.getPaged();
  ok(!!paged1 && body.classList.contains('paged'),
     'الكتاب المنزّل فتح بنمط الصفحات');
  ok(paged1 && paged1.pages.length <= 60 && !paged1.estimate,
     'صفحاته قليلة وغير مقدَّر — موضع الحلقة القديمة: ' +
     (paged1 && paged1.pages.length));

  /* الحلقة القديمة: كل جاهزية خط تعيد التصفيح وتسجّل نفسها */
  await sleep(600);
  const paged2 = w.HullatApp.getPaged();
  ok(paged2 && paged1 && paged2.pages === paged1.pages,
     'لا إعادة تصفيح متكررة بعد جاهزية الخط');
  ok(Date.now() - t0 < 3000, 'الفتح بلا تعليق: ' + (Date.now() - t0) + 'ms');
  ok(paged2.pages.some(pg => pg.textContent.includes('شريت القنا')),
     'المحتوى كامل حتى آخره');

  /* تقليب يمينًا ويسارًا */
  const idx0 = paged2.idx;
  swipe(w, body, 160);
  await sleep(450);
  const idx1 = w.HullatApp.getPaged().idx;
  ok(idx1 !== idx0, 'سحبة يمينًا قلّبت الصفحة: ' + idx0 + ' ← ' + idx1);
  swipe(w, body, -160);
  await sleep(450);
  ok(w.HullatApp.getPaged().idx === idx0, 'سحبة يسارًا أعادتها');

  /* فتح الكبير بعده ثم العودة للمنزّل */
  w.HullatApp.openBook('ubig');
  await sleep(300);
  ok(!!w.HullatApp.getPaged(), 'الكبير فتح بعده');
  w.HullatApp.openBook('upoem');
  await sleep(400);
  const paged3 = w.HullatApp.getPaged();
  ok(!!paged3 && paged3.pages.some(pg =>
     pg.textContent.includes('أعين ألا فابكي')),
     'المنزّل فتح ثانية من المكتبة الكبيرة');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
