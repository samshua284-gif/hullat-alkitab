/* اختبار 1.62: عيب Hilal — بعد اكتمال التنضيد والتحويل، عند
   الضغط على الكتاب المنضّد «reskha» في مكتبتي يعلّق التطبيق.
   السبب: الكتاب المحوّل من كتاب مصوّر (٦٣ صفحة، HTML نحو ١٠٠ ألف
   حرف وعناصره بضع مئات) كان يقع تحت عتبتي خفة الكتب الكبيرة في
   1.54 معًا: عناصرُه دون ٦٠٠ فلا تقدير، فيُقاس كل عنصر بتخطيط
   فعلي (offsetHeight) متداخلًا مع حذف الحاويات فيجبر المتصفح
   على إعادة تخطيط الكتاب كله مئات المرات على هاتف ضعيف، وصفحاته
   كلها تُركَّب في DOM دفعة واحدة قبل فصل نافذتها. الآن يُفتح
   بخفة الكتب الكبيرة نفسها: تقدير بلا قراءات تخطيط، ونافذة
   صفحات صغيرة في DOM من أول لحظة، ولا إعادة تصفيح عند جاهزية
   الخط، ويُقلَّب أفقيًا بمحتواه كاملًا. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const E = require('../assets/www/js/engine.js');

/* كتاب محوّل ٦٣ صفحة كما «reskha»: فقرات قصيرة كثيرة من قراءة صور */
const words = 'عندئذ انتابت هذا الأخ موجة شديدة من الأسى والحزن على نفسه وتناول أحد كتب الرقائق من مكتبته'.split(' ');
let pages = [];
for (let p = 0; p < 63; p++) {
  const lines = [];
  for (let l = 0; l < 18; l++) {
    const line = [];
    for (let i = 0; i < 12; i++) line.push(words[(p + l + i) % words.length]);
    if (p === 0 && l === 0) line[0] = 'بدايةالكتاب';
    if (p === 62 && l === 17) line[11] = 'نهايةالكتاب';
    lines.push(line.join(' ') + ' .');
    if (l % 6 === 5) lines.push('');
  }
  pages.push(lines.join('\n'));
}
const convBook = E.parseText(pages.join('\n\n'),
  { title: 'reskha', author: 'من كتاب مصوّر' });
const convHtml = E.renderBookHTML(convBook, 'desert');
const convDom = new JSDOM(convHtml);
const convEls = convDom.window.document.body.querySelectorAll('*').length;

/* مكتبة كبيرة كما مكتبته: كتاب منزّل ضخم بجانب المحوّل */
const para = 'قال ابن الجوزي رحمه الله تعالى في هذا الفصل كلامًا نافعًا في محاسبة النفس والخاطر. ';
let toc = '', chapters = '';
for (let i = 1; i <= 373; i++) {
  toc += '<li><a href="#ch' + i + '">فصل في الخاطر ' + i + '</a></li>';
  chapters += '<section id="ch' + i + '"><h2 class="ch">فصل في الخاطر ' + i +
    '</h2><p>' + para.repeat(6) + '</p><p>' + para.repeat(4) + '</p></section>';
}
const bigHtml = '<!DOCTYPE html><html dir="rtl"><head><style>body{font-family:serif}</style></head><body>' +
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
  ok(convHtml.length > 60000 && convHtml.length < 600000,
     'HTML المحوّل متوسط الحجم تحت عتبة التحميل القديمة: ' + convHtml.length);
  ok(convEls > 150 && convEls < 600,
     'عناصر المحوّل بضع مئات تحت عتبة التقدير القديمة: ' + convEls);

  const mem = { 'hullat.books': JSON.stringify([
    { id: 'uconv', title: 'reskha', author: 'من كتاب مصوّر', html: convHtml },
    { id: 'ubig', title: 'صيد الخاطر', author: 'ابن الجوزي', html: bigHtml }]) };
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {}, ttsSpeak: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document, body = d.getElementById('bookBody');

  let styleReads = 0;
  const origGCS = w.getComputedStyle;
  w.getComputedStyle = function () { styleReads++; return origGCS.apply(w, arguments); };

  const t0 = Date.now();
  w.HullatApp.openBook('uconv');
  const openMs = Date.now() - t0;
  const paged = w.HullatApp.getPaged();
  ok(!!paged && body.classList.contains('paged'),
     'الكتاب المحوّل فتح بنمط الصفحات لا علّق');
  ok(paged && paged.pages.length > 60,
     'صفحاته كثيرة تُقلَّب أفقيًا: ' + (paged && paged.pages.length));
  ok(styleReads < 40,
     'قراءات التخطيط عند الفتح قليلة لا مئات: ' + styleReads);
  ok(openMs < 3000, 'زمن الفتح مقبول في المحاكاة: ' + openMs + 'ms');
  const attached = body.querySelectorAll('.wpage').length;
  ok(attached <= 7,
     'نافذة صفحات صغيرة في DOM من أول لحظة: ' + attached +
     ' من ' + (paged && paged.pages.length));
  ok(paged.pages.some(pg => pg.textContent.includes('بدايةالكتاب')) &&
     paged.pages.some(pg => pg.textContent.includes('نهايةالكتاب')),
     'المحتوى كامل من أوله لآخره لم يُفقد');

  /* جاهزية الخط لا تعيد تصفيح الكتاب كله بعد الفتح */
  const pagesBefore = paged.pages;
  await sleep(1000);
  const paged2 = w.HullatApp.getPaged();
  ok(paged2 && paged2.pages === pagesBefore,
     'لا إعادة تصفيح كاملة بعد الفتح عند جاهزية الخط/المهلات');

  swipe(w, body, 160); await sleep(400);
  ok(paged2.idx === 1, 'تمريرة يمينًا قلّبت للتالية');
  swipe(w, body, -160); await sleep(400);
  ok(paged2.idx === 0, 'تمريرة يسارًا عادت للغلاف');
  w.HullatApp.gotoPaged(paged2.pages.length - 1);
  ok(paged2.pages[paged2.idx].textContent.includes('نهايةالكتاب'),
     'القفز لآخر صفحة وصل آخر الكتاب');
  ok(body.querySelectorAll('.wpage').length <= 7,
     'النافذة صغيرة بعد القفز لآخر الكتاب: ' +
     body.querySelectorAll('.wpage').length);

  console.log(fail ? 'FAILURES: ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
