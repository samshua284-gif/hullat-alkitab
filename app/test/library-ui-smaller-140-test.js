/* اختبار 1.40: مربعات كتب المكتبة أصغر (أربعة في الصف، غلاف
   ٨٠ بدل ١٠٤) فتظهر كتب أكثر في الشاشة، وبطاقة «أكمل قراءتك»
   أخفّ، وواجهة صفحات التطبيق أصغر قليلًا زيادة على 1.38،
   دون مساس بحجم خط كتابه في القراءة والتنضيد */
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
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  /* مربعات الكتب: أربعة في الصف وغلاف أصغر */
  ok(/\.book\{width:calc\(25% - 7px\)/.test(css), 'أربعة كتب في الصف بدل ثلاثة');
  ok(/\.bookcover\{height:80px[^}]*font-size:13px/.test(css), 'الغلاف ٨٠ بدل ١٠٤ وخطه ١٣ بدل ١٥');
  ok(/\.book \.bt\{font-size:12px/.test(css) && /\.book \.ba\{font-size:10px/.test(css),
     'العنوان ١٢ والمؤلف/المعلومات ١٠ مقروءة');
  ok(/\.book \.menubtn\{[^}]*width:26px;height:26px/.test(css), 'زر الخيارات ٢٦ بدل ٣٠');
  ok(/\.grid\{display:flex;flex-wrap:wrap;gap:9px;padding:0 12px\}/.test(css), 'شبكة أخفّ: فجوة ٩ وحشوة ١٢');
  /* بطاقة أكمل قراءتك أخفّ */
  ok(/\.feat\{margin:0 12px;[^}]*padding:10px 12px/.test(css) &&
     /\.feat \.t\{font-size:17px/.test(css) && /\.feat \.a\{font-size:12px/.test(css),
     'بطاقة «أكمل قراءتك» أخفّ: عنوان ١٧ بدل ٢٠');
  /* واجهة التطبيق أصغر قليلًا زيادة على 1.38 */
  ok(/\.hero h1\{font-size:25px/.test(css) && /\.hero\{[^}]*padding:16px 14px 26px/.test(css),
     'الترويسة: عنوان ٢٥ بدل ٢٨ وحشوة أخفّ');
  ok(/input\[type=text\],textarea,select\{[^}]*font-size:14px/.test(css) &&
     /label\.f\{[^}]*font-size:13px/.test(css) && /\.note\{font-size:12px/.test(css),
     'الحقول ١٤ والعناوين ١٣ والملحوظات ١٢');
  ok(/\.btn\{[^}]*font-size:14px/.test(css) && /\.btn\.small\{[^}]*font-size:12px/.test(css) &&
     /\.nav button\{[^}]*font-size:13px/.test(css),
     'الأزرار ١٤ والصغيرة ١٢ والتبويبات ١٣');
  ok(/\.card\{[^}]*padding:9px 12px;margin:8px 12px/.test(css) &&
     /\.colorpick\{width:100%;height:36px/.test(css),
     'البطاقات واختيار اللون أخفّ');
  ok(/#bookBody\{font-size:var\(--bookfont,20px\)/.test(css),
     'خط القراءة الافتراضي كما هو — حجم كتابه لا يُمسّ');

  /* المكتبة تعمل: كتب بعناوينها وزر خيارات يفتح ورقته */
  const mem = {};
  const w = boot(mem), d = w.document;
  await sleep(30);
  const cards = d.querySelectorAll('#libGrid .book');
  ok(cards.length >= 2, 'بطاقات الكتب ظاهرة في المكتبة (' + cards.length + ')');
  ok(Array.prototype.every.call(cards, c =>
       c.querySelector('.bookcover') && c.querySelector('.bt').textContent.trim() &&
       c.querySelector('.menubtn')),
     'كل بطاقة بغلاف وعنوان وزر خيارات');
  cards[0].querySelector('.menubtn').click();
  await sleep(30);
  const sheet = d.querySelector('.sheet.on');
  ok(!!sheet && sheet.textContent.includes('تغيير الاسم'),
     'زر الخيارات يعمل ويفتح ورقة خيارات الكتاب');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
