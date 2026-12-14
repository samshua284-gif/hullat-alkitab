/* اختبار 1.65 بطلب Hilal: أثناء تحويل الكتاب منضّدًا زر «إخفاء»
   يخفي ورقة التحويل ويتركه يعمل في الخلفية أثناء استعماله
   التطبيق، وشريط ظاهر فيه التقدم و«إلغاء التحويل»، وعند الاكتمال
   يُضاف الكتاب المنضّد تلقائيًا إلى مكتبتي مع إشعار واضح، وإن
   أُغلق التطبيق استُؤنف التحويل عند فتحه من المحفوظ. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeApp(mem, blobs, hooks) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    storeRemove: k => { delete mem[k]; },
    blobPut: (n, v) => { blobs[n] = v; return true; },
    blobGet: n => blobs[n] || null,
    blobDelete: n => { delete blobs[n]; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'reskha', name: 'reskha.pdf', pages: 63, size: 999 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 63, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {},
    pdfOcrState: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ done: 0, pages: 63 })), 5),
    pdfOcrCancel: () => { hooks.cancelled = true; },
    pdfOcrDone: id => { hooks.doneId = id; },
    pdfOcr: (id, cb) => { hooks.ocrCb = cb; hooks.ocrId = id; }
  };
  for (const f of ['js/dict.js', 'js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
const payload = JSON.stringify({
  text: Array.from({ length: 63 }, (_, i) =>
    '## فصل ' + (i + 1) + '\n\nقال حدثنا عيسى بن هشام خرجت إلى بلخ تجارة واسعة في السوق الكبير والناس حولي كثير').join('\n\n'),
  low: []
});

(async () => {
  const mem = {}, blobs = {}, hooks = {};
  const w = makeApp(mem, blobs, hooks);
  const d = w.document;
  const books = () => JSON.parse(mem['hullat.books'] || '[]')
    .filter(b => b.author === 'من كتاب مصوّر');
  const bar = () => d.getElementById('ocrBgBar');

  d.getElementById('importBookBtn').click(); await sleep(60);
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(20);
  ok(!!d.getElementById('ocrHide') &&
     d.getElementById('ocrHide').textContent === 'إخفاء',
     'زر «إخفاء» في ورقة التحويل');
  ok(JSON.parse(mem['hullat.ocrPending'] || 'null') &&
     JSON.parse(mem['hullat.ocrPending']).id === 'reskha',
     'طلب التحويل محفوظ للاستئناف إن أُغلق التطبيق');
  w.HullatOcrProgress(JSON.stringify({ id: 'reskha', done: 44, pages: 63 }));

  /* إخفاء: الورقة تختفي والتحويل يعمل والتطبيق قابل للاستعمال */
  d.getElementById('ocrHide').click(); await sleep(20);
  ok(!d.getElementById('sheet').classList.contains('on'),
     '«إخفاء» أخفى ورقة التحويل');
  ok(bar().style.display === 'flex' &&
     d.getElementById('ocrBgLabel').textContent.includes('في الخلفية') &&
     d.getElementById('ocrBgLabel').textContent.includes('٤٤'),
     'شريط الخلفية ظاهر بتقدمه: ' + d.getElementById('ocrBgLabel').textContent);
  ok(d.getElementById('ocrBgCancel').textContent === 'إلغاء التحويل',
     'زر إلغاء باقٍ في مكان ظاهر');
  d.querySelector('#mainNav button[data-view="settings"]').click();
  await sleep(20);
  ok(d.getElementById('view-settings').classList.contains('on') &&
     bar().style.display === 'flex',
     'يستعمل التطبيق (الإعدادات) والتحويل في الخلفية');
  w.HullatOcrProgress(JSON.stringify({ id: 'reskha', done: 63, pages: 63 }));
  ok(d.getElementById('ocrBgLabel').textContent.includes('جارٍ التنضيد'),
     'تقدم التنضيد يصل شريط الخلفية');

  /* إظهار ثم إخفاء من جديد */
  d.getElementById('ocrBgShow').click(); await sleep(20);
  ok(d.getElementById('sheet').classList.contains('on') &&
     d.getElementById('ocrProgLabel').textContent.includes('جارٍ التنضيد'),
     '«إظهار» أعاد ورقة التحويل بتقدمها');
  d.getElementById('ocrHide').click(); await sleep(20);
  ok(bar().style.display === 'flex', 'إخفاء ثانٍ أعاد شريط الخلفية');

  /* الاكتمال في الخلفية: إضافة تلقائية + إشعار واضح، بلا سحبه */
  w.HullatCallback(hooks.ocrCb, true, payload);
  for (let i = 0; i < 100 && books().length === 0; i++) await sleep(50);
  await sleep(80);
  ok(books().length === 1, 'الكتاب المنضّد أُضيف تلقائيًا إلى مكتبتي');
  ok(hooks.doneId === 'reskha', 'المؤقت حُذف بعد الاكتمال');
  ok(JSON.parse(mem['hullat.ocrPending'] || 'null') === null,
     'طلب التحويل المحفوظ مُسح بعد الاكتمال');
  ok(bar().style.display === 'flex' &&
     d.getElementById('ocrBgLabel').textContent.includes('أُضيف') &&
     d.getElementById('ocrBgLabel').textContent.includes('مكتبتي'),
     'إشعار واضح باقٍ بالإَضافة: ' + d.getElementById('ocrBgLabel').textContent);
  ok(d.getElementById('view-settings').classList.contains('on'),
     'لم يُسحب من ما كان يفعله عند الاكتمال');
  d.getElementById('ocrBgShow').click(); await sleep(30);
  ok(d.getElementById('view-home').classList.contains('on') &&
     d.getElementById('libGrid').textContent.includes('reskha'),
     'زر «مكتبتي» في الإشعار يفتحها والكتاب فيها');

  /* إلغاء من شريط الخلفية */
  d.querySelectorAll('#libGrid .book').forEach(el => {
    if (el.textContent.includes('كتاب مستورد')) el.click();
  });
  await sleep(60);
  if (!d.getElementById('view-pdf').classList.contains('on')) {
    /* فتح المستورد من بطاقة أكمل قراءتك إن لزم */
    const cont = d.getElementById('continueBtn');
    if (cont) cont.click();
    await sleep(60);
  }
  ok(d.getElementById('view-pdf').classList.contains('on'),
     'أعيد فتح الكتاب المستورد لإلغاء الخلفية');
  hooks.cancelled = false; hooks.ocrCb = null;
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(20);
  d.getElementById('ocrHide').click(); await sleep(20);
  d.getElementById('ocrBgCancel').click(); await sleep(20);
  ok(hooks.cancelled === true, 'إلغاء الخلفية وصل محرك القراءة');
  w.HullatCallback(hooks.ocrCb, true, payload);
  await sleep(300);
  ok(books().length === 1, 'إلغاء الخلفية لم يُضف كتابًا ثانيًا');
  ok(bar().style.display === 'none', 'شريط الخلفية اختفى بعد الإلغاء');
  ok(JSON.parse(mem['hullat.ocrPending'] || 'null') === null,
     'طلب التحويل مُسح بعد الإلغاء فلا استئناف له');

  /* إغلاق التطبيق أثناء التحويل: فتح جديد يستأنف في الخلفية */
  const mem2 = {
    'hullat.books': JSON.stringify([{ id: '3840', kind: 'pdf',
      title: '3840', author: 'كتاب مستورد', pages: 216 }]),
    'hullat.ocrPending': JSON.stringify({ id: '3840', title: '3840', pages: 216 })
  };
  const blobs2 = {}, hooks2 = {};
  const w2 = makeApp(mem2, blobs2, hooks2);
  const d2 = w2.document;
  await sleep(1000);
  ok(hooks2.ocrId === '3840', 'عند فتح التطبيق استُؤنف التحويل وحده');
  ok(d2.getElementById('ocrBgBar').style.display === 'flex' &&
     d2.getElementById('ocrBgLabel').textContent.includes('في الخلفية'),
     'الاستئناف في الخلفية بشريط ظاهر وإلغاء');
  w2.HullatCallback(hooks2.ocrCb, true, payload);
  const books2 = () => JSON.parse(mem2['hullat.books'] || '[]')
    .filter(b => b.author === 'من كتاب مصوّر');
  for (let i = 0; i < 100 && books2().length === 0; i++) await sleep(50);
  await sleep(80);
  ok(books2().length === 1 &&
     d2.getElementById('ocrBgLabel').textContent.includes('أُضيف'),
     'المستأنف اكتمل وأُضيف لمكتبتي بإشعار');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
