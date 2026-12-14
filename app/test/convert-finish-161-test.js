/* اختبار 1.61: بعد اكتمال التنضيد في تحويل الكتاب منضّدًا
   («رُوجعت ٩٧٣ من ٩٧٣ كلمة مشكوك فيها» في لقطة Hilal) تجمّد
   الهاتف ومات إلغاء التحويل واستحال الرجوع لمكتبتي. السبب: ما
   بعد المراجعة كان كتلة متزامنة واحدة (تجميع النص المصحّح
   وتنظيفه وتحليله فصولًا وتجميع HTML وحفظ ملفه وفهرسه وفتح
   الكتاب مصفّحًا). الآن كل خطوة نبضات متنازلة بورقة حيّة،
   والإلغاء يعمل حتى لحظة الإضافة، والنهاية مكتبتي والكتاب فيها. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  /* المحرك: التحليل والتجميع المقسّمان يطابقان المتزامنين حرفيًا */
  const E = require('../assets/www/js/engine.js');
  const txt = Array.from({ length: 2000 }, (_, i) =>
    i % 100 === 0 ? '## فصل ' + (i / 100)
      : 'قال حدثنا عيسى بن هشام خرجت إلى بلخ تجارة واسعة في السوق الكبير').join('\n\n');
  const syncBook = E.parseText(txt, { title: 'ت', author: 'أ' });
  const asyncBook = await new Promise(res =>
    E.parseTextAsync(txt, { title: 'ت', author: 'أ' }, null, null, res));
  ok(JSON.stringify(asyncBook) === JSON.stringify(syncBook),
     'التحليل المقسّم يطابق المتزامن');
  const syncHtml = E.renderBookHTML(syncBook);
  const asyncHtml = await new Promise(res =>
    E.renderBookHTMLAsync(syncBook, 'desert', null, null, res));
  ok(asyncHtml === syncHtml, 'تجميع HTML المقسّم يطابق المتزامن');
  const cancelledParse = await new Promise(res =>
    E.parseTextAsync(txt, {}, () => true, null, res));
  ok(cancelledParse === null, 'إلغاء التحليل المقسّم يوقفه');

  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {}, blobs = {};
  let ocrDoneId = null, ocrResponder = null;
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
      w.HullatCallback(cb, true, JSON.stringify({ done: 63, pages: 63 })), 5),
    pdfOcrCancel: () => {},
    pdfOcrDone: id => { ocrDoneId = id; },
    pdfOcr: (id, cb) => { if (ocrResponder) ocrResponder(id, cb); }
  };
  for (const f of ['js/dict.js', 'js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  const books = () => JSON.parse(mem['hullat.books'] || '[]')
    .filter(b => b.author === 'من كتاب مصوّر');

  /* كتاب ٦٣ صفحة بكلمات مشوّهة فريدة كما قراءة حقيقية */
  const letters = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
  const garble = i => { let s = '', n = i + 7; for (let k = 0; k < 5; k++) { s += letters[n % 28]; n = Math.floor(n / 28) + k * 3; } return s; };
  let gi = 0; const low = []; const pages = [];
  for (let p = 0; p < 63; p++) {
    const lines = [];
    for (let l = 0; l < 18; l++) {
      const line = [];
      for (let i = 0; i < 14; i++) {
        if ((l + i) % 3 === 0) { const g = garble(gi++); low.push(g); line.push(g); }
        else line.push('قال حدثنا عيسى بن هشام خرجت إلى بلخ تجارة'.split(' ')[i % 9]);
      }
      lines.push(line.join(' '));
    }
    pages.push(lines.join('\n'));
  }
  const payload = JSON.stringify({ text: pages.join('\n\n'), low });
  ocrResponder = (id, cb) => {
    w.HullatOcrProgress(JSON.stringify({ id, done: 63, pages: 63 }));
    setTimeout(() => w.HullatCallback(cb, true, payload), 10);
  };

  d.getElementById('importBookBtn').click();
  await sleep(60);
  ok(d.getElementById('view-pdf').classList.contains('on'), 'قارئ PDF فُتح');

  /* إلغاء بعد اكتمال مراجعة الكلمات: الورقة حيّة والإلغاء يعمل */
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click();
  let sawAfterReview = false, ticks = 0;
  const ticker = setInterval(() => ticks++, 1);
  for (let i = 0; i < 2000; i++) {
    const label = d.getElementById('ocrProgLabel');
    if (label && /تجميع النص المصحّح|تنظيف النص|بناء فصول|تجميع صفحات|حفظ الكتاب/.test(label.textContent)) {
      sawAfterReview = true; break;
    }
    if (books().length) break;
    await sleep(2);
  }
  ok(sawAfterReview, 'بعد اكتمال المراجعة الورقة تعلن مرحلة التجميع/الحفظ');
  d.getElementById('ocrCancel').click();
  await sleep(400);
  clearInterval(ticker);
  ok(ticks > 20, 'الواجهة تنفّست أثناء ما بعد المراجعة: ' + ticks + ' نبضة');
  ok(!d.getElementById('sheet').classList.contains('on'),
     'ورقة التحويل أُغلقت بعد إلغاء ما بعد التنضيد');
  ok(books().length === 0 && !ocrDoneId,
     'إلغاء ما بعد التنضيد لم يُضف كتابًا والاستئناف باقٍ');
  ok(!Object.keys(blobs).some(k => k.startsWith('book-')),
     'لا ملف كتاب يتيم بعد الإلغاء');

  /* تحويل كامل: ينتهي في مكتبتي والكتاب فيها، لا قارئًا مفتوحًا */
  d.getElementById('pdfOcrBtn').click(); await sleep(40);
  d.getElementById('ocrStart').click();
  for (let i = 0; i < 200 && books().length === 0; i++) await sleep(50);
  await sleep(100);
  ok(books().length === 1, 'الكتاب المنضّد أُضيف لمكتبته: ' + (books()[0] || {}).title);
  ok(ocrDoneId === 'reskha', 'المؤقت حُذف بعد الاكتمال وحده');
  ok(!d.getElementById('sheet').classList.contains('on'),
     'ورقة التقدم أُغلقت عند الاكتمال');
  ok(d.getElementById('view-home').classList.contains('on'),
     'انتهى التحويل في مكتبتي');
  ok(!d.getElementById('view-reader').classList.contains('on'),
     'الكتاب لم يُفتح مصفّحًا دفعة واحدة');
  ok(d.getElementById('libGrid').textContent.includes('reskha'),
     'الكتاب ظاهر في شبكة مكتبتي');
  const entry = books()[0];
  ok(entry && !entry.html && (blobs['book-' + entry.id] || '').length > 10000,
     'HTML الكتاب في ملفه والفهرس صغير: ' +
     ((blobs['book-' + (entry || {}).id] || '').length) + ' حرفًا');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
