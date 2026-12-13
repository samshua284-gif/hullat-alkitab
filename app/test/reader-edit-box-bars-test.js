/* اختبار 1.24: مربع التصحيح لفقرة واحدة في صفحتها لا يظهر على
   الصفحات الأخرى بعد التقليب، وشريط المعلومات العلوي يختفي بنقرة
   فراغ الصفحة (ومعه أشرطة النظام) حتى أثناء وضع التصحيح */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const immersiveCalls = [];

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: v => immersiveCalls.push(!!v)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
let clock = 1000;
const touch = (w, stage, type, pts) => {
  const e = new w.Event(type);
  e.touches = type === 'touchend' ? [] : pts;
  e.changedTouches = pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  stage.dispatchEvent(e);
};
const swipe = async (w, stage, dx) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  for (let i = 1; i <= 4; i++) { clock += 40;
    touch(w, stage, 'touchmove', [{ clientX: 200 + dx * i / 4, clientY: 400 }]); }
  clock += 40;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 }]);
  await sleep(420);
};
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(!/#bookBody\.editing p\{[^}]*outline/.test(css) &&
     /#bookBody\.editing \.edit-target\{outline:1px dashed/.test(css),
     'CSS: الإطار للفقرة المنقورة وحدها لا لكل الفقرات');

  const mem = {};
  const w = boot(mem), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = { writer: true, title: 'عروس الشرق', author: 'هلال',
    kicker: 'من تأليف الكاتب', note: '', images: {},
    chapters: [
      { title: '', blocks: [{ type: 'p', text: 'صفحة أولى قصيرة.' }], style },
      { title: 'الصلاة على خير الخلق',
        blocks: [{ type: 'p', text: 'تحسين الكتابة في هذا الكتاب أو إعادة صياغتها' }], style }
    ] };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const reader = d.getElementById('view-reader');
  const paged = () => w.HullatApp.getPaged();
  const boxes = () => body.querySelectorAll('.edit-target');
  w.HullatApp.gotoPaged(3);

  // دخول التصحيح: لا مربع قبل نقر فقرة
  d.getElementById('rEdit').click();
  ok(body.classList.contains('editing') && boxes().length === 0,
     'دخول التصحيح بلا مربع على أي فقرة');

  // نقرة فراغ أثناء التصحيح تخفي الشريط العلوي وأشرطة النظام
  const empty = body.querySelectorAll('.wpage')[3];
  click(w, empty);
  ok(reader.classList.contains('immersive') &&
     immersiveCalls[immersiveCalls.length - 1] === true &&
     !d.getElementById('sheet').classList.contains('on'),
     'أثناء التصحيح نقرة الفراغ أخفت الشريط العلوي وأشرطة النظام بلا ورقة');
  click(w, empty);
  ok(!reader.classList.contains('immersive') &&
     immersiveCalls[immersiveCalls.length - 1] === false,
     'نقرة فراغ ثانية أعادت الشريط العلوي وأشرطة النظام');

  // نقرة فقرة: مربع عليها وحدها وورقة تصحيحها، والشريط لا يتبدل
  const para = body.querySelectorAll('.wpage')[3].querySelector('p');
  click(w, para);
  ok(boxes().length === 1 && boxes()[0] === para &&
     d.getElementById('sheet').classList.contains('on') &&
     !reader.classList.contains('immersive'),
     'نقرة الفقرة: مربع عليها وحدها وورقة تصحيحها والشريط باقٍ');
  d.getElementById('fixSave').click();
  ok(!d.getElementById('sheet').classList.contains('on') && boxes().length === 0 &&
     !body.classList.contains('editing'),
     'بعد حفظ التصحيح أُغلق الوضع وزال المربع (1.25)');

  // التقليب: لا مربع على الصفحة الأخرى
  await swipe(w, body, -140);
  ok(paged().idx === 2 && boxes().length === 0,
     'بعد التقليب للسابقة لا مربع تصحيح عليها');
  await swipe(w, body, 140);
  ok(paged().idx === 3 && boxes().length === 0,
     'العودة لصفحة الفقرة بلا مربع منتقل');

  // نقرة فراغ بعد التصحيح تخفي وتعيد
  await sleep(600);
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(reader.classList.contains('immersive'), 'نقرة الفراغ بعد التصحيح تخفي الشريط');
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(!reader.classList.contains('immersive'), 'ونقرة ثانية تعيده');

  // إغلاق وضع التصحيح يزيل المربع من كل الصفحات
  d.getElementById('rEdit').click();
  click(w, para);
  ok(boxes().length === 1, 'المربع عاد على الفقرة المنقورة');
  if (d.getElementById('sheet').classList.contains('on'))
    d.getElementById('fixSave').click();
  ok(!body.classList.contains('editing') && boxes().length === 0,
     'إغلاق وضع التصحيح أزال المربع من كل الصفحات');

  // بعد إغلاق التصحيح نقرة الفراغ تخفي الشريط كالمعتاد
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(reader.classList.contains('immersive'), 'بعد التصحيح نقرة الفراغ تخفي الشريط العلوي');
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(!reader.classList.contains('immersive'), 'ونقرة ثانية تعيده بعد التصحيح');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
