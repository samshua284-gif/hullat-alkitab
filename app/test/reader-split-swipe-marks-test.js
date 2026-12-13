/* اختبار 1.6: فصل سمة التطبيق عن صفحة القراءة، تقليب PDF بالتمرير مع اللف، قائمة العلامات */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'كتاب.pdf', pages: 3, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 3, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {}, pdfOcrDone: () => {},
    sharePdf: (id, t, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
const swipe = (w, stage, dx, dy) => {
  const s = new w.Event('touchstart');
  s.touches = [{ clientX: 200, clientY: 300 }]; Object.defineProperty(s,'timeStamp',{value:1000});
  const m = new w.Event('touchmove');
  m.touches = [{ clientX: 200 + dx, clientY: 300 + (dy || 0) }]; Object.defineProperty(m,'timeStamp',{value:1100});
  const e = new w.Event('touchend');
  e.changedTouches = [{ clientX: 200 + dx, clientY: 300 + (dy || 0) }]; e.touches = []; Object.defineProperty(e,'timeStamp',{value:1200});
  stage.dispatchEvent(s); stage.dispatchEvent(m); stage.dispatchEvent(e);
};

(async () => {
  const mem = {};
  const w = boot(mem);
  const d = w.document;
  const settings = () => JSON.parse(mem['hullat.settings'] || '{}');
  const badge = () => d.getElementById('pdfBadge').textContent;

  // --- 1) فصل السمتين ---
  d.querySelectorAll('#libGrid .book')[1].click(); await sleep(50);
  ok(d.body.className === 'theme-desert', 'التطبيق صحراوي عند البدء');
  d.getElementById('rNight').click();
  ok(d.body.className === 'theme-desert', 'ليلي القارئ لم يغيّر سمة التطبيق');
  ok(settings().theme === 'desert' && settings().readTheme === 'night',
     'حُفظا منفصلين: تطبيق صحراوي وقراءة ليلية');
  ok(/#bookBody\{background:#10131c/.test(d.getElementById('bookBody').querySelector('style').textContent),
     'صفحة القراءة داكنة');
  d.getElementById('rBack').click(); await sleep(20);
  ok(d.body.className === 'theme-desert', 'المكتبة بقيت صحراوية بعد ليلي القراءة');
  // سمة التطبيق من الإعدادات لا تمس صفحة القراءة
  d.querySelector('#themePick [data-theme="heritage"]').click();
  ok(d.body.className === 'theme-heritage' && settings().readTheme === 'night',
     'سمة التطبيق تراثية والقراءة بقيت ليلية');
  d.querySelector('#readThemePick [data-theme="modern"]').click();
  ok(d.body.className === 'theme-heritage' && settings().readTheme === 'modern',
     'سمة صفحة القراءة عصرية والتطبيق بقي تراثيًا');
  ok(d.querySelector('#themePick [data-theme="heritage"]').classList.contains('on') &&
     d.querySelector('#readThemePick [data-theme="modern"]').classList.contains('on'),
     'منتقيا السمتين مميزان كلٌّ على حدة');
  d.querySelector('#themePick [data-theme="desert"]').click();
  d.querySelector('#readThemePick [data-theme="desert"]').click();

  // --- 3) علامات القارئ المنضّد: إضافة/قفز/حذف من زر علامة ---
  d.querySelectorAll('#libGrid .book')[1].click(); await sleep(50);
  d.getElementById('rMark').click(); await sleep(20);
  ok(d.getElementById('sheet').textContent.includes('لا علامات في هذا الكتاب بعد'),
     'القائمة الفارغة تشرح أين تُحفظ العلامات وأين تُوجد');
  d.querySelector('#sheet [data-act="add"]').click(); await sleep(20);
  let marks = JSON.parse(mem['hullat.bookmarks'] || '[]');
  ok(marks.length === 1 && marks[0].bookId === 'shamail', 'علامة أُضيفت من قائمة زر علامة');
  ok(d.getElementById('sheet').textContent.includes(marks[0].label) &&
     !!d.querySelector('#sheet [data-mark="0"]'), 'القائمة المحدّثة تعرض العلامة للقفز');
  d.querySelector('#sheet [data-del="0"]').click(); await sleep(20);
  ok(JSON.parse(mem['hullat.bookmarks']).length === 0, 'حذف العلامة من القائمة');
  d.querySelector('#sheet [data-act="add"]').click(); await sleep(20);
  d.querySelector('#sheet [data-mark="0"]').click(); await sleep(20);
  ok(!d.getElementById('sheet').classList.contains('on'), 'القفز للعلامة أغلق القائمة');
  d.getElementById('rBack').click(); await sleep(20);

  // علامات الكتاب من خياراته ⋮ في المكتبة (حتى المضمّن)
  const shamailCard = d.querySelectorAll('#libGrid .book')[1];
  ok(!!shamailCard.querySelector('.menubtn'), 'زر خيارات ⋮ على الكتاب المضمّن أيضًا');
  shamailCard.querySelector('.menubtn').click(); await sleep(20);
  const marksItem = [...d.querySelectorAll('#sheet .item')].find(i => i.textContent.includes('علاماتي'));
  ok(!!marksItem && marksItem.textContent.includes('١'), 'خيارات الكتاب تعرض «علاماتي (١)»');
  marksItem.click(); await sleep(20);
  ok(!!d.querySelector('#sheet [data-mark="0"]'), 'علامات الكتاب ظاهرة من المكتبة');
  d.querySelector('#sheet [data-mark="0"]').click(); await sleep(80);
  ok(d.getElementById('view-reader').classList.contains('on'), 'القفز من المكتبة فتح الكتاب عند العلامة');
  d.getElementById('rBack').click(); await sleep(20);

  // --- 2) تقليب PDF بالتمرير واللف ---
  ok(!d.getElementById('pdfPrev') && !d.getElementById('pdfNext') && !d.getElementById('pdfPager'),
     'أزرار السابق/التالي والعدّاد السفلي حُذفت');
  d.getElementById('importBookBtn').click(); await sleep(60);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');
  ok(badge().includes('١') && badge().includes('٣'), 'عدّاد عابر: ' + badge());
  const stage = d.getElementById('pdfStage');
  swipe(w, stage, 120, 5); await sleep(420);          // يمينًا = التالية
  ok(badge().includes('٢'), 'تمرير يمينًا قدّم للصفحة الثانية');
  swipe(w, stage, 120, 5); await sleep(420);
  ok(badge().includes('٣'), 'تمرير يمينًا قدّم للثالثة');
  swipe(w, stage, 120, 5); await sleep(420);
  ok(badge().includes('١'), 'بعد الأخيرة لفّ إلى الأولى');
  swipe(w, stage, -120, 5); await sleep(420);         // يسارًا = السابقة
  ok(badge().includes('٣'), 'قبل الأولى لفّ إلى الأخيرة');
  swipe(w, stage, -120, 5); await sleep(420);
  ok(badge().includes('٢'), 'تمرير يسارًا رجع للسابقة');
  // تمريرة قصيرة أو عمودية لا تقلّب
  swipe(w, stage, 30, 0); await sleep(420);
  ok(badge().includes('٢'), 'تمريرة قصيرة لم تقلّب');
  swipe(w, stage, 80, 200); await sleep(420);
  ok(badge().includes('٢'), 'تمريرة عمودية لم تقلّب');
  // ليلي PDF لا يغيّر التطبيق
  d.getElementById('pdfNight').click();
  ok(d.getElementById('pdfImg').classList.contains('night') && d.body.className === 'theme-desert',
     'ليلي PDF على الصفحة فقط والتطبيق صحراوي');
  ok(settings().readTheme === 'night' && settings().theme === 'desert', 'حفظ منفصل في قارئ PDF');
  d.getElementById('pdfNight').click();
  // نقرة تخفي الأشرطة ولا تقلّب
  swipe(w, stage, 2, 2); await sleep(500); /* مهلة النقرة المزدوجة 1.9 */
  ok(d.getElementById('view-pdf').classList.contains('immersive') && badge().includes('٢'),
     'نقرة أخفت الأشرطة دون تقليب');
  swipe(w, stage, 2, 2); await sleep(500); /* مهلة النقرة المزدوجة 1.9 */
  ok(!d.getElementById('view-pdf').classList.contains('immersive'), 'نقرة ثانية أعادت الأشرطة');
  // وهي مكبّرة: التمرير لا يقلّب
  const pinchStart = new w.Event('touchstart');
  pinchStart.touches = [{ clientX: 150, clientY: 300 }, { clientX: 250, clientY: 300 }];
  pinchStart.timeStamp = 2000; stage.dispatchEvent(pinchStart);
  const pinchMove = new w.Event('touchmove');
  pinchMove.touches = [{ clientX: 50, clientY: 300 }, { clientX: 350, clientY: 300 }];
  pinchMove.timeStamp = 2100; stage.dispatchEvent(pinchMove);
  const pinchEnd = new w.Event('touchend');
  pinchEnd.touches = []; pinchEnd.changedTouches = [{ clientX: 350, clientY: 300 }];
  pinchEnd.timeStamp = 2200; stage.dispatchEvent(pinchEnd);
  ok(/scale\((?!1\))/.test(d.getElementById('pdfImg').style.transform),
     'القرصة كبّرت الصفحة: ' + d.getElementById('pdfImg').style.transform);
  swipe(w, stage, 160, 0); await sleep(420);
  ok(badge().includes('٢'), 'وهي مكبّرة التمرير للتحريك لا للتقليب');
  // علامات PDF: إضافة وحذف من القائمة
  d.getElementById('pdfMark').click(); await sleep(20);
  ok(d.getElementById('sheet').textContent.includes('لا علامات'), 'قائمة علامات PDF فارغة بشرح');
  d.querySelector('#sheet [data-act="add"]').click(); await sleep(20);
  marks = JSON.parse(mem['hullat.bookmarks']);
  ok(marks.some(m => m.bookId === 'pdfT' && m.page === 1), 'علامة PDF حُفظت عند الصفحة الثانية');
  const delBtn = d.querySelector('#sheet [data-del="0"]');
  ok(!!delBtn, 'زر حذف بجانب علامة PDF');
  delBtn.click(); await sleep(20);
  ok(!JSON.parse(mem['hullat.bookmarks']).some(m => m.bookId === 'pdfT'), 'علامة PDF حُذفت');
  d.getElementById('scrim').click();

  // --- ترحيل إعدادات 1.5: ليلي جاء من القارئ ---
  const mem2 = { 'hullat.settings': JSON.stringify({ theme: 'night', prevTheme: 'heritage', font: 20 }) };
  const w2 = boot(mem2);
  const s2 = JSON.parse(mem2['hullat.settings']);
  ok(w2.document.body.className === 'theme-heritage', 'ترحيل: التطبيق عاد لسمته التراثية');
  ok(s2.readTheme === 'night' && s2.theme === 'heritage', 'ترحيل: الليلي صار لصفحة القراءة فقط');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
