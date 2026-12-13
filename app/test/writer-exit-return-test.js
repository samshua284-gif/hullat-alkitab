/* اختبار 1.19: الخروج من كتاب الكاتب المنضّد (المفتوح من التنضيد
   أو مسوداته) يعيده لقسم «اكتب كتابك» وقائمة مسوداته، لا الواجهة
   الرئيسية؛ والكتب الأخرى خروجها للمكتبة كالمعتاد. زر الرجوع في
   الشريط وزر رجوع أندرويد (HullatBack) سواء. */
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
  const on = v => d.getElementById('view-' + v).classList.contains('on');

  /* كاتب ينضّد كتابه فيُفتح للمعاينة */
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'عروس الشرق';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'محتوى الصفحة الأولى.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700);
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  ok(on('reader'), 'فور التنضيد: في قارئ كتاب الكاتب');

  /* زر الرجوع في الشريط: لقائمة «اكتب كتابك» لا الرئيسية */
  d.getElementById('rBack').click(); await sleep(30);
  ok(on('write') && !on('home'), 'الخروج بزر الرجوع: إلى «اكتب كتابك»');
  ok(d.querySelector('#draftsBox .result') &&
     d.querySelector('#draftsBox').textContent.includes('عروس الشرق'),
     'قائمة مسوداته ظاهرة أمامه');

  /* إعادة التنضيد ثم زر رجوع أندرويد: الوجهة نفسها */
  d.querySelector('#draftsBox .result').click(); await sleep(30);
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  ok(on('reader'), 'إعادة التنضيد: في القارئ من جديد');
  ok(w.HullatBack() === true, 'زر رجوع أندرويد يعالج الخروج');
  await sleep(30);
  ok(on('write') && !on('home'), 'الخروج بزر أندرويد: إلى «اكتب كتابك»');

  /* كتاب آخر من المكتبة: خروجه للمكتبة كالمعتاد */
  d.querySelector('[data-view="home"]').click();
  const other = [...d.querySelectorAll('#libGrid .book')]
    .find(b => !b.textContent.includes('عروس'));
  other.click(); await sleep(80);
  ok(on('reader'), 'كتاب المكتبة مفتوح في القارئ');
  d.getElementById('rBack').click(); await sleep(30);
  ok(on('home') && !on('write'), 'خروج كتاب المكتبة: إلى الواجهة الرئيسية');

  /* كتاب الكاتب نفسه مفتوحًا من المكتبة: خروجه للمكتبة */
  const mine = [...d.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes('عروس'));
  mine.click(); await sleep(60);
  ok(on('reader'), 'كتاب الكاتب من المكتبة مفتوح');
  ok(w.HullatBack() === true, 'زر أندرويد يخرج منه');
  await sleep(30);
  ok(on('home') && !on('write'), 'من المكتبة فتحه فإليها خروجه');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
