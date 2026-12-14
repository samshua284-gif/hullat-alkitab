/* اختبار 1.2 محدّث 1.71: قرصة المنضّد تكبّر كلمات الصفحة نفسها
   داخلها بلا إعادة تصفيح ولا مساس بخط الإعدادات، ونقرة بلا
   تحديد، وضغط مطوّل للتحديد */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/\.rbar[^{]*\{[^}]*user-select:none/.test(css), 'شريط القارئ لا يُحدَّد فلا يظهر شريط النسخ فوقه');
  ok(/#bookBody\{[^}]*user-select:text/.test(css), 'نص الكتاب يبقى قابلًا للتحديد والنسخ');
  ok(/#bookBody\{[^}]*touch-action:pan-y/.test(css), 'القرصة تصل لمعالج القارئ لا لتكبير الصفحة');
  ok(/#view-reader\.selecting \.rbar\{[^}]*translateY\(-110%\)/.test(css), 'شريط القارئ ينسحب عند التحديد فلا يزاحم شريط النسخ');
  const java = fs.readFileSync(process.env.HOME + '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
  ok(/setSupportZoom\(false\)/.test(java) && /setBuiltInZoomControls\(false\)/.test(java),
    'تكبير WebView المدمج موقوف في Java');

  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  ok(/id="fontRange" min="14" max="44"/.test(html), 'منزلق الخط 14–44 (70٪–220٪)');
  ok(/id="pinchBadge"/.test(html), 'مؤشر نسبة القرصة موجود');

  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    ttsSpeak: (t, cb) => setTimeout(() => w.HullatCallback(cb, true, ''), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  const body = d.getElementById('bookBody');
  const reader = d.getElementById('view-reader');
  const fontPx = () => parseFloat(body.style.getPropertyValue('font-size'));
  const savedFont = () => JSON.parse(mem['hullat.settings']).font;

  function touch(type, touches, changed, timeStamp) {
    const ev = new w.Event(type, { bubbles: true, cancelable: true });
    ev.touches = touches;
    ev.changedTouches = changed || touches;
    if (timeStamp != null) Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
    body.dispatchEvent(ev);
    return ev;
  }
  const two = dist => [{ clientX: 100, clientY: 300 }, { clientX: 100 + dist, clientY: 300 }];

  d.querySelectorAll('#libGrid .book')[1].click();
  await sleep(50);
  ok(fontPx() === 20, 'البدء بخط الأساس 20px');

  // قرصة تكبير: مسافة 100 ← 150 = 150٪
  touch('touchstart', two(100));
  const mv = touch('touchmove', two(150));
  ok(mv.defaultPrevented, 'حركة القرصة ممنوعة من تمرير/تحديد الصفحة');
  ok(w.HullatApp.getPaged().zoom === 1 &&
     w.HullatApp.getPaged().fontZoom === 1.5 && fontPx() === 20,
    'قرصة التكبير كبّرت كلمات الصفحة إلى ١٥٠٪ بلا تصفيح ولا خط عام');
  ok(d.getElementById('pinchBadge').classList.contains('on'), 'مؤشر النسبة ظاهر أثناء القرصة');
  ok(d.getElementById('pinchBadge').textContent.includes('١٥٠'), 'المؤشر يعرض ١٥٠٪');
  touch('touchend', [two(150)[0]], [two(150)[1]]);
  ok(fontPx() === 20 && +d.getElementById('fontRange').value === 20 &&
     w.HullatApp.getPaged().fontZoom === 1.5,
    'رفع الإصبع بلا إعادة تصفيح والخط العام ومنزلقه كما هما');

  // النقرة التالية للقرصة لا تبدّل الشريط
  body.querySelector('p.hadith').click();
  ok(!reader.classList.contains('immersive'), 'نقرة ما بعد القرصة لا تخفي الشريط');

  // قرصة تصغير شديدة تعيدها لحجمها الطبيعي ولا تنزل عنه
  await sleep(500);
  touch('touchstart', two(200));
  touch('touchmove', two(40));
  touch('touchend', [two(40)[0]], [two(40)[1]]);
  ok(w.HullatApp.getPaged().fontZoom === 1 && fontPx() === 20,
    'قرصة التصغير أعادتها طبيعية ولم تنزل عنها');

  // قرصة تكبير شديدة تُقصّ عند ٣٠٠٪ داخل الصفحة
  await sleep(500);
  touch('touchstart', two(50));
  touch('touchmove', two(400));
  touch('touchend', [two(400)[0]], [two(400)[1]]);
  ok(w.HullatApp.getPaged().fontZoom === 3 && fontPx() === 20,
    'قرصة التكبير توقفت عند كلمات ٣٠٠٪ داخل الصفحة');
  ok(d.getElementById('pinchBadge').textContent.includes('٣٠٠'), 'المؤشر يعرض ٣٠٠٪');

  // المنزلق يحرّك الخط نفسه ويحفظ
  const range = d.getElementById('fontRange');
  range.value = 20;
  range.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(fontPx() === 20 && savedFont() === 20, 'المنزلق أعاد الخط إلى 20px وحفظه');

  // يُطبق على الكتب كلها: افتح الكتاب الآخر
  range.value = 32;
  range.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('rBack').click();
  await sleep(20);
  d.querySelectorAll('#libGrid .book')[0].click();
  await sleep(50);
  ok(fontPx() === 32, 'حجم الخط مطبق على الكتاب الثاني أيضًا');

  // نقرة عادية: لا تحديد، وتبدّل الشريط
  await sleep(600);
  const p = body.querySelector('p');
  touch('touchstart', [{ clientX: 100, clientY: 300 }], null, 1000);
  touch('touchend', [], [{ clientX: 101, clientY: 301 }], 1120);
  const selAfterTap = w.getSelection();
  ok(!selAfterTap || selAfterTap.isCollapsed, 'النقرة العادية لا تصنع تحديدًا');
  p.click();
  ok(reader.classList.contains('immersive'), 'النقرة العادية أخفت الشريط');
  p.click();
  ok(!reader.classList.contains('immersive'), 'نقرة ثانية أعادت الشريط');

  // ضغط مطوّل: تحديد ينسحب معه الشريط، ورفعه لا يبدّل الإخفاء
  touch('touchstart', [{ clientX: 100, clientY: 300 }], null, 2000);
  const rangeSel = d.createRange();
  rangeSel.selectNodeContents(p);
  const sel = w.getSelection();
  sel.removeAllRanges(); sel.addRange(rangeSel);
  d.dispatchEvent(new w.Event('selectionchange'));
  ok(reader.classList.contains('selecting'), 'التحديد بالضغط المطوّل سحب شريط القارئ عن شريط النسخ');
  touch('touchend', [], [{ clientX: 100, clientY: 300 }], 2800);
  p.click();
  ok(!reader.classList.contains('immersive'), 'رفع الضغط المطوّل لا يخفي الشريط');
  sel.removeAllRanges();
  d.dispatchEvent(new w.Event('selectionchange'));
  ok(!reader.classList.contains('selecting'), 'زوال التحديد أعاد شريط القارئ');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
