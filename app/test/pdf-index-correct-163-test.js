/* اختبار 1.63: طلب Hilal — فهرس وتصحيح للكتب المستوردة من
   الهاتف. ملاحظته: بعضها صور صفحات، فالفهرس والتصحيح بقراءة
   الصور OCR كما في النسخ والتحويل. الفهرس: عناوين فصول من فهرس
   الملف أو قراءة الصور أو تصحيحاته، وإلا فهرس صفحات يقفز لأي
   صفحة. التصحيح: نص الصفحة قابلًا للتحرير، وحفظه يجعل النسخ
   ينسخ النص النظيف المصحح لا قراءة الآلة، ويبقى محفوظًا
   ويُستخدم في التحويل منضّدًا، وحذفه يعيد قراءة الآلة. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
const JAVA = process.env.HOME + '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MACHINE = 'باب التوبة\nقال صاحبنا كلامًا مشوهًا\nمن قراءة الصورة وفيه أخطاء\n\nفقرة ثانية كما هي في الصورة\nوفيها أخطاء لغويه كثيرة';
const CLEAN = 'باب التوبة\nقال صاحبنا كلامًا نظيفًا\nصحّحه بنفسه كما هو في الصفحة\n\nفقرة ثانية كما هي في الصورة\nوفيها سلامة لغوية تامة';

function boot(outlineEntries) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {}, blobs = {}, calls = { copied: null, pageTextReads: 0 };
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    storeRemove: k => { delete mem[k]; },
    blobPut: (n, v) => { blobs[n] = v; return true; },
    blobGet: n => blobs[n] || null,
    blobDelete: n => { delete blobs[n]; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    pickBookFile: cb => setTimeout(() => w.HullatCallback(cb, true,
      JSON.stringify({ kind: 'pdf', id: 'pdfT', name: 'reskha.pdf', pages: 63, size: 1 })), 5),
    pdfPage: (id, page, width, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { page, pages: 63, w: 913, h: 1459, img: 'data:image/jpeg;base64,AAAA' })), 5),
    pdfPageText: (id, page, cb) => { calls.pageTextReads++; setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ text: MACHINE, low: [] })), 5); },
    pdfOutline: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify(
        { entries: outlineEntries, readPages: 3 })), 5),
    copyText: (text, cb) => { calls.copied = text;
      setTimeout(() => w.HullatCallback(cb, true, 'نُسخ'), 5); },
    pdfDelete: () => {}, pdfOcrDone: () => {}, pdfOcrCancel: () => {},
    pdfOcrState: (id, cb) => setTimeout(() =>
      w.HullatCallback(cb, true, JSON.stringify({ done: 0, pages: 63 })), 5),
    sharePdf: (id, t, cb) => setTimeout(() => w.HullatCallback(cb, true, 'ok'), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return { w, blobs, calls };
}

async function openImported(w) {
  const doc = w.document;
  [...doc.querySelectorAll('button')].find(b => /استيراد كتاب/.test(b.textContent)).click();
  await sleep(40);
  [...doc.querySelectorAll('.book')].find(b => /reskha/.test(b.textContent)).click();
  await sleep(40);
  return doc;
}

(async () => {
  const java = fs.readFileSync(JAVA, 'utf8');
  ok(/pdfOutlineJson/.test(java) && /pdfInternalOutline/.test(java),
     'جافا: فهرس من فهرس الملف الداخلي أو قراءة صور الصفحات');
  ok(/corr\.containsKey\(i\)/.test(java) && /pageTexts\.add\(corr\.get\(i\)\)/.test(java),
     'جافا: الصفحة المصحّحة تدخل التحويل بنص Hilal وتُتخطى قراءة صورتها');
  ok(/pdfcorr-/.test(java), 'جافا تقرأ ملف تصحيحات الصفحات نفسه الذي تحفظه الواجهة');

  /* كتاب مستورد ٦٣ صفحة بعناوين فصول مقروءة */
  const { w, blobs, calls } = boot([
    { title: 'باب التوبة', page: 4, src: 'قراءة الصور' },
    { title: 'فصل في محاسبة النفس', page: 30, src: 'فهرس الملف' }]);
  const doc = await openImported(w);
  ok(!!doc.querySelector('#pdfToc'), 'زر «الفهرس» في شريط قارئ الكتاب المستورد');
  ok(!!doc.querySelector('#pdfEditBtn'), 'زر «تصحيح» في شريط قارئ الكتاب المستورد');

  doc.querySelector('#pdfToc').click(); await sleep(40);
  const sheetText = doc.querySelector('#sheet').textContent;
  ok(/صور صفحات بلا نص/.test(sheetText) && /قُرئ من صورها/.test(sheetText),
     'الفهرس يصرّح: الكتاب المصوّر عناوينه من قراءة صوره');
  ok(/باب التوبة/.test(sheetText) && /فصل في محاسبة النفس/.test(sheetText),
     'عناوين الفصول ظاهرة في الفهرس');
  ok(doc.querySelectorAll('#pdfPageGrid button').length === 63,
     'فهرس الصفحات فيه الصفحات الـ٦٣ كلها');
  [...doc.querySelectorAll('[data-jump]')]
    .find(e => /محاسبة النفس/.test(e.textContent)).click();
  await sleep(40);
  ok(w.HullatApp.getPdfCur().page === 30, 'القفز من عنوان الفصل لصفحته (٣١)');

  doc.querySelector('#pdfToc').click(); await sleep(40);
  doc.querySelector('#pdfGotoPage').value = '63';
  doc.querySelector('#pdfGotoBtn').click(); await sleep(40);
  ok(w.HullatApp.getPdfCur().page === 62, 'القفز برقم الصفحة لآخر صفحة');
  doc.querySelector('#pdfToc').click(); await sleep(40);
  doc.querySelector('#pdfPageGrid button[data-page="4"]').click();
  await sleep(40);
  ok(w.HullatApp.getPdfCur().page === 4, 'القفز من شبكة الصفحات لصفحة ٥');

  /* تصحيح صفحة ٥: قراءة آلة مشوّهة ثم نص نظيف محفوظ */
  doc.querySelector('#pdfEditBtn').click(); await sleep(40);
  let ta = doc.querySelector('#copyPageText');
  ok(!!ta && !ta.readOnly, 'نص الصفحة قابل للتحرير في التصحيح');
  ok(ta.value === MACHINE,
     'التصحيح يعرض نص الصفحة كاملًا بترتيبه وفقراته كما في الصورة، بلا وصل أسطر');
  ta.value = CLEAN;
  doc.querySelector('#pdfSaveCorr').click(); await sleep(40);
  ok(w.HullatApp.getPdfCorrection('pdfT', 4) === CLEAN,
     'التصحيح محفوظ للصفحة');
  ok(JSON.parse(blobs['pdfcorr-pdfT'] || '{}')['4'] === CLEAN,
     'التصحيح في ملفه المستقل فيبقى بعد إغلاق التطبيق');
  ta = doc.querySelector('#copyPageText');
  ok(ta.value === CLEAN && /نصك المصحّح/.test(doc.querySelector('#sheet').textContent),
     'بعد الحفظ يعرض نصك المصحّح ويعلنه');
  const readsBefore = calls.pageTextReads;
  doc.querySelector('#copyPageAll').click(); await sleep(40);
  ok(calls.copied === CLEAN && calls.copied.includes('\n\nفقرة ثانية'),
     '«نسخ النص» بعد التصحيح ينسخ نص الصفحة الأصلي المصحّح كاملًا بفقراته، لا قراءة الآلة');
  ok(calls.pageTextReads === readsBefore,
     'النسخ من التصحيح لا يعيد قراءة صورة الصفحة');

  /* الفهرس يضم عنوان الصفحة المصحّحة ويميزها */
  doc.querySelector('#scrim').click(); await sleep(10);
  doc.querySelector('#pdfToc').click(); await sleep(40);
  ok(/باب التوبة/.test(doc.querySelector('#sheet').textContent) &&
     !!doc.querySelector('#pdfPageGrid button.fixed'),
     'الفهرس يميز الصفحة المصحّحة بإطار متقطع');
  doc.querySelector('#scrim').click(); await sleep(10);

  /* حذف التصحيح يعيد قراءة الآلة */
  doc.querySelector('#pdfCopyBtn').click(); await sleep(40);
  ok(doc.querySelector('#copyPageText').value === CLEAN,
     'فتح النسخ من جديد يعرض التصحيح المحفوظ');
  doc.querySelector('#pdfDelCorr').click(); await sleep(40);
  ok(!w.HullatApp.getPdfCorrection('pdfT', 4) &&
     /مشوهًا/.test(doc.querySelector('#copyPageText').value),
     'حذف التصحيح أعاد قراءة الآلة من الصورة');
  ok(!blobs['pdfcorr-pdfT'], 'ملف التصحيحات حُذف بعد آخر تصحيح');

  /* بلا عناوين فصول: فهرس صفحات وحده بتصريح صادق */
  const b2 = boot([]);
  const doc2 = await openImported(b2.w);
  doc2.querySelector('#pdfToc').click(); await sleep(40);
  ok(/لا عناوين فصول مقروءة بعد/.test(doc2.querySelector('#sheet').textContent) &&
     doc2.querySelectorAll('#pdfPageGrid button').length === 63,
     'بلا عناوين: تصريح صادق وفهرس صفحات كامل للقفز');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
