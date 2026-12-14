/* اختبار 1.38: إنزال تحديد الصفحات (السابق/الصفحة ١ من ٢/التالي)
   تحت جملة «إن لم تكتب عنوانًا…» قبل محرر الصفحة مباشرة،
   وتقليل حجم صفحات التطبيق قليلًا (عناصر الواجهة وحقولها
   وخطوطها أصغر باعتدال) دون مساس بحجم خط كتابه المختار */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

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

const mem = {};
const w = boot(mem), d = w.document;
const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true }));

/* الموضع: بعد جملة «إن لم تكتب» وقبل محرر الصفحة مباشرة */
const pager = d.querySelector('#wrEditor .pager');
const notes = Array.prototype.slice.call(d.querySelectorAll('#wrEditor p.note'));
const note = notes.filter(n => n.textContent.includes('إن لم تكتب عنوانًا'))[0];
const wrap = d.getElementById('wrPageWrap');
ok(!!pager && !!note && !!wrap, 'المحدّد والجملة والمحرر موجودة');
ok(note.nextElementSibling === pager, 'المحدّد تحت جملة «إن لم تكتب عنوانًا…» مباشرة');
ok(pager.nextElementSibling === wrap, 'المحدّد قبل محرر الصفحة مباشرة');
ok(d.getElementById('wrPrev').parentNode === pager &&
   d.getElementById('wrNext').parentNode === pager &&
   d.getElementById('wrCounter').parentNode === pager,
   'السابق والعداد والتالي داخل المحدّد');

/* الوظيفة كما هي: كتاب صفحتين والتنقل بينهما من الموضع الجديد */
d.querySelector('[data-view="write"]').click();
d.getElementById('wrNew').click();
const ed = d.getElementById('wrPage');
ed.innerHTML = 'الصفحة الأولى.'; ev(ed, 'input');
d.getElementById('wrAddPage').click();
ed.innerHTML = 'الصفحة الثانية.'; ev(ed, 'input');
ok(d.getElementById('wrCounter').textContent.includes('٢ من ٢'),
   'العداد: الصفحة ٢ من ٢');
d.getElementById('wrPrev').click();
ok(ed.textContent.includes('الأولى') &&
   d.getElementById('wrCounter').textContent.includes('١ من ٢'),
   'السابق يعيد الأولى بعدّادها');
d.getElementById('wrNext').click();
ok(ed.textContent.includes('الثانية') &&
   d.getElementById('wrCounter').textContent.includes('٢ من ٢'),
   'التالي يعيد الثانية بعدّادها');

/* أحجام الواجهة أصغر باعتدال، وخط الكتاب المختار لا يُمسّ */
const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
ok(/\.hero h1\{font-size:25px/.test(css) && /\.hero\{[^}]*padding:16px 14px 26px/.test(css),
   'الترويسة أصغر: عنوان ٢٥ (1.40) وحشوة أخفّ');
ok(/input\[type=text\],textarea,select\{[^}]*font-size:14px/.test(css) &&
   /label\.f\{[^}]*font-size:13px/.test(css) &&
   /\.note\{font-size:12px/.test(css),
   'الحقول ١٤ والعناوين ١٣ والملحوظات ١٢ (1.40)');
ok(/\.btn\{[^}]*font-size:14px/.test(css) && /\.btn\.small\{[^}]*font-size:12px/.test(css) &&
   /\.nav button\{[^}]*font-size:13px/.test(css),
   'الأزرار والتبويبات أصغر قليلًا');
ok(/\.bookcover\{height:80px/.test(css) && /\.colorpick\{width:100%;height:36px/.test(css),
   'بطاقات المكتبة واختيار اللون أصغر');
ok(/#bookBody\{font-size:var\(--bookfont,20px\)/.test(css),
   'خط القراءة الافتراضي كما هو — حجم كتابه المختار لا يُمسّ');
/* حجم خط صفحته المختار يبقى كما اختاره في المحرر */
d.getElementById('wrSize').value = 26;
ev(d.getElementById('wrSize'), 'input');
ok(ed.style.fontSize === '26px', 'حجم خط صفحته المختار ٢٦ كما هو في المحرر');

console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
process.exit(fail ? 1 : 0);
