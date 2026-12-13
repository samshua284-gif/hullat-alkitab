/* اختبار 1.26: خيار «💾 حفظ الكتاب في الهاتف بصيغة PDF» في قائمة
   خيارات كل كتاب بمكتبتي — المستورد PDF تُحفظ نسخته الأصلية
   (saveImportedPdf بمعرّفه واسمه)، والمكتوب للكاتب والمنضّد
   والمدمج يُولَّد PDF من نسخته المنضّدة (saveHtmlPdf) كالتنضيد،
   أول مرة يختار مجلد الحفظ فيُحفظ في التطبيق، وكل كتاب بعده يُحفظ
   تلقائيًا في المجلد نفسه دون سؤال مع إعلان الحفظ، وإن تعذّر
   الوصول للمجلد المحفوظ ظهر اختيار المجلد من جديد. وحذف عبارة «وتُرسل بالواتساب» من
   نص أسفل المكتبة فينتهي عند «تُقرأ دون اتصال». */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const calls = [];
function boot(mem) {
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
    setImmersive: () => {}, ttsStop: () => {},
    saveImportedPdf: (id, title, cb) => {
      calls.push({ m: 'saveImportedPdf', id, title });
      setTimeout(() => w.HullatCallback(cb, true,
        'حُفظ الكتاب في مجلدك المختار: ' + title + '.pdf'), 5);
    },
    saveHtmlPdf: (html, title, cb) => {
      calls.push({ m: 'saveHtmlPdf', html, title });
      setTimeout(() => w.HullatCallback(cb, true,
        'حُفظ الكتاب في مجلدك المختار: ' + title + '.pdf'), 5);
    }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  const writerHtml = '<!DOCTYPE html><html><head><style></style></head>' +
    '<body><div class="cover"><h1>عروس الشرق الاوسط</h1></div>' +
    '<section class="writer-chapter"><p>الصلاة على خير الخلق</p></section>' +
    '</body></html>';
  mem['hullat.books'] = JSON.stringify([
    { id: 'u1', kind: 'pdf', title: 'الليل', author: 'كتاب مستورد', pages: 63 },
    { id: 'u2', title: 'نظام', author: 'من كتاب مصوّر',
      html: '<!DOCTYPE html><html><head><style></style></head><body><p>نص منضّد.</p></body></html>' },
    { id: 'u3', title: 'عروس الشرق الاوسط', author: 'للكاتب: هلال صالح',
      html: writerHtml }
  ]);
  const w = boot(mem), d = w.document;
  const card = txt => [...d.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes(txt));

  async function savePdf(txt) {
    const before = calls.length;
    card(txt).querySelector('.menubtn').click(); await sleep(20);
    const item = d.querySelector('#sheet .item[data-act="savepdf"]');
    ok(!!item && item.textContent.includes('حفظ الكتاب في الهاتف بصيغة PDF'),
       'خيار حفظ PDF في قائمة «' + txt + '»');
    item.click(); await sleep(40);
    ok(d.getElementById('toast').textContent.includes('حُفظ الكتاب في مجلدك المختار'),
       'إعلان نجاح الحفظ ومكانه لـ«' + txt + '»');
    return calls[before];
  }

  /* المستورد PDF: نسخته الأصلية ملفًا بمعرّفه واسمه في المكتبة */
  let c = await savePdf('الليل');
  ok(c && c.m === 'saveImportedPdf' && c.id === 'u1' && c.title === 'الليل',
     'المستورد: saveImportedPdf بمعرّفه واسمه');

  /* المنضّد: PDF من نسخته المنضّدة نفسها */
  c = await savePdf('نظام');
  ok(c && c.m === 'saveHtmlPdf' && c.title === 'نظام' &&
     c.html.includes('نص منضّد.'), 'المنضّد: saveHtmlPdf بنسخته واسمه');

  /* مكتوب الكاتب: ملاءمة صفحات 1.22 محقونة فلا صفحات فارغة */
  c = await savePdf('عروس الشرق الاوسط');
  ok(c && c.m === 'saveHtmlPdf' && c.title === 'عروس الشرق الاوسط' &&
     c.html.includes('printfit') && c.html.includes('الصلاة على خير الخلق'),
     'كتاب الكاتب: saveHtmlPdf بملاءمة الصفحات كالتنضيد');

  /* المدمج: من أصله في التطبيق */
  c = await savePdf('مقامات بديع الزمان الهمذاني');
  ok(c && c.m === 'saveHtmlPdf' && c.title === 'مقامات بديع الزمان الهمذاني' &&
     c.html.length > 10000, 'المدمج: saveHtmlPdf بنسخته الكاملة واسمه');

  /* حذف عبارة الواتساب من نص أسفل المكتبة */
  const note = [...d.querySelectorAll('#view-home .note')]
    .map(n => n.textContent).join(' ');
  ok(!note.includes('واتساب'), 'لا عبارة واتساب في أسفل المكتبة');
  ok(note.includes('كتب التراث بحلّة جميلة وخفيفة، تُقرأ دون اتصال.'),
     'النص ينتهي عند «تُقرأ دون اتصال»');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
