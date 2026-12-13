/* اختبار 1.18: شريط النظام السفلي (والعلوي) يختفي مع أشرطة
   التطبيق في القارئين بوضع غامر، ويعود بنقرة الإظهار أو الخروج.
   شريط تبويبات التطبيق مخفي في القارئ كله. الإخفاء الفعلي على
   هاتف Hilal حكمه الميداني؛ هنا يُختبر منطق المزامنة والجسر. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
const JAVA = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* الجسر في جافا: إخفاء الشريطين معًا، عودة مؤقتة بتمرير الحافة،
   بديل ما قبل أندرويد 11، وإعادة الإخفاء عند عودة التركيز */
ok(/setImmersive\(boolean hide\)/.test(JAVA), 'جسر setImmersive موجود');
ok(/Type\.statusBars\(\) \| WindowInsets\.Type\.navigationBars\(\)/.test(JAVA),
   'يخفي شريطي الحالة والتنقل معًا');
ok(/BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/.test(JAVA),
   'تمرير الحافة يعيد الأشرطة مؤقتًا ثم تختفي');
ok(/SYSTEM_UI_FLAG_IMMERSIVE_STICKY/.test(JAVA) &&
   /SYSTEM_UI_FLAG_HIDE_NAVIGATION/.test(JAVA),
   'بديل غامر لما قبل أندرويد 11 (minSdk 26)');
ok(/onWindowFocusChanged/.test(JAVA) && /if \(hasFocus && immersiveBars\)/.test(JAVA),
   'عودة التركيز تعيد الإخفاء إن بقي مطلوبًا');
ok(!/setDecorFitsSystemWindows\(false\)/.test(JAVA),
   'المحتوى يلائم الأشرطة فلا يُحجب رقم الصفحة تحتها');

function boot(mem, calls) {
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
    setImmersive: h => calls.push(!!h),
    ttsStop: () => {},
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 3, w: 800, h: 1100, img: 'data:image/jpeg;base64,x' })), 1)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {}, calls = [];
  /* كتاب PDF مستورد لاختبار قارئه أيضًا */
  mem['hullat.books'] = JSON.stringify([
    { id: 'pdfx', kind: 'pdf', title: 'مستورد', pages: 3 }]);
  const w = boot(mem, calls), d = w.document;
  const last = () => calls[calls.length - 1];

  ok(last() === false, 'المكتبة: أشرطة النظام ظاهرة');
  ok(d.getElementById('mainNav').style.display !== 'none',
     'المكتبة: شريط التبويبات ظاهر');

  /* القارئ المنضّد */
  d.querySelectorAll('#libGrid .book')[1].click();
  await sleep(30);
  ok(d.getElementById('view-reader').classList.contains('on'), 'القارئ فُتح');
  ok(d.getElementById('mainNav').style.display === 'none',
     'القارئ: شريط التبويبات مخفي كله');
  ok(last() === false, 'القارئ وأشرطته ظاهرة: أشرطة النظام ظاهرة');

  d.getElementById('bookBody').click();
  ok(d.getElementById('view-reader').classList.contains('immersive') &&
     last() === true,
     'نقرة الإخفاء: أشرطة التطبيق والنظام تختفي معًا');
  d.getElementById('bookBody').click();
  ok(!d.getElementById('view-reader').classList.contains('immersive') &&
     last() === false,
     'نقرة الإظهار: أشرطة النظام تعود');

  /* الخروج وهو غامر يعيد الأشرطة */
  d.getElementById('bookBody').click();
  ok(last() === true, 'غامر من جديد قبل الخروج');
  d.getElementById('rBack').click();
  await sleep(10);
  ok(last() === false && d.getElementById('mainNav').style.display !== 'none',
     'الخروج من القارئ يعيد أشرطة النظام والتبويبات');

  /* قارئ PDF المستورد: نقرة على المسرح بعد مهلة المزدوجة */
  const pdfBook = [...d.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes('مستورد'));
  pdfBook.click();
  await sleep(30);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');
  ok(d.getElementById('mainNav').style.display === 'none' && last() === false,
     'PDF: التبويبات مخفية وأشرطة النظام ظاهرة مع أشرطته');
  const stage = d.getElementById('pdfStage');
  const tap = () => {
    const t = [{ clientX: 200, clientY: 400 }];
    for (const type of ['touchstart', 'touchend']) {
      const e = new w.Event(type);
      e.touches = type === 'touchend' ? [] : t;
      e.changedTouches = t;
      stage.dispatchEvent(e);
    }
  };
  tap(); await sleep(450);
  ok(d.getElementById('view-pdf').classList.contains('immersive') &&
     last() === true,
     'PDF نقرة الإخفاء: أشرطة النظام تختفي معها');
  tap(); await sleep(450);
  ok(!d.getElementById('view-pdf').classList.contains('immersive') &&
     last() === false,
     'PDF نقرة الإظهار: أشرطة النظام تعود');
  tap(); await sleep(450);
  d.getElementById('pdfBack').click();
  await sleep(10);
  ok(last() === false, 'الخروج من PDF وهو غامر يعيد أشرطة النظام');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
