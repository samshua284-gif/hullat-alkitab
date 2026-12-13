/* اختبار 1.18: الفتح فور التنضيد يبدأ من أول الكتاب بالترتيب
   (الغلاف ثم الفهرس ثم الصفحة الأولى) لا من موضع سابق أو صفحة
   ثانية، واستئناف موضع القراءة يبقى لفتح الكتاب من المكتبة. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    setImmersive: () => {}, ttsStop: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const paged = () => w.HullatApp.getPaged();
  const curText = () => d.querySelector('#bookBody .wpage.cur').textContent;

  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'عروس الشرق';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'محتوى الصفحة الأولى.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('wrAddPage').click();
  ed.innerHTML = 'محتوى الصفحة الثانية.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700);

  /* تنضيد أول: يفتح عند الغلاف */
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  ok(paged() && paged().idx === 0 && curText().includes('عروس الشرق'),
     'فور التنضيد: يبدأ من الغلاف');
  ok(paged().pages.length === 4, 'الترتيب: غلاف وفهرس وصفحتان');

  /* يقرأ حتى الصفحة الثانية ويخرج: موضع محفوظ عندها */
  w.HullatApp.gotoPaged(3);
  ok(curText().includes('محتوى الصفحة الثانية'), 'وصل الصفحة الثانية');
  d.getElementById('rBack').click(); await sleep(30);

  /* الفتح من المكتبة لاحقًا يستأنف موضعه */
  const book = [...d.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes('عروس'));
  book.click(); await sleep(60);
  ok(paged() && paged().idx === 3 && curText().includes('محتوى الصفحة الثانية'),
     'من المكتبة: استئناف موضع القراءة عند الصفحة الثانية');
  d.getElementById('rBack').click(); await sleep(30);

  /* إعادة التنضيد من المحرر: من الغلاف بالترتيب لا من الثانية */
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click(); await sleep(30);
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  ok(paged() && paged().idx === 0 && curText().includes('عروس الشرق'),
     'إعادة التنضيد: يبدأ من الغلاف لا من الصفحة الثانية');
  w.HullatApp.gotoPaged(1);
  ok(curText().includes('محتوى الصفحة الأولى') ||
     d.querySelectorAll('#bookBody .wpage')[2].textContent.includes('محتوى الصفحة الأولى'),
     'بعد الفهرس صفحته الأولى بالترتيب');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
