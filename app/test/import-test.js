/* اختبار استيراد الكتب من الهاتف في jsdom: زر المكتبة، PDF/نصي/HTML، قارئ PDF، حذف بتأكيد */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  let nextImport = null, deletedPdf = null, ocrId = null;
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true, JSON.stringify(nextImport)), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 3, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: id => { deletedPdf = id; },
    pdfOcrState: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ done: 0, pages: 3 })), 5),
    pdfOcrDone: () => {},
    sharePdf: (id, title, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5),
    pdfOcr: (id, cb) => { ocrId = id; setTimeout(() =>
      w.HullatCallback(cb, true, '## باب الأول\nنص مقروء من الصفحات المصوّرة يصلح للتنضيد والقراءة.'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  const books = () => JSON.parse(mem['hullat.books'] || '[]');

  ok(!!d.getElementById('importBookBtn'), 'زر «استيراد كتاب» ظاهر في شاشة المكتبة');
  ok(w.HullatApp.classifyImport('كتاب.pdf', '') === 'pdf', 'تصنيف PDF بالامتداد');
  ok(w.HullatApp.classifyImport('x.bin', 'application/pdf') === 'pdf', 'تصنيف PDF بالنوع');
  ok(w.HullatApp.classifyImport('x.html', '') === 'html', 'تصنيف HTML');
  ok(w.HullatApp.classifyImport('x.txt', 'text/plain') === 'text', 'تصنيف نصي');

  // استيراد PDF
  nextImport = { kind: 'pdf', id: 'pdfTest1', name: 'كتابي_المصوّر.pdf', pages: 3, size: 12345 };
  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(books().length === 1 && books()[0].kind === 'pdf' && books()[0].pages === 3, 'PDF أُضيف للمكتبة ببياناته');
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح بعد الاستيراد');
  ok(d.getElementById('pdfBadge').textContent.includes('١') &&
     d.getElementById('pdfBadge').textContent.includes('٣'), 'عدّاد الصفحات: ' + d.getElementById('pdfBadge').textContent);
  ok(d.getElementById('pdfImg').src.startsWith('data:image/jpeg'), 'صورة الصفحة معروضة');

  // تنقل بالتمرير وحفظ موضع
  const swipePdf = dx => {
    const st = d.getElementById('pdfStage');
    const a = new w.Event('touchstart'); a.touches = [{ clientX: 200, clientY: 300 }]; a.timeStamp = 1000;
    const b = new w.Event('touchend'); b.changedTouches = [{ clientX: 200 + dx, clientY: 300 }]; b.touches = []; b.timeStamp = 1150;
    st.dispatchEvent(a); st.dispatchEvent(b);
  };
  swipePdf(130);
  await sleep(420);
  ok(d.getElementById('pdfBadge').textContent.includes('٢'), 'تمرير يمينًا ينقل للصفحة الثانية');
  let prog = JSON.parse(mem['hullat.progress']);
  ok(prog['pdfTest1'] && prog['pdfTest1'].page === 1, 'موضع الصفحة حُفظ');
  swipePdf(-130);
  await sleep(420);
  ok(d.getElementById('pdfBadge').textContent.includes('١'), 'تمرير يسارًا يرجع للأولى');
  swipePdf(130); await sleep(420);
  d.getElementById('pdfBack').click();
  ok(d.getElementById('view-home').classList.contains('on'), 'رجوع للمكتبة');
  ok(d.querySelectorAll('#libGrid .book').length === 3, 'المكتبة تعرض المستورد مع المضمّنين');
  ok(d.querySelector('#libGrid .cpdf') !== null, 'غلاف PDF مميز في المكتبة');

  // إعادة الفتح تستأنف من الصفحة المحفوظة
  let pdfCard0 = null;
  d.querySelectorAll('#libGrid .book').forEach(c => { if (c.querySelector('.cpdf')) pdfCard0 = c; });
  pdfCard0.click();
  await sleep(40);
  ok(d.getElementById('pdfBadge').textContent.includes('٢'), 'الاستئناف من الصفحة المحفوظة');

  // تحويل OCR إلى كتاب منضّد
  d.getElementById('pdfOcrBtn').click();
  await sleep(40);
  ok(!!d.getElementById('ocrStart'), 'شاشة تنبيه التحويل ظهرت قبل البدء');
  d.getElementById('ocrStart').click();
  await sleep(60);
  ok(ocrId === 'pdfTest1', 'زر التحويل نادى OCR على ملف الكتاب');
  ok(books().length === 2 && books()[0].html && books()[0].html.includes('باب الأول'),
     'ناتج OCR صار كتابًا منضّدًا في المكتبة');
  /* 1.61: نهاية التحويل مكتبتي والكتاب فيها، لا فتحه مصفّحًا دفعة واحدة */
  ok(d.getElementById('view-home').classList.contains('on') &&
     !d.getElementById('view-reader').classList.contains('on'),
     'انتهى التحويل في مكتبتي والكتاب فيها');
  w.HullatBack();

  // استيراد نصي يُنضَّد
  nextImport = { kind: 'text', name: 'رسالة_في_الأدب.txt',
    text: '## الفصل الأول\nهذا نص مستورد من الهاتف يُنضَّد ويُقرأ.\n\n## الفصل الثاني\nوهذا فصل آخر.' };
  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(books().length === 3 && books()[0].title === 'رسالة في الأدب', 'النصي أُضيف بعنوان من اسم الملف');
  ok(d.querySelectorAll('#bookBody h2[id]').length >= 2, 'النصي منضّد بفصوله في القارئ');
  w.HullatBack();

  // استيراد HTML منضّد سلفًا يبقى كما هو وبلا سكربتات
  nextImport = { kind: 'html', name: 'book.html',
    text: '<!DOCTYPE html><html lang="ar" dir="rtl"><head><title>كتاب HTML</title><style>p{color:red}</style>' +
          '<script>alert(1)</' + 'script></head><body><h2 id="c1">باب</h2><p>متن الكتاب.</p></body></html>' };
  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(books().length === 4 && books()[0].title === 'كتاب HTML', 'HTML أُضيف بعنوانه');
  ok(!books()[0].html.includes('<script'), 'سكربتات HTML المستورد نُزعت');
  w.HullatBack();

  // حذف بتأكيد من زر الخيارات على البطاقة
  const menuBtns = d.querySelectorAll('#libGrid .menubtn');
  ok(menuBtns.length === 6, 'زر خيارات ⋮ ظاهر على كل كتاب (المضمّنين والمستوردة)');
  // بطاقة PDF هي الأخيرة بين المستوردة (ترتيب الإضافة الأحدث أولًا)
  let pdfCard = null;
  d.querySelectorAll('#libGrid .book').forEach(c => { if (c.querySelector('.cpdf')) pdfCard = c; });
  pdfCard.querySelector('.menubtn').click();
  await sleep(20);
  const delItem = [...d.querySelectorAll('#sheet .item')].find(i => i.textContent.includes('حذف'));
  ok(!!delItem, 'خيار الحذف في قائمة الكتاب');
  delItem.click();
  await sleep(20);
  ok(!!d.getElementById('delYes'), 'تأكيد الحذف ظهر قبل التنفيذ');
  ok(books().length === 4, 'لم يُحذف شيء قبل التأكيد');
  d.getElementById('delNo').click();
  ok(books().length === 4, 'إلغاء الحذف أبقى الكتاب');
  pdfCard.querySelector('.menubtn').click();
  await sleep(20);
  [...d.querySelectorAll('#sheet .item')].find(i => i.textContent.includes('حذف')).click();
  await sleep(20);
  d.getElementById('delYes').click();
  await sleep(20);
  ok(books().length === 3 && !books().some(b => b.kind === 'pdf'), 'الحذف المؤكد أزال PDF من المكتبة');
  ok(deletedPdf === 'pdfTest1', 'ملف PDF حُذف من تخزين التطبيق');
  prog = JSON.parse(mem['hullat.progress']);
  ok(!prog['pdfTest1'], 'موضع قراءة المحذوف نُظّف');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
