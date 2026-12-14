/* اختبار 1.14: استقلال صفحات «اكتب كتابك» — إضافة صفحة ثانية
   لا تنسخ الأولى فيها، وكل صفحة بمحتواها في التنقل والتعديل
   والحفظ وإعادة الفتح والتنضيد */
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
const savedPages = mem => JSON.parse(mem['hullat.drafts'])[0].pages;

(async () => {
  const mem = {};
  let w = boot(mem), d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  tap(w, d.getElementById('wrNew'));
  d.getElementById('wrTitle').value = 'كتاب الصفحتين';
  const ed = d.getElementById('wrPage');
  d.getElementById('wrPageTitle').value = 'الأولى';
  ed.innerHTML = 'نص الصفحة الأولى وحده.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));

  // صورة في الصفحة الأولى
  const r = d.createRange();
  r.setStart(ed.firstChild, ed.firstChild.length); r.collapse(true);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  d.dispatchEvent(new w.Event('selectionchange'));
  tap(w, d.getElementById('wrAddImage'));
  await sleep(60);
  ok(!!ed.querySelector('figure.wr-fig img'), 'الصورة في الصفحة الأولى');

  // إضافة صفحة ثانية: فارغة مستقلة لا نسخة من الأولى
  tap(w, d.getElementById('wrAddPage'));
  ok(d.getElementById('wrCounter').textContent.includes('٢ من ٢'), 'العدّاد: الصفحة ٢ من ٢');
  ok(!ed.textContent.includes('نص الصفحة الأولى'), 'الصفحة الثانية لا تحمل نص الأولى');
  ok(!ed.querySelector('figure.wr-fig'), 'الصفحة الثانية لا تحمل صورة الأولى');
  ok(d.getElementById('wrPageTitle').value === '', 'عنوان الصفحة الثانية فارغ لا عنوان الأولى');
  let pages = savedPages(mem);
  ok(pages.length === 2 && pages[0].text.includes('نص الصفحة الأولى') &&
     pages[0].text.includes('[[صورة:') && pages[1].text === '',
     'المحفوظ: الأولى بنصها وصورتها والثانية فارغة');

  // كتابة مختلفة في الثانية وتنقل بينهما
  d.getElementById('wrPageTitle').value = 'الثانية';
  ed.innerHTML = 'نص الصفحة الثانية المختلف تمامًا.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  tap(w, d.getElementById('wrPrev'));
  ok(ed.textContent.includes('نص الصفحة الأولى') && !!ed.querySelector('figure.wr-fig') &&
     !ed.textContent.includes('الثانية المختلف'), 'السابق يعرض الأولى بنصها وصورتها فقط');
  ok(d.getElementById('wrPageTitle').value === 'الأولى', 'عنوان الأولى باقٍ لها');
  tap(w, d.getElementById('wrNext'));
  ok(ed.textContent.includes('الثانية المختلف') && !ed.querySelector('figure.wr-fig') &&
     !ed.textContent.includes('نص الصفحة الأولى'), 'التالي يعرض الثانية وحدها');
  ok(d.getElementById('wrPageTitle').value === 'الثانية', 'عنوان الثانية باقٍ لها');

  // تعديل الأولى لا يمس الثانية
  tap(w, d.getElementById('wrPrev'));
  ed.innerHTML = ed.innerHTML.replace('وحده', 'بعد التعديل');
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700); // حفظ تلقائي
  pages = savedPages(mem);
  ok(pages[0].text.includes('بعد التعديل') && pages[1].text.includes('الثانية المختلف') &&
     !pages[1].text.includes('بعد التعديل'), 'تعديل الأولى محفوظ فيها ولم ينعكس على الثانية');

  // حفظ وإعادة فتح: كل صفحة بمحتواها
  w = boot(mem); d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  tap(w, d.querySelector('#draftsBox .result')); await sleep(30);
  const ed2 = d.getElementById('wrPage');
  ok(ed2.textContent.includes('بعد التعديل') && !!ed2.querySelector('figure.wr-fig img'),
     'بعد إعادة الفتح: الأولى المعدّلة بصورتها');
  tap(w, d.getElementById('wrNext'));
  ok(ed2.textContent.includes('الثانية المختلف') && !ed2.querySelector('figure.wr-fig'),
     'بعد إعادة الفتح: الثانية مستقلة بلا صورة الأولى');

  // تنضيد: فصلان مستقلان
  tap(w, d.getElementById('wrPdf'));
  await sleep(60);
  ok(mem.__printed && mem.__printed.includes('بعد التعديل') &&
     mem.__printed.includes('الثانية المختلف') && mem.__printed.includes('data:image/png'),
     'التنضيد/PDF فيه الصفحتان بمحتواهما المستقل والصورة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
