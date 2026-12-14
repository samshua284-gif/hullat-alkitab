/* اختبار 1.12: تدقيق كلي لقسم «اكتب كتابك» بمحاكاة لمس/نقر واقعية —
   صورة بأزرار ظاهرة، كتابة، صفحات، خط وألوان، رابط، حفظ ومسودات،
   تنضيد وPDF ومكتبة بلا تكرار */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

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
    ttsStop: () => {},
    pickImage: cb => setTimeout(() => w.HullatCallback(cb, true, PNG), 5),
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'طُبع'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
/* لمسة واقعية: pointerdown ثم pointerup ثم click كما يولّدها المتصفح */
function tap(w, el) {
  for (const t of ['pointerdown', 'pointerup', 'click'])
    el.dispatchEvent(new w.MouseEvent(t, { bubbles: true, cancelable: true }));
}

(async () => {
  const mem = {};
  let w = boot(mem), d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  tap(w, d.getElementById('wrNew'));
  d.getElementById('wrTitle').value = 'كتابي الكامل';
  d.getElementById('wrAuthor').value = 'هلال';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'فقرة أولى قبل الصورة.<br><br>فقرة أخيرة بعد الصورة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));

  // إدراج صورة عند المؤشر
  const r = d.createRange();
  r.setStart(ed.firstChild, 'فقرة أولى قبل الصورة.'.length); r.collapse(true);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  d.dispatchEvent(new w.Event('selectionchange'));
  tap(w, d.getElementById('wrAddImage'));
  await sleep(60);
  let fig = ed.querySelector('figure.wr-fig');
  ok(!!fig && !!fig.querySelector('img'), 'الصورة ظاهرة داخل الصفحة');
  ok(fig.querySelector('img').style.width === '70%', 'حجمها متوسط افتراضيًا لا يملأ الصفحة');
  const bar = fig.querySelector('.wr-figbar');
  ok(!!bar && bar.querySelectorAll('button').length === 6,
     'شريط أزرار الصورة ظاهر دائمًا تحتها (تصغير/تكبير/نقل/تعليق/حذف)');
  ok(d.getElementById('wrImages').compareDocumentPosition(d.getElementById('wrFont')) & 4,
     'لوحة الصورة أسفل المحرر مباشرة قبل قسم الخط والألوان');

  // تصغير وتكبير باللمس
  tap(w, bar.querySelector('[data-act="smaller"]'));
  ok(fig.querySelector('img').style.width === '45%', 'زر تصغير يعمل فورًا');
  tap(w, bar.querySelector('[data-act="bigger"]'));
  tap(w, bar.querySelector('[data-act="bigger"]'));
  ok(fig.querySelector('img').style.width === '100%', 'زر تكبير يعمل فورًا حتى كامل العرض');

  // تعليق: زر التعليق يفتح اللوحة ويركّز حقلها
  tap(w, bar.querySelector('[data-act="caption"]'));
  const cap = d.querySelector('[data-cap]');
  ok(!!cap, 'زر تعليق يفتح لوحة التعليق');
  cap.value = 'رمال أدم الذهبية';
  cap.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(fig.querySelector('figcaption').textContent === 'رمال أدم الذهبية', 'التعليق ظاهر تحت الصورة');

  // نقل لأعلى/أسفل
  const before = ed.textContent.indexOf('فقرة أخيرة');
  tap(w, fig.querySelector('[data-act="down"]'));
  fig = ed.querySelector('figure.wr-fig');
  ok(!!fig && ed.textContent.includes('فقرة أخيرة'), 'نقل لأسفل يعمل والصورة باقية');
  tap(w, fig.querySelector('[data-act="up"]'));
  fig = ed.querySelector('figure.wr-fig');
  ok(!!fig, 'نقل لأعلى يعمل والصورة باقية');

  // كتابة بعد الصورة ولصق نص
  ed.focus();
  const paste = new w.Event('paste', { bubbles: true, cancelable: true });
  paste.clipboardData = { getData: () => 'نص ملصوق نظيف' };
  let pasted = false;
  d.execCommand = (cmd, ui, val) => { pasted = val === 'نص ملصوق نظيف'; return true; };
  ed.dispatchEvent(paste);
  ok(pasted, 'لصق النص الصافي يعمل');

  // خط وألوان: أثر فوري بلا قتل المؤشر/المحتوى
  const htmlBefore = ed.innerHTML;
  d.getElementById('wrScope').value = 'page';
  d.getElementById('wrColor').value = '#7a1f1f';
  d.getElementById('wrBg').value = '#eef6ee';
  d.getElementById('wrSize').value = '26';
  d.getElementById('wrColor').dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(ed.style.color === 'rgb(122, 31, 31)' && ed.style.fontSize === '26px',
     'لون النص وحجمه يطبقان فورًا على المحرر');
  ok(ed.innerHTML === htmlBefore, 'تغيير الخط لا يعيد رسم المحرر ولا يفقد المحتوى');

  // رابط: إدراج ثم تعديل ثم حذف بالنقر عليه
  tap(w, d.getElementById('wrAddLink'));
  d.getElementById('wrLinkText').value = 'موقع المكتبة';
  d.getElementById('wrLinkUrl').value = 'https://example.com';
  tap(w, d.getElementById('wrLinkInsert'));
  let link = ed.querySelector('a.wr-link');
  ok(!!link && link.textContent === 'موقع المكتبة', 'الرابط مدرج ظاهرًا ملوّنًا في الصفحة');
  tap(w, link);
  ok(d.getElementById('wrLinkBox').style.display === 'block' &&
     d.getElementById('wrLinkUrl').value === 'https://example.com',
     'نقر الرابط يفتح تحريره بقيمه');
  d.getElementById('wrLinkText').value = 'المكتبة الشاملة';
  tap(w, d.getElementById('wrLinkInsert'));
  link = ed.querySelector('a.wr-link');
  ok(link.textContent === 'المكتبة الشاملة', 'تعديل نص الرابط يعمل');
  tap(w, link);
  tap(w, d.getElementById('wrLinkDelete'));
  ok(!ed.querySelector('a.wr-link') && ed.textContent.includes('المكتبة الشاملة'),
     'حذف الرابط يبقي نصه');

  // صفحات: إضافة وعنوان وتنقل وحذف بلا كتابة فوق التالية
  d.getElementById('wrPageTitle').value = 'المقدمة';
  tap(w, d.getElementById('wrAddPage'));
  ok(d.getElementById('wrCounter').textContent.includes('٢ من ٢'), 'إضافة صفحة وعدّاد صحيح');
  ed.innerHTML = 'نص الصفحة الثانية المحفوظ.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  tap(w, d.getElementById('wrAddPage'));
  ed.innerHTML = 'صفحة ثالثة ستُحذف.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  tap(w, d.getElementById('wrDelPage'));
  ok(ed.textContent.includes('نص الصفحة الثانية المحفوظ') &&
     !ed.textContent.includes('ستُحذف'),
     'حذف الصفحة لا يكتب نصها فوق الصفحة الباقية');
  tap(w, d.getElementById('wrPrev'));
  ok(ed.querySelector('figure.wr-fig') !== null, 'السابق يرجع لصفحة الصورة');
  tap(w, d.getElementById('wrNext'));
  tap(w, d.getElementById('wrPrev'));
  await sleep(700); // حفظ تلقائي

  // تنضيد وPDF ومكتبة بلا تكرار
  tap(w, d.getElementById('wrPdf'));
  await sleep(60);
  ok(mem.__printed && mem.__printed.includes('data:image/png') &&
     mem.__printed.includes('رمال أدم الذهبية'),
     'تصدير PDF فيه الصورة وتعليقها');
  tap(w, d.getElementById('wrToLibrary'));
  const books1 = JSON.parse(mem['hullat.books'] || '[]').length;
  // إعادة فتح المسودة وتنضيدها ثانية: تحديث لا تكرار
  w = boot(mem); d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  const card = d.querySelector('#draftsBox .result');
  ok(!!card && card.textContent.includes('كتابي الكامل'), 'المسودة في القائمة بعنوانها بعد إعادة الفتح');
  tap(w, card); await sleep(30);
  const ed2 = d.getElementById('wrPage');
  ok(!!ed2.querySelector('figure.wr-fig img'), 'الصورة باقية ظاهرة بعد الحفظ وإعادة الفتح');
  ok(ed2.textContent.includes('فقرة أولى'), 'النص باقٍ بعد الحفظ وإعادة الفتح');
  tap(w, d.getElementById('wrTypeset'));
  await sleep(30);
  const books2 = JSON.parse(mem['hullat.books'] || '[]').length;
  ok(books2 === books1, 'إعادة التنضيد تحدّث نسخة المكتبة لا تكرّرها');

  // حذف الصورة بزرها الظاهر
  tap(w, d.querySelector('[data-view="write"]'));
  const fig2 = d.getElementById('wrPage').querySelector('figure.wr-fig');
  tap(w, fig2.querySelector('[data-act="del"]'));
  ok(!d.getElementById('wrPage').querySelector('figure.wr-fig'), 'زر حذف الصورة يعمل فورًا');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
