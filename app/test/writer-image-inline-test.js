/* اختبار 1.10: صورة «اكتب كتابك» تظهر فعليًا داخل صفحة الكتابة في
   موضعها بحجمها وتعليقها، لا كتابة غريبة [[صورة:..]]؛ تبقى ظاهرة بعد
   الحفظ وإعادة الفتح، وفي التنضيد وتصدير PDF، وأزرارها عند نقرها */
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

(async () => {
  const mem = {};
  let w = boot(mem);
  let d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'كتاب الصورة الظاهرة';
  const ed = d.getElementById('wrPage');
  ok(ed.getAttribute('contenteditable') === 'true', 'محرر الصفحة يعرض الصور لا مربع نص');
  ed.innerHTML = 'فقرة قبل الصورة.<br><br>فقرة بعد الصورة.';
  const r = d.createRange();
  r.setStart(ed.firstChild, 'فقرة قبل الصورة.'.length); r.collapse(true);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  d.dispatchEvent(new w.Event('selectionchange'));
  d.getElementById('wrAddImage').click();
  await sleep(60);

  const fig = ed.querySelector('figure.wr-fig');
  ok(!!fig && !!fig.querySelector('img'), 'الصورة ظاهرة فعليًا داخل صفحة الكتابة');
  ok(fig.querySelector('img').src.startsWith('data:image/png'), 'الصورة نفسها لا رمزًا نصيًا');
  ok(!ed.textContent.includes('[[صورة:'), 'لا كتابة غريبة [[صورة:..]] في الصفحة');
  const nodes = Array.from(ed.childNodes);
  const figAt = nodes.indexOf(fig);
  ok(ed.textContent.indexOf('فقرة قبل') < ed.textContent.indexOf('فقرة بعد') && figAt > 0,
     'الصورة في موضعها بين الفقرتين');

  // تعليق وحجم يظهران داخل الصفحة فورًا
  const cap = d.querySelector('[data-cap]');
  ok(!!cap, 'أزرار الصورة ظهرت بعد إضافتها');
  cap.value = 'رمال أدم';
  cap.dispatchEvent(new w.Event('input'));
  ok(fig.querySelector('figcaption') && fig.querySelector('figcaption').textContent === 'رمال أدم',
     'التعليق ظاهر تحت الصورة داخل الصفحة');
  const sizeSel = d.querySelector('[data-size]');
  sizeSel.value = 'small';
  sizeSel.dispatchEvent(new w.Event('change'));
  ok(fig.querySelector('img').style.width === '45%', 'الحجم الصغير مطبق على الصورة في الصفحة');
  await sleep(700); // حفظ تلقائي

  // حفظ وإعادة فتح: مسودة محفوظة تُفتح من جديد فتبقى الصورة ظاهرة
  const saved = JSON.parse(mem['hullat.drafts']);
  ok(saved[0].pages[0].text.includes('[[صورة:'), 'الحفظ بصيغة المسودة نفسها دون كسر');
  w = boot(mem); d = w.document;
  d.querySelector('[data-view="write"]').click();
  const card = d.querySelector('#draftsBox .result');
  ok(!!card, 'المسودة في القائمة بعد إعادة الفتح');
  card.click(); await sleep(30);
  const ed2 = d.getElementById('wrPage');
  const fig2 = ed2.querySelector('figure.wr-fig');
  ok(!!fig2 && !!fig2.querySelector('img'), 'بعد إعادة الفتح الصورة ما زالت ظاهرة في موضعها');
  ok(!ed2.textContent.includes('[[صورة:'), 'بعد إعادة الفتح لا كتابة غريبة');
  ok(fig2.querySelector('figcaption').textContent === 'رمال أدم' &&
     fig2.querySelector('img').style.width === '45%',
     'التعليق والحجم الصغير باقيان بعد إعادة الفتح');

  // نقر الصورة يظهر أزرار حذف/نقل
  fig2.querySelector('img').click(); await sleep(20);
  ok(!!d.querySelector('[data-del]') && !!d.querySelector('[data-up]') &&
     !!d.querySelector('[data-down]'), 'نقر الصورة أظهر أزرار الحذف والنقل');
  ok(fig2.classList.contains('selected'), 'الصورة المنقورة مميزة');

  // تنضيد وتصدير PDF فيهما الصورة
  const book = w.HullatWriter.draftToBook();
  ok(book.chapters[0].blocks.some(b => b.type === 'image'), 'الصورة في الكتاب المنضّد');
  d.getElementById('wrPdf').click(); await sleep(60);
  ok(mem.__printed.includes('<figure') && mem.__printed.includes('رمال أدم') &&
     mem.__printed.includes('width:45%'), 'الصورة بتعليقها وحجمها في HTML المصدَّر لـ PDF');

  // نقل الصورة لأسفل ينقلها فعليًا في الصفحة والحفظ
  d.querySelector('[data-down]').click(); await sleep(30);
  const moved = w.HullatWriter.pageText();
  ok(moved.indexOf('[[صورة:') > moved.indexOf('فقرة بعد'),
     'نقل الصورة لأسفل نقلها بعد الفقرة التالية');
  ok(!!ed2.querySelector('figure.wr-fig'), 'الصورة باقية ظاهرة بعد النقل');

  // حذف الصورة من أزرارها يزيلها من الصفحة والحفظ
  d.querySelector('[data-del]').click(); await sleep(30);
  ok(!ed2.querySelector('figure.wr-fig'), 'حذف الصورة أزالها من صفحة الكتابة');
  ok(!JSON.parse(mem['hullat.drafts'])[0].pages[0].text.includes('[[صورة:'),
     'حذف الصورة أزالها من المسودة المحفوظة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
