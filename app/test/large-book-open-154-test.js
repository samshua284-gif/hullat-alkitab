/* اختبار 1.54: عيب Hilal — «صيد الخاطر» من الكتب المنزّلة من
   ويكي مصدر، عند الضغط عليه يعلّق التطبيق ولا يفتح. السبب: تصفيح
   1.53 قاس كل فقرة بتخطيط فعلي متداخلًا مع حذف الحاويات فأعاد
   المتصفح تخطيط الكتاب كله آلاف المرات، وwill-change رقّى مئات
   الصفحات لطبقات رسم، وجاهزية الخط أعادت التصفيح كله. الآن
   الكتاب الكبير يُقدَّر بلا قراءات تخطيط ويفتح ويُقلَّب أفقيًا. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* كتاب بحجم صيد الخاطر: ٣٧٣ فصلًا، فهرسها ومتنها */
const para = 'قال ابن الجوزي رحمه الله تعالى في هذا الفصل كلامًا نافعًا ' +
  'في محاسبة النفس والخاطر الذي يمرّ بالقلب فيدعوه إلى الطاعة أو ' +
  'يصرفه عنها، وفيه عبرة لمن اعتبر وتذكرة لمن تذكّر. ';
let toc = '', chapters = '';
for (let i = 1; i <= 373; i++) {
  toc += '<li><a href="#ch' + i + '">فصل في الخاطر ' + i + '</a></li>';
  chapters += '<section id="ch' + i + '"><h2 class="ch">فصل في الخاطر ' + i +
    '</h2><p>' + para.repeat(6) + '</p><p>' + para.repeat(4) +
    '</p><p>' + para.repeat(2) + '</p></section>';
}
const bigHtml = '<!DOCTYPE html><html dir="rtl"><head><style>' +
  'body{font-family:serif}h2.ch{text-align:center}</style></head><body>' +
  '<div class="cover"><div class="frame"><h1>صيد الخاطر</h1>' +
  '<div class="author">ابن الجوزي</div></div></div>' +
  '<h2 class="toc-title">الفهرس</h2><ul class="toc">' + toc + '</ul>' +
  chapters + '</body></html>';

function boot(mem) {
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
  return w;
}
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
  const mem = { 'hullat.books': JSON.stringify([
    { id: 'sayd', title: 'صيد الخاطر', author: 'ابن الجوزي', html: bigHtml }]) };
  const w = boot(mem), d = w.document;
  /* عدّ قراءات التخطيط أثناء الفتح */
  let styleReads = 0;
  const origGCS = w.getComputedStyle;
  w.getComputedStyle = function () { styleReads++; return origGCS.apply(w, arguments); };

  ok(bigHtml.length > 600000,
     'حجم HTML المخزن ككتاب ٦٠٠ صفحة: ' + bigHtml.length);
  const t0 = Date.now();
  w.HullatApp.openBook('sayd');
  ok(d.getElementById('bookBody').textContent.includes('جارٍ فتح الكتاب'),
     'النقرة تستجيب فورًا بإشارة تحميل لا تعليق صامت');
  await sleep(120);
  const openMs = Date.now() - t0;
  const body = d.getElementById('bookBody');
  const paged = w.HullatApp.getPaged();
  ok(!!paged && body.classList.contains('paged'),
     'الكتاب الكبير فتح بنمط الصفحات لا علّق');
  ok(paged.pages.length > 300,
     'صفحاته مئات تُقلَّب أفقيًا: ' + paged.pages.length);
  ok(styleReads < 40,
     'قراءات التخطيط عند الفتح قليلة لا آلاف: ' + styleReads);
  ok(openMs < 3000, 'زمن الفتح مقبول في المحاكاة: ' + openMs + 'ms');
  ok(paged.pages[0].querySelector('.cover'), 'الغلاف صفحة أولى');
  ok(paged.pages.some(pg => pg.textContent.includes('فصل في الخاطر 373')),
     'آخر فصل حاضر لم يُفقد في التصفيح');
  ok(paged.pages.filter(pg => pg.querySelector('.wpage-num')).length === paged.pages.length - 1,
     'رقم صفحة تحت كل صفحة بعد الغلاف');

  /* تقليب أفقي بلا لمس الصفحات كلها */
  swipe(w, body, 160); await sleep(400);
  ok(paged.idx === 1, 'تمريرة يمينًا قلّبت للتالية');
  swipe(w, body, -160); await sleep(400);
  ok(paged.idx === 0, 'تمريرة يسارًا عادت للغلاف');
  w.HullatApp.gotoPaged(paged.pages.length - 1);
  ok(paged.pages.slice(-6).map(p=>p.textContent).join(' ').includes('373'),
     'القفز لآخر صفحة وصل آخر فصل');
  const styled = [...body.querySelectorAll('.wpage')]
    .filter(p => p.style.visibility).length;
  ok(styled <= 3,
     'الصفحات الملموسة بأنماط مضمّنة قليلة لا كلها: ' + styled);
  const curVisible = [...body.querySelectorAll('.wpage.cur')].length;
  ok(curVisible === 1, 'صفحة حالية واحدة ظاهرة');
  const attached = body.querySelectorAll('.wpage').length;
  ok(attached <= 7,
     'نافذة صفحات صغيرة في DOM لا الكتاب كله: ' + attached +
     ' من ' + paged.pages.length);

  /* الفهرس يقفز في الكتاب الكبير */
  d.getElementById('rToc').click(); await sleep(20);
  const items = [...d.querySelectorAll('#sheet .item')];
  ok(items.length === 373, 'فهرس القارئ بفصوله كلها: ' + items.length);
  items[372].click(); await sleep(20);
  ok(paged.pages[paged.idx].textContent.includes('فصل في الخاطر 373'),
     'قفزة الفهرس وصلت آخر فصل');

  /* البحث يجد في صفحة منفصلة عن DOM ويقفز لها */
  w.HullatApp.gotoPaged(0);
  d.getElementById('rSearchBtn').click(); await sleep(20);
  d.getElementById('inBookQ').value = 'محاسبة النفس';
  d.getElementById('inBookGo').click(); await sleep(900);
  ok(paged.pages.some(pg => pg.querySelector('mark')) && paged.idx > 0 && paged.idx < 100,
     'البحث ظلّل في الكتاب الكبير وقفز لنتيجته: ' + paged.idx);

  /* إعادة تصفيح (تدوير) لا تفقد صفحات منفصلة */
  w.dispatchEvent(new w.Event('resize'));
  await sleep(500);
  const pagedR = w.HullatApp.getPaged();
  ok(pagedR.pages.length > 300 &&
     pagedR.pages[pagedR.pages.length - 1].textContent.length >= 0 &&
     pagedR.pages.some(pg => pg.textContent.includes('فصل في الخاطر 373')),
     'بعد إعادة التصفيح الكتاب كامل بصفحاته: ' + pagedR.pages.length);

  /* will-change للظاهرة وحدها لا لكل صفحة */
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(!/\.wpage\{[^}]*will-change/.test(css) &&
     /\.wpage\.cur[^{]*\{will-change/.test(css),
     'طبقة الرسم للصفحة الظاهرة وحدها');

  /* كتاب صغير ما زال يفتح ويُقلَّب كما كان */
  w.HullatApp.openBook('shamail');
  await sleep(80);
  const paged2 = w.HullatApp.getPaged();
  ok(paged2 && paged2.pages.length > 20,
     'الكتاب المضمّن ما زال صفحات تُقلَّب: ' + (paged2 && paged2.pages.length));

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
