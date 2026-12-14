/* اختبار 1.59: عيب Hilal — بعد تحويل «reskha» منضّدًا علّق التطبيق
   في مكتبتي ولم تفتح الكتب. السبب: HTML الكتب كلها وتصحيحاتها
   ومسودات الكاتب في سجل تفضيلات واحد ضخم يُقرأ ويُفكّ عند كل بدء
   ويُكتب كله عند كل حفظ تقدّم. الآن كل نص كبير ملف مستقل،
   والتفضيلات فهرس صغير، والترحيل مرة واحدة بلا فقد كتاب. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function bookHtml(title, chapters, paraRepeat) {
  const para = 'نص عربي طويل في هذا الفصل يشرح المعنى ويبسطه للقارئ ' +
    'حتى ينتفع به في دينه ودنياه ويعمل بما علم. ';
  let toc = '', body = '';
  for (let i = 1; i <= chapters; i++) {
    toc += '<li><a href="#ch' + i + '">فصل ' + i + '</a></li>';
    body += '<section id="ch' + i + '"><h2 class="ch">فصل ' + i +
      '</h2><p>' + para.repeat(paraRepeat) + '</p></section>';
  }
  return '<!DOCTYPE html><html dir="rtl"><head><style>body{font-family:serif}' +
    '</style></head><body><div class="cover"><div class="frame"><h1>' +
    title + '</h1></div></div><h2 class="toc-title">الفهرس</h2>' +
    '<ul class="toc">' + toc + '</ul>' + body + '</body></html>';
}
const bigHtml = bookHtml('التاريخ الكبير', 373, 14);       /* ~٦٠٠ صفحة */
const convHtml = bookHtml('reskha', 63, 8);                /* محوّل من مصوّر */
const writerHtml = bookHtml('مهجر', 2, 2);
const correctedHtml = bookHtml('reskha مصحّح', 63, 8);

