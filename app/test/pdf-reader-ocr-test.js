/* اختبار 1.4: قارئ PDF كامل الشاشة بخيارات القارئ، تحويل كامل بتقدم وإلغاء واستئناف، تنظيف هراء OCR */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  let sharedPdf = null, ocrCancelled = false, ocrDoneId = null, ocrState = { done: 21, pages: 248 };
  let ocrResponder = null;
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfBig', name: 'مقامات.pdf', pages: 248, size: 999 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ page, pages: 248, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfDelete: () => {},
    pdfOcrState: (id, cb) => setTimeout(() => w.HullatCallback(cb, true, JSON.stringify(ocrState)), 5),
    pdfOcrCancel: () => { ocrCancelled = true; },
    pdfOcrDone: id => { ocrDoneId = id; },
    sharePdf: (id, title, cb) => { sharedPdf = id; setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5); },
    pdfOcr: (id, cb) => { if (ocrResponder) ocrResponder(id, cb); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  const settings = () => JSON.parse(mem['hullat.settings'] || '{}');

  // كامل الشاشة في CSS
  ok(/#view-pdf\{position:fixed;inset:0/.test(css), 'قارئ PDF كامل الشاشة (fixed inset 0)');
  ok(/#pdfImg,#pdfImgNext\{position:absolute;top:0;left:0/.test(css) && !/#pdfImg[^{]*\{[^}]*object-fit:contain/.test(css),
     'الصفحة تملأ ارتفاع الشاشة بأبعاد محسوبة لا contain');
  ok(/#view-pdf\.immersive \.rbar/.test(css), 'النقر يخفي الشريط العلوي');

  // تنظيف هراء OCR من لقطة Hilal
  const garbage = 'هه 3335: مه اترتا خذدذدذد1د1د2_2021_ذ_1111111 1\n111111 أ م\n' +
    'المقامة ": المقامة الحرزية 56\nهه 31 مه يك و ووو و وو وو وو و و ا ووه\n' +
    'حدثنا عيسى بن هشام قال خرجت إلى بلخ في تجارة البز فوردتها';
  const cleaned = w.HullatApp.cleanOcrText(garbage);
  ok(!/3335|111111|2021/.test(cleaned), 'أسطر الأرقام المشوّهة حُذفت: ' + cleaned.replace(/\n/g, ' | '));
  ok(cleaned.includes('حدثنا عيسى بن هشام'), 'السطر العربي السليم بقي');
  ok(!cleaned.includes('ووو'), 'سطر الحروف المكررة حُذف');

  // استيراد وفتح قارئ PDF
  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');
  for (const id of ['pdfBack', 'pdfNight', 'pdfBW', 'pdfMark', 'pdfExport', 'pdfOcrBtn'])
    ok(!!d.getElementById(id), 'زر خيار في شريط PDF: ' + id);

  // ليلي وأبيض وأسود على صورة الصفحة
  d.getElementById('pdfNight').click();
  ok(d.getElementById('pdfImg').classList.contains('night'), 'ليلي يعكس ألوان الصفحة');
  ok(settings().readTheme === 'night' && settings().theme === 'desert', 'الليلي حُفظ لصفحة القراءة فقط');
  ok(d.getElementById('pdfNight').textContent.includes('نهاري'), 'الزر صار نهاري');
  d.getElementById('pdfBW').click();
  ok(d.getElementById('pdfImg').classList.contains('bw'), 'أبيض وأسود على الصفحة');
  ok(settings().colorMode === 'bw', 'الأبيض والأسود حُفظ');
  d.getElementById('pdfBW').click();
  d.getElementById('pdfNight').click();
  ok(!d.getElementById('pdfImg').classList.contains('night') &&
     !d.getElementById('pdfImg').classList.contains('bw'), 'الرجوع للأصلي النهاري');

  // علامة عند الصفحة والقفز إليها (التقليب بالتمرير يمينًا)
  const swipeR = () => {
    const st = d.getElementById('pdfStage');
    const a = new w.Event('touchstart'); a.touches = [{ clientX: 100, clientY: 300 }]; a.timeStamp = 1000;
    const b = new w.Event('touchend'); b.changedTouches = [{ clientX: 230, clientY: 300 }]; b.touches = []; b.timeStamp = 1150;
    st.dispatchEvent(a); st.dispatchEvent(b);
  };
  const swipeL = () => {
    const st = d.getElementById('pdfStage');
    const a = new w.Event('touchstart'); a.touches = [{ clientX: 230, clientY: 300 }]; a.timeStamp = 1000;
    const b = new w.Event('touchend'); b.changedTouches = [{ clientX: 100, clientY: 300 }]; b.touches = []; b.timeStamp = 1150;
    st.dispatchEvent(a); st.dispatchEvent(b);
  };
  swipeR(); await sleep(420);
  d.getElementById('pdfMark').click(); await sleep(20);
  d.querySelector('#sheet [data-act="add"]').click(); await sleep(20);
  const marks = JSON.parse(mem['hullat.bookmarks'] || '[]');
  ok(marks.length === 1 && marks[0].page === 1, 'علامة حُفظت عند الصفحة الثانية');
  swipeL(); await sleep(420);
  d.getElementById('pdfMark').click(); await sleep(20);
  d.querySelector('#sheet [data-mark="0"]').click(); await sleep(30);
  ok(d.getElementById('pdfBadge').textContent.includes('٢'), 'القفز للعلامة يعيد للصفحة الثانية');

  // تصدير/مشاركة ملف PDF
  d.getElementById('pdfExport').click(); await sleep(30);
  ok(sharedPdf === 'pdfBig', 'تصدير يشارك ملف PDF نفسه');

  // نقرة تخفي الأشرطة وثانية تعيدها
  const stage = d.getElementById('pdfStage');
  const tap = () => {
    const t = { clientX: 100, clientY: 200 };
    const s = new w.Event('touchstart'); s.touches = [t]; s.timeStamp = 1000;
    const e = new w.Event('touchend'); e.changedTouches = [t]; e.touches = []; e.timeStamp = 1100;
    stage.dispatchEvent(s); stage.dispatchEvent(e);
  };
  tap(); await sleep(500); /* مهلة تمييز النقرة المزدوجة في 1.9 */
  ok(d.getElementById('view-pdf').classList.contains('immersive'), 'نقرة أخفت الأشرطة');
  tap(); await sleep(500);
  ok(!d.getElementById('view-pdf').classList.contains('immersive'), 'نقرة ثانية أعادتها');

  // تحويل: تنبيه واستئناف من 21/248 ثم تقدم وإلغاء
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  ok(d.getElementById('sheet').textContent.includes('٢٤٨'), 'شاشة التحويل تذكر صفحات الكتاب كاملة');
  ok(d.getElementById('sheet').textContent.includes('يُستأنف'), 'الاستئناف من المقروء سلفًا معلن');
  ok(d.getElementById('sheet').textContent.includes('أخطاؤها كثيرة'), 'تنبيه جودة OCR الصادق ظاهر');
  ocrResponder = (id, cb) => {
    w.HullatOcrProgress(JSON.stringify({ id, done: 100, pages: 248 }));
    setTimeout(() => w.HullatCallback(cb, false,
      'أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف'), 30);
  };
  d.getElementById('ocrStart').click(); await sleep(20);
  ok(d.getElementById('ocrProgLabel').textContent.includes('١٠٠'), 'تقدم حقيقي: ' +
     d.getElementById('ocrProgLabel').textContent);
  ok(d.getElementById('ocrProgBar').style.width === '40%', 'شريط التقدم 40%');
  d.getElementById('ocrCancel').click();
  ok(ocrCancelled, 'زر الإلغاء نادى الجسر');
  await sleep(60);
  ok(!d.getElementById('sheet').classList.contains('on'), 'أُغلقت شاشة التقدم بعد الإلغاء');

  // تحويل مكتمل: نص منظّف يصير كتابًا ويُحذف المؤقت
  ocrState = { done: 248, pages: 248 };
  ocrResponder = (id, cb) => setTimeout(() => w.HullatCallback(cb, true,
    'هه 3335: هراء أرقام 111111\n## المقامة البلخية\nحدثنا عيسى بن هشام قال نهضت بي إلى بلخ تجارة البز'), 5);
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click(); await sleep(60);
  const books = JSON.parse(mem['hullat.books'] || '[]');
  ok(books.length === 2 && books[0].html.includes('المقامة البلخية'), 'التحويل الكامل صار كتابًا منضّدًا');
  ok(!books[0].html.includes('3335'), 'هراء الأرقام لم يدخل الكتاب المنضّد');
  ok(ocrDoneId === 'pdfBig', 'نصوص الصفحات المؤقتة حُذفت بعد إضافة الكتاب');
  /* 1.61: نهاية التحويل مكتبتي والكتاب فيها، لا فتحه مصفّحًا دفعة واحدة */
  ok(d.getElementById('view-home').classList.contains('on') &&
     !d.getElementById('view-reader').classList.contains('on'),
     'انتهى التحويل في مكتبتي والكتاب فيها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
