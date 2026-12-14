/* اختبار 1.60: عيب Hilal — بعد 1.59 تجمّد التطبيق تمامًا، لا موضع
   يفتح. السبب: ترحيل 1.59 متزامن كله قبل أول رسم (كتابة ملف كل
   كتاب وتصحيح ومسودة بصورها دفعة واحدة + كتابة السجل الضخم).
   الآن التطبيق يفتح ويرسم مكتبته فورًا، والترحيل دفعات خلفية
   كتابًا في كل نبضة، والمسودات عند فتح «اكتب كتابك» وحده، وفشل
   ملف لا يمسّ كتابه. */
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
const bigHtml = bookHtml('التاريخ الكبير', 373, 14);
const convHtml = bookHtml('reskha', 63, 8);
const writerHtml = bookHtml('مهجر', 2, 2);
const correctedHtml = bookHtml('reskha مصحّح', 63, 8);

function boot(mem, blobs, putLog, failNames) {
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
    blobPut: (n, v) => {
      putLog.push(n);
      if (failNames && failNames.includes(n)) return false;
      blobs[n] = v; return true;
    },
    blobGet: n => (n in blobs ? blobs[n] : null),
    blobDelete: n => { delete blobs[n]; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {}, ttsSpeak: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
function legacyMem() {
  return {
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
}

(async () => {
  const mem = legacyMem(), blobs = {}, putLog = [];
  const t0 = Date.now();
  const w = boot(mem, blobs, putLog), d = w.document;
  const bootMs = Date.now() - t0;
  ok(putLog.length === 0,
     'لا كتابة ملف واحدة متزامنة عند البدء: ' + putLog.length);
  ok(d.querySelectorAll('#libGrid .book').length === 6,
     'المكتبة مرسومة فورًا بكتبها الستة (' + bootMs + 'ms)');
  ok(w.HullatApp.migrationPending() === 4,
     'الترحيل في الانتظار خلفيًا: ' + w.HullatApp.migrationPending());
  ok(!blobs.drafts && 'hullat.drafts' in mem,
     'المسودات لم تُقرأ ولم تُرحَّل عند البدء');

  /* كتاب يُفتح قبل اكتمال ترحيله من نصه في الذاكرة */
  w.HullatApp.openBook('uwriter'); await sleep(60);
  ok(d.getElementById('bookBody').textContent.includes('فصل 2'),
     'كتاب الكاتب فتح قبل ترحيله');

  /* نبضات الترحيل تتنازل: مؤقت خارجي يعمل بين كتاب وآخر */
  let ticks = 0;
  const iv = setInterval(() => ticks++, 5);
  for (let i = 0; i < 100 && w.HullatApp.migrationPending() > 0; i++)
    await sleep(50);
  clearInterval(iv);
  await sleep(100);
  ok(putLog.length === 4 && ticks > 10,
     'الترحيل اكتمل دفعات متنازلة للواجهة: ملفات=' + putLog.length +
     ' نبضات=' + ticks);
  ok(blobs['book-ubig'] === bigHtml && blobs['ov-uconv'] === correctedHtml &&
     mem['hullat.books'].length < 2000,
     'بعد الترحيل الملفات كاملة والفهرس صغير');

  /* المسودات عند فتح «اكتب كتابك» وحده، وترحيلها مؤجل بدوره */
  w.HullatApp.show('write'); await sleep(30);
  ok(d.getElementById('draftsBox').textContent.includes('مهجر'),
     'المسودات ظهرت عند فتح اكتب كتابك');
  for (let i = 0; i < 100 && !blobs.drafts; i++) await sleep(50);
  ok(blobs.drafts && blobs.drafts.includes('data:image') &&
     !('hullat.drafts' in mem),
     'المسودات رُحّلت لملفها بعد الفتح لا عند البدء');

  /* فشل كتابة ملف: الكتاب سالم في مكانه والتطبيق يعمل */
  const mem2 = legacyMem(), blobs2 = {}, putLog2 = [];
  const w2 = boot(mem2, blobs2, putLog2, ['book-ubig']), d2 = w2.document;
  ok(d2.querySelectorAll('#libGrid .book').length === 6,
     'مع فشل ملف: المكتبة فتحت فورًا');
  for (let i = 0; i < 100 && w2.HullatApp.migrationPending() > 0; i++)
    await sleep(50);
  await sleep(100);
  ok(!blobs2['book-ubig'] && mem2['hullat.books'].includes('التاريخ الكبير') &&
     mem2['hullat.books'].includes('<section'),
     'الكتاب الذي فشل ملفه بقي نصه في السجل سالمًا');
  ok(blobs2['book-uconv'] === convHtml,
     'بقية الكتب رُحّلت رغم فشل واحد');
  w2.HullatApp.openBook('ubig'); await sleep(200);
  ok(w2.HullatApp.getPaged() && w2.HullatApp.getPaged().pages.length > 300,
     'الكتاب الكبير فتح من نصه الباقي: ' +
     (w2.HullatApp.getPaged() || {}).pages.length);

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