function boot(mem, blobs) {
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
    storeRemove: k => { delete mem[k]; },
    blobPut: (n, v) => { blobs[n] = v; return true; },
    blobGet: n => (n in blobs ? blobs[n] : null),
    blobDelete: n => { delete blobs[n]; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {}, ttsSpeak: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  /* مكتبة Hilal قبل 1.59: كلها في سجل التفضيلات الواحد */
  const mem = {
    'hullat.books': JSON.stringify([
      { id: 'uconv', title: 'reskha', author: 'من كتاب مصوّر', html: convHtml },
      { id: 'ubig', title: 'التاريخ الكبير', author: 'من ويكي مصدر', html: bigHtml },
      { id: 'uwriter', title: 'مهجر', author: 'هلال الدرعي', html: writerHtml },
      { id: 'updf', kind: 'pdf', title: 'reskha', author: 'كتاب مستورد', pages: 63 }
    ]),
    'hullat.overrides': JSON.stringify({ uconv: correctedHtml }),
    'hullat.drafts': JSON.stringify([{ id: 'd1', title: 'مهجر',
      pages: [{ title: '', text: 'بيت\n[[صورة:img1]]' }],
      images: { img1: 'data:image/jpeg;base64,' + 'A'.repeat(200000) } }])
  };
  const blobs = {};
  const legacySize = mem['hullat.books'].length;
  ok(legacySize > 500000, 'سجل الكتب القديم ضخم كما مكتبته: ' + legacySize);

  const w = boot(mem, blobs), d = w.document;
  /* 1.60: الترحيل دفعات خلفية بعد فتح التطبيق، والمسودات عند فتح
     «اكتب كتابك» — ننتظر اكتمالهما قبل فحص الملفات */
  w.HullatApp.show('write');
  for (let i = 0; i < 100 && (w.HullatApp.migrationPending() > 0 ||
       !blobs.drafts); i++) await sleep(50);
  await sleep(100);
  ok(mem['hullat.books'].length < 2000 &&
     !mem['hullat.books'].includes('<section'),
     'بعد الترحيل فهرس الكتب صغير بلا HTML: ' + mem['hullat.books'].length);
  ok(blobs['book-ubig'] === bigHtml && blobs['book-uconv'] === convHtml &&
     blobs['book-uwriter'] === writerHtml,
     'HTML كل كتاب في ملفه المستقل كاملًا بلا فقد');
  ok(blobs['ov-uconv'] === correctedHtml &&
     mem['hullat.overrides'].length < 100,
     'التصحيح في ملفه وفهرسه علَم صغير');
  ok(blobs.drafts && blobs.drafts.includes('data:image') &&
     !('hullat.drafts' in mem),
     'مسودات الكاتب بصورها في ملفها وحُذفت من السجل');
  ok(d.querySelectorAll('#libGrid .book').length === 6,
     'المكتبة ظهرت بكتبها كلها: ' +
     d.querySelectorAll('#libGrid .book').length);

  /* فتح كل كتاب: المحوّل المصحّح والكبير والكاتب والمضمّن */
  w.HullatApp.openBook('uconv'); await sleep(60);
  ok(w.HullatApp.getPaged() &&
     w.HullatApp.getPaged().pages.some(pg => pg.textContent.includes('فصل 63')),
     'الكتاب المحوّل فتح بنسخته المصحّحة حتى آخر فصل');
  const booksBefore = mem['hullat.books'];
  w.HullatApp.gotoPaged(3); await sleep(30);
  ok(mem['hullat.books'] === booksBefore && !!mem['hullat.progress'],
     'حفظ التقدّم لم يعد يكتب سجل الكتب');
  w.HullatApp.openBook('ubig'); await sleep(200);
  ok(w.HullatApp.getPaged() && w.HullatApp.getPaged().pages.length > 300,
     'الكتاب الكبير فتح صفحات تُقلَّب: ' +
     (w.HullatApp.getPaged() || {}).pages.length);
  w.HullatApp.openBook('uwriter'); await sleep(60);
  ok(d.getElementById('bookBody').textContent.includes('فصل 2'),
     'كتاب الكاتب فتح');
  w.HullatApp.openBook('shamail'); await sleep(80);
  ok(w.HullatApp.getPaged() && w.HullatApp.getPaged().pages.length > 20,
     'الكتاب المضمّن فتح');

  /* إضافة كتاب جديد: ملفه وحده لا السجل */
  const E = w.HullatEngine;
  const newId = w.HullatApp.addBookToLibrary(
    E.parseText('## فصل\n' + 'نص جديد. '.repeat(500),
      { title: 'كتاب جديد', author: 'كاتب' }));
  ok(blobs['book-' + newId] && blobs['book-' + newId].includes('كتاب جديد') &&
     mem['hullat.books'].length < 3000,
     'الكتاب الجديد في ملفه والفهرس بقي صغيرًا');

  /* بدء ثانٍ من الحالة المرحّلة: مكتبة سريعة وكتب تفتح */
  const w2 = boot(mem, blobs), d2 = w2.document;
  ok(d2.querySelectorAll('#libGrid .book').length === 7,
     'بعد إعادة البدء المكتبة كاملة: ' +
     d2.querySelectorAll('#libGrid .book').length);
  w2.HullatApp.openBook('uconv'); await sleep(60);
  ok(w2.HullatApp.getPaged() &&
     w2.HullatApp.getPaged().pages.some(pg => pg.textContent.includes('فصل 63')),
     'بعد إعادة البدء المحوّل يفتح من ملفه');
  w2.HullatApp.openBook(newId); await sleep(60);
  ok(d2.getElementById('bookBody').textContent.includes('نص جديد'),
     'الكتاب الجديد يفتح بعد إعادة البدء');

  /* حذف كتاب يحذف ملفه وتصحيحه ولا يمسّ غيره */
  const card = [...d2.querySelectorAll('#libGrid .book')]
    .find(c => c.textContent.includes('reskha') &&
               c.textContent.includes('من كتاب مصوّر'));
  card.querySelector('.menubtn').click(); await sleep(20);
  [...d2.querySelectorAll('#sheet .item')]
    .find(i => i.dataset.act === 'del').click(); await sleep(20);
  d2.getElementById('delYes').click(); await sleep(20);
  ok(!blobs['book-uconv'] && !blobs['ov-uconv'] && blobs['book-ubig'],
     'حذف المحوّل حذف ملفه وتصحيحه وبقي الكبير');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
