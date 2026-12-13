/* اختبار 1.35 (إضافة): الاستماع في نمط الصفحات يقرأ نص الصفحة
   الحالية ثم ما بعدها — عنوان الصفحة وتعليق الصورة والفقرات —
   ولا يقول «لا نص للقراءة هنا» إلا في صفحة فارغة حقًا وما بعدها.
   سبب العيب: البحث كان عن فقرات p/.verse وحدها، وقصيدة Hilal
   «لا تتبع النفس» كلها في تعليق صورة وعنوان صفحة فلم يجدها */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(spoken) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    ttsSpeak: (t, cb) => { spoken.push(t); setTimeout(() => w.HullatCallback(cb, true, ''), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const spoken = [];
  const w = boot(spoken), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = {
    writer: true, title: 'مهجر', author: 'هلال الدرعي', kicker: 'من تأليف الكاتب', note: '',
    images: { im1: { data: 'data:image/png;base64,iVBORw0KGgo=', size: 'full',
      caption: 'لا تتبع النفس في مهجرا شمسه تفل المراويح الظل فالداخل' } },
    chapters: [
      { title: 'لا تتبع النفس', titleStyle: { color: '#00a', size: 30 },
        blocks: [{ type: 'image', id: 'im1' }], style },
      { title: '', blocks: [{ type: 'p', text: 'صفحة تالية فيها نص يُقرأ بعدها.' }], style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  w.HullatApp.gotoPaged(2); /* صفحة «لا تتبع النفس» */
  d.getElementById('rTts').click();
  await sleep(200);
  ok(spoken.length === 3, 'قُرئت ثلاثة نصوص: عنوان وتعليق وفقرة التالية: ' + spoken.length);
  ok(spoken[0] && spoken[0].includes('لا تتبع النفس'),
     'أول ما يُقرأ عنوان الصفحة الحالية: ' + spoken[0]);
  ok(spoken[1] && spoken[1].includes('تفل المراويح'),
     'ثم قصيدة تعليق الصورة كاملة: ' + spoken[1]);
  ok(spoken[2] && spoken[2].includes('صفحة تالية'),
     'ثم نص الصفحة التي بعدها: ' + spoken[2]);
  ok(!d.getElementById('toast').textContent.includes('لا نص'),
     'لا «لا نص للقراءة هنا» والصفحة مليئة');

  /* من الغلاف: العنوان والاسم ثم الصفحات، والفهرس متخطى */
  spoken.length = 0;
  w.HullatApp.gotoPaged(0);
  d.getElementById('rTts').click();
  await sleep(250);
  ok(spoken[0] === 'مهجر' && spoken[1] === 'هلال الدرعي' &&
     spoken.some(t => t.includes('تفل المراويح')) &&
     !spoken.some(t => t === 'الفهرس'),
     'من الغلاف: العنوان والاسم ثم النصوص والفهرس متخطى: ' + spoken.join(' | '));

  /* صفحة فارغة حقًا وما بعدها فارغ: هنا فقط «لا نص» */
  const spoken2 = [];
  const w2 = boot(spoken2), d2 = w2.document;
  const empty = {
    writer: true, title: 'فارغ', author: '', kicker: 'من تأليف الكاتب', note: '',
    images: {}, chapters: [{ title: '', blocks: [], style }]
  };
  const id2 = w2.HullatApp.addBookToLibrary(empty);
  w2.HullatApp.openBook(id2, { fromStart: true, fromWriter: true });
  await sleep(30);
  w2.HullatApp.gotoPaged(2);
  d2.getElementById('rTts').click();
  await sleep(60);
  ok(spoken2.length === 0 &&
     d2.getElementById('toast').textContent.includes('لا نص للقراءة هنا'),
     'الصفحة الفارغة حقًا وحدها تقول «لا نص للقراءة هنا»');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
