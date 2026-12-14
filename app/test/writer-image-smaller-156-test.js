/* اختبار 1.56: تصغير الصورة في «اكتب كتابك» أكثر من حدّه القديم
   «صغير» ٤٥٪ — درجتان إضافيتان أصغر (٣٠٪ و١٨٪) بزر تصغير وقائمة
   الحجم، وانعكاسهما في الحفظ والتنضيد وHTML وPDF، وبقاء التكبير
   والتعليق والنقل والحذف */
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
function tap(w, el) {
  for (const t of ['pointerdown', 'pointerup', 'click'])
    el.dispatchEvent(new w.MouseEvent(t, { bubbles: true, cancelable: true }));
}

(async () => {
  const mem = {};
  let w = boot(mem), d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  tap(w, d.getElementById('wrNew'));
  d.getElementById('wrTitle').value = 'مهجرا';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'فقرة قبل الصورة.<br><br>فقرة بعد الصورة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  const r = d.createRange();
  r.setStart(ed.firstChild, 'فقرة قبل الصورة.'.length); r.collapse(true);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  d.dispatchEvent(new w.Event('selectionchange'));
  tap(w, d.getElementById('wrAddImage'));
  await sleep(60);
  let fig = ed.querySelector('figure.wr-fig');
  const width = () => fig.querySelector('img').style.width;
  ok(width() === '70%', 'الافتراضي متوسط ٧٠٪ كما كان');

  /* تصغير متكرر: ٧٠ ← ٤٥ (الحد القديم) ← ٣٠ ← ١٨ ثم يقف */
  tap(w, fig.querySelector('[data-act="smaller"]'));
  ok(width() === '45%', 'تصغير أول إلى صغير ٤٥٪ (الحد القديم)');
  tap(w, fig.querySelector('[data-act="smaller"]'));
  ok(width() === '30%', 'تصغير ثانٍ أبعد من الحد القديم إلى أصغر ٣٠٪');
  tap(w, fig.querySelector('[data-act="smaller"]'));
  ok(width() === '18%', 'تصغير ثالث إلى صغير جدًا ١٨٪');
  tap(w, fig.querySelector('[data-act="smaller"]'));
  ok(width() === '18%', 'عند أصغر حد يقف ولا يختفي');

  /* التكبير يرجع بالدرجات نفسها حتى كامل العرض */
  tap(w, fig.querySelector('[data-act="bigger"]'));
  ok(width() === '30%', 'تكبير من الأصغر إلى ٣٠٪');
  tap(w, fig.querySelector('[data-act="smaller"]'));
  ok(width() === '18%', 'رجوع إلى ١٨٪ للاختبارات التالية');

  /* قائمة الحجم في لوحة الصورة فيها الدرجتان ومختارة الحالية */
  tap(w, fig.querySelector('[data-act="caption"]'));
  const sizeSel = d.querySelector('[data-size]');
  const vals = [...sizeSel.options].map(o => o.value);
  ok(vals.join(',') === 'tiny,xsmall,small,medium,full' && sizeSel.value === 'tiny',
     'قائمة الحجم بخمس درجات والحالية صغير جدًا: ' + vals.join(','));
  const cap = d.querySelector('[data-cap]');
  cap.value = 'في مهجرا';
  cap.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(fig.querySelector('figcaption').textContent === 'في مهجرا', 'التعليق باقٍ يعمل عند أصغر حجم');

  /* الحفظ وإعادة الفتح: الحجم الجديد محفوظ في المسودة */
  await sleep(700);
  const saved = JSON.parse(mem['hullat.drafts']);
  const imgId = Object.keys(saved[0].images)[0];
  ok(saved[0].images[imgId].size === 'tiny', 'الحجم صغير جدًا محفوظ في المسودة');
  w = boot(mem); d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click(); await sleep(30);
  const ed2 = d.getElementById('wrPage');
  fig = ed2.querySelector('figure.wr-fig');
  ok(fig && fig.querySelector('img').style.width === '18%' &&
     fig.querySelector('figcaption').textContent === 'في مهجرا',
     'بعد إعادة الفتح الصورة ١٨٪ بتعليقها');

  /* التنضيد وHTML وPDF: العرض ١٨٪ في المخرجات كلها */
  const book = w.HullatWriter.draftToBook();
  const html = w.HullatEngine.renderBookHTML(book, 'desert');
  ok(html.includes('width:18%') && html.includes('في مهجرا'),
     'التنضيد/HTML فيه الصورة بعرض ١٨٪ وتعليقها');
  d.getElementById('wrPdf').click(); await sleep(60);
  ok(mem.__printed.includes('width:18%'), 'PDF فيه الصورة بعرض ١٨٪');

  /* النقل والحذف باقيان عند أصغر حجم */
  fig.querySelector('img').click(); await sleep(20);
  d.querySelector('[data-down]').click(); await sleep(30);
  ok(w.HullatWriter.pageText().indexOf('[[صورة:') >
     w.HullatWriter.pageText().indexOf('فقرة بعد'),
     'نقل الصورة الصغيرة لأسفل يعمل');
  fig = ed2.querySelector('figure.wr-fig');
  tap(w, fig.querySelector('[data-act="del"]')); await sleep(30);
  ok(!ed2.querySelector('figure.wr-fig'), 'حذف الصورة الصغيرة يعمل');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
