/* اختبار 1.55: عيب Hilal — عند الضغط على الصفحة لإخفاء الشريط
   العلوي تعلّق الصفحة في «التاريخ الكبير» ويخرج من التطبيق.
   السبب: إخفاء أشرطة النظام يغيّر ارتفاع الشاشة فيطلق resize،
   وكان معالجه يعيد تصفيح الكتاب كله (تركيب آلاف الصفحات وحزمها)
   عند كل نقرة إخفاء وإظهار. الآن تغيّر الارتفاع وحده ملاءمة
   خفيفة للحالية والمجاورة، وإعادة التصفيح للتدوير وحده. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const para = 'قال المصنف رحمه الله تعالى في هذا الباب كلامًا نافعًا ' +
  'في تراجم الرجال وأخبارهم وسماعهم ممن قبلهم ورواية من بعدهم عنهم، ' +
  'وفيه عبرة لمن اعتبر وتذكرة لمن تذكّر. ';
let toc = '', chapters = '';
for (let i = 1; i <= 373; i++) {
  toc += '<li><a href="#ch' + i + '">باب ' + i + '</a></li>';
  chapters += '<section id="ch' + i + '"><h2 class="ch">باب ' + i +
    '</h2><p>' + para.repeat(6) + '</p><p>' + para.repeat(4) +
    '</p><p>' + para.repeat(2) + '</p></section>';
}
const bigHtml = '<!DOCTYPE html><html dir="rtl"><head><style>' +
  'body{font-family:serif}h2.ch{text-align:center}</style></head><body>' +
  '<div class="cover"><div class="frame"><h1>التاريخ الكبير</h1>' +
  '<div class="author">البخاري</div></div></div>' +
  '<h2 class="toc-title">الفهرس</h2><ul class="toc">' + toc + '</ul>' +
  chapters + '</body></html>';
const smallHtml = '<!DOCTYPE html><html dir="rtl"><head><style>' +
  'body{font-family:serif}</style></head><body>' +
  '<div class="cover"><div class="frame"><h1>كتاب صغير</h1></div></div>' +
  '<section id="ch1"><h2 class="ch">فصل</h2><p>' + para.repeat(8) +
  '</p></section></body></html>';

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.__immersive = [];
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, ttsSpeak: () => {},
    setImmersive: v => { w.__immersive.push(v); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
function setSize(w, width, height) {
  Object.defineProperty(w, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: height, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
}

(async () => {
  const mem = { 'hullat.books': JSON.stringify([
    { id: 'tarikh', title: 'التاريخ الكبير', author: 'البخاري', html: bigHtml },
    { id: 'small', title: 'كتاب صغير', author: '', html: smallHtml }]) };
  const w = boot(mem), d = w.document;
  const body = d.getElementById('bookBody');
  const view = d.getElementById('view-reader');

  w.HullatApp.openBook('tarikh');
  await sleep(150);
  let paged = w.HullatApp.getPaged();
  ok(!!paged && paged.pages.length > 300,
     'الكتاب الكبير فتح صفحات مئات: ' + (paged && paged.pages.length));
  /* صفحة عميقة كصفحة ٢٥٢٢ في لقطته */
  const deep = Math.min(2521, paged.pages.length - 2);
  w.HullatApp.gotoPaged(deep);
  const pagesBefore = paged.pages, countBefore = paged.pages.length;

  /* نقرة إخفاء الشريط: أشرطة النظام تخفي فيكبر الارتفاع */
  const t0 = Date.now();
  body.click();
  ok(view.classList.contains('immersive'), 'النقرة أخفت الشريط فورًا');
  ok(w.__immersive[w.__immersive.length - 1] === true,
     'أشرطة النظام أُخفيت معه');
  setSize(w, 390, 960); /* ارتفاع أكبر بلا أشرطة نظام */
  await sleep(600); /* أبعد من مهلة إعادة التصفيح القديمة ٢٥٠ */
  paged = w.HullatApp.getPaged();
  ok(paged.pages === pagesBefore && paged.pages.length === countBefore,
     'لا إعادة تصفيح عند إخفاء الأشرطة: الصفحات نفسها ' + countBefore);
  ok(paged.idx === deep, 'الموضع باقٍ في الصفحة العميقة: ' + paged.idx);
  ok(body.querySelectorAll('.wpage').length <= 7,
     'نافذة DOM صغيرة باقية: ' + body.querySelectorAll('.wpage').length);
  ok(Date.now() - t0 < 1500, 'الإخفاء بلا تعليق: ' + (Date.now() - t0) + 'ms');

  /* نقرة إظهار: الارتفاع يعود */
  body.click();
  ok(!view.classList.contains('immersive'), 'النقرة الثانية أظهرت الشريط');
  setSize(w, 390, 844);
  await sleep(600);
  paged = w.HullatApp.getPaged();
  ok(paged.pages === pagesBefore && paged.idx === deep,
     'لا إعادة تصفيح عند إظهار الأشرطة والموضع باقٍ');

  /* نقرات متكررة سريعة: لا تصفيح ولا خروج */
  for (let i = 0; i < 4; i++) {
    body.click();
    setSize(w, 390, i % 2 ? 844 : 960);
    await sleep(60);
  }
  await sleep(600);
  paged = w.HullatApp.getPaged();
  ok(paged.pages === pagesBefore && paged.idx === deep,
     'نقرات متكررة بلا إعادة تصفيح ولا فقد موضع');

  /* التدوير الحقيقي (تغيّر العرض) يعيد التصفيح ويبقي الموضع تقريبًا */
  setSize(w, 844, 390);
  await sleep(700);
  paged = w.HullatApp.getPaged();
  ok(!!paged && paged.pages !== pagesBefore && paged.pages.length > 50,
     'التدوير أعاد التصفيح بقياسه: ' + paged.pages.length);
  ok(paged.pages[paged.idx].textContent.length > 0,
     'بعد التدوير صفحة حالية بمحتوى');
  setSize(w, 390, 844);
  await sleep(700);

  /* الكتاب الصغير: نقرة الإخفاء بلا إعادة تصفيح أيضًا */
  w.HullatApp.openBook('small');
  await sleep(150);
  paged = w.HullatApp.getPaged();
  ok(!!paged, 'الكتاب الصغير فتح صفحات');
  const smallPages = paged.pages;
  body.click();
  ok(view.classList.contains('immersive'), 'صغير: النقرة أخفت الشريط');
  setSize(w, 390, 960);
  await sleep(600);
  paged = w.HullatApp.getPaged();
  ok(paged.pages === smallPages, 'صغير: لا إعادة تصفيح عند إخفاء الأشرطة');
  body.click();
  setSize(w, 390, 844);
  await sleep(600);
  ok(w.HullatApp.getPaged().pages === smallPages,
     'صغير: لا إعادة تصفيح عند إظهارها');

  console.log(fail ? 'FAILURES ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
