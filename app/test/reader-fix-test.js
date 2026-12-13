/* اختبار إصلاحات 1.1: تراكب الغلاف/الفهرس، زر ليلي، إخفاء الشريط بالنقر */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const appCss = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(!/(^|\n)\.cover\{/.test(appCss), 'لا صنف .cover عام في app.css يصادم غلاف الكتاب');
  ok(/\.bookcover\{height:118px/.test(appCss), 'بطاقة المكتبة صارت .bookcover');
  ok(!appCss.includes('</style>'), 'لا وسم </style> شارد في app.css');
  ok(/#view-reader\.immersive \.rbar[^{]*\{[^}]*translateY\(-110%\)/.test(appCss), 'CSS إخفاء الشريط في الوضع الصافي');

  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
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

  ok(d.querySelectorAll('#libGrid .bookcover').length === 2, 'بطاقات المكتبة بالصنف الجديد');
  ok(!!d.getElementById('rNight'), 'زر ليلي موجود في شريط القارئ');

  for (const idx of [0, 1]) {
    d.querySelectorAll('#libGrid .book')[idx].click();
    await sleep(50);
    const body = d.getElementById('bookBody');
    const css = body.querySelector('style').textContent;
    ok(/#bookBody \.cover\{height:auto !important;display:flex/.test(css),
      'كتاب ' + idx + ': الغلاف بارتفاع تلقائي لا 118px');
    ok(/#bookBody \.cover\{[^}]*min-height:calc\(100vh/.test(css),
      'كتاب ' + idx + ': الغلاف بارتفاع الشاشة مستقل');
    ok(/#bookBody h2\.toc-title,#bookBody \.toc h2\{[^}]*border-top/.test(css),
      'كتاب ' + idx + ': الفهرس مستقل بعد الغلاف بفاصل');
    const cover = body.querySelector('.cover');
    const tocTitle = body.querySelector('h2.toc-title, .toc h2');
    ok(cover && tocTitle && (cover.compareDocumentPosition(tocTitle) & 4),
      'كتاب ' + idx + ': الغلاف قبل الفهرس في البنية');
    ok(!cover.contains(tocTitle), 'كتاب ' + idx + ': الفهرس خارج إطار الغلاف');
    d.getElementById('rBack').click();
    await sleep(20);
  }

  // فتح الشمائل لاختبار الليلي والنقر
  d.querySelectorAll('#libGrid .book')[1].click();
  await sleep(50);
  const body = d.getElementById('bookBody');
  const reader = d.getElementById('view-reader');

  ok(d.body.className === 'theme-desert', 'البدء بالصحراوي');
  d.getElementById('rNight').click();
  ok(d.body.className === 'theme-desert', 'زر ليلي لم يغيّر سمة التطبيق (1.6)');
  ok(JSON.parse(mem['hullat.settings']).readTheme === 'night' &&
     JSON.parse(mem['hullat.settings']).theme === 'desert', 'ليلي القراءة حُفظ منفصلًا عن سمة التطبيق');
  ok(/#bookBody\{background:#10131c !important;color:#e8e4d8 !important/.test(body.querySelector('style').textContent),
    'خلفية الكتاب داكنة ونصه فاتح في الليلي');
  ok(d.getElementById('rNight').classList.contains('on'), 'زر ليلي مفعّل بصريًا');
  d.getElementById('rNight').click();
  ok(d.body.className === 'theme-desert', 'النقرة الثانية أعادت قراءة نهارية');
  ok(JSON.parse(mem['hullat.settings']).readTheme === 'desert', 'العودة حُفظت في سمة القراءة');

  // الأبيض والأسود مقابل الأصلي
  ok(!!d.getElementById('rBW'), 'زر أبيض وأسود بجانب ليلي');
  d.getElementById('rBW').click();
  ok(/#bookBody\{background:#ffffff !important;color:#000000 !important/.test(body.querySelector('style').textContent),
    'أبيض وأسود: خلفية بيضاء ونص أسود');
  ok(/#bookBody h2\{color:#000000 !important\}/.test(body.querySelector('style').textContent),
    'أبيض وأسود: عناوين سوداء بلا ألوان');
  ok(JSON.parse(mem['hullat.settings']).colorMode === 'bw', 'اختيار الأبيض والأسود حُفظ');
  ok(d.getElementById('rBW').textContent === 'الأصلي', 'الزر صار «الأصلي» للرجوع');
  // مع الليلي: ينعكس أسود/أبيض دون تعارض
  d.getElementById('rNight').click();
  ok(/#bookBody\{background:#000000 !important;color:#ffffff !important/.test(body.querySelector('style').textContent),
    'أبيض وأسود مع الليلي: أسود وأبيض');
  d.getElementById('rNight').click();
  d.getElementById('rBW').click();
  ok(/#bookBody\{background:#fbf3df !important/.test(body.querySelector('style').textContent),
    'الرجوع للأصلي: ألوان الكتاب الكريمية');
  ok(JSON.parse(mem['hullat.settings']).colorMode === 'original', 'الأصلي حُفظ');

  // النقر يخفي/يظهر الشريط
  const p = body.querySelector('p.hadith');
  p.click();
  ok(reader.classList.contains('immersive'), 'نقرة على النص أخفت الشريط العلوي');
  p.click();
  ok(!reader.classList.contains('immersive'), 'نقرة ثانية أعادت الشريط');

  // رابط في الفهرس لا يخفي الشريط
  const tocLink = body.querySelector('ul.toc a, .toc a');
  tocLink.click();
  ok(!reader.classList.contains('immersive'), 'نقر رابط الفهرس لا يخفي الشريط');

  // وضع التصحيح لا يخفي الشريط
  d.getElementById('rEdit').click();
  p.click();
  await sleep(20);
  ok(!reader.classList.contains('immersive'), 'النقر في وضع التصحيح لا يخفي الشريط');
  d.getElementById('scrim').click();
  d.getElementById('rEdit').click();

  // محرك التنضيد: غلاف شاشة مستقل دون مساس بالطباعة
  const E = w.HullatEngine;
  const bookCss = E.bookCSS('desert');
  ok(/@media screen\{\.cover\{min-height:calc\(100vh/.test(bookCss), 'محرك التنضيد: غلاف بارتفاع الشاشة على الشاشة فقط');
  ok(/@page\{size:A5/.test(bookCss), 'محرك التنضيد: CSS الطباعة A5 باقٍ');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
