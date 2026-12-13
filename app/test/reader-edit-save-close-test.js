/* اختبار 1.25: بعد حفظ التصحيح لا تخرج ورقة «تصحيح الفقرة» من
   نقرة عادية على أي موضع كتابة — الحفظ يغلق وضع التصحيح، ولا
   تفتح الورقة إلا بنقرة فقرة أثناء وضع مفتوح بزر «تصحيح» */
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
  const mem = {};
  const w = boot(mem), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = { writer: true, title: 'عروس الشرق', author: 'هلال',
    kicker: 'من تأليف الكاتب', note: '', images: {},
    chapters: [
      { title: '', blocks: [{ type: 'p', text: 'صفحة أولى قصيرة.' }], style },
      { title: 'الصلاة على خير الخلق',
        blocks: [{ type: 'p', text: 'تحسين الكتابة في هذا الكتاب' },
                 { type: 'p', text: 'فقرة ثانية في الصفحة نفسها' }], style }
    ] };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const reader = d.getElementById('view-reader');
  const paged = () => w.HullatApp.getPaged();
  const sheetOn = () => d.getElementById('sheet').classList.contains('on');
  w.HullatApp.gotoPaged(3);
  const paras = () => body.querySelectorAll('.wpage')[3].querySelectorAll('p');

  // قبل فتح الوضع: نقرة كتابة لا تفتح ورقة
  click(w, paras()[0]);
  ok(!sheetOn(), 'نقرة عادية قبل فتح التصحيح لا تفتح ورقة');
  if (reader.classList.contains('immersive')) click(w, body.querySelectorAll('.wpage')[3]);

  // دخول الوضع بزر تصحيح ونقرة فقرة تفتح الورقة
  d.getElementById('rEdit').click();
  ok(body.classList.contains('editing'), 'فُتح وضع التصحيح بالزر');
  click(w, paras()[0]);
  ok(sheetOn() && d.getElementById('fixText'), 'نقرة فقرة أثناء الوضع فتحت ورقة التصحيح');

  // الحفظ يغلق الورقة والوضع معًا
  d.getElementById('fixText').value = 'تحسين الكتابة في هذا الكتاب تمامًا';
  d.getElementById('fixSave').click();
  ok(!sheetOn() && !body.classList.contains('editing') &&
     !d.getElementById('rEdit').classList.contains('on') &&
     body.querySelectorAll('.edit-target').length === 0,
     'الحفظ أغلق الورقة ووضع التصحيح والمربع');

  // بعد الحفظ: نقرات على مواضع كتابة عدة فلا ورقة
  await sleep(600);
  click(w, paras()[0]);
  ok(!sheetOn(), 'بعد الحفظ نقرة الفقرة المصححة لا تفتح ورقة');
  click(w, paras()[1]);
  ok(!sheetOn(), 'بعد الحفظ نقرة فقرة أخرى لا تفتح ورقة');
  const h2 = body.querySelectorAll('.wpage')[3].querySelector('h2');
  if (h2) { click(w, h2); ok(!sheetOn(), 'بعد الحفظ نقرة العنوان لا تفتح ورقة'); }
  if (reader.classList.contains('immersive')) click(w, body.querySelectorAll('.wpage')[3]);

  // التقليب بالتمرير بعد الحفظ لا يفتح ورقة عند رفع الإصبع
  await swipe(w, body, -140);
  ok(paged().idx === 2 && !sheetOn(), 'تقليب بعد الحفظ بلا ورقة تصحيح');
  await swipe(w, body, 140);
  ok(paged().idx === 3 && !sheetOn(), 'عودة بالتمرير بلا ورقة تصحيح');

  // نقرة فراغ تخفي/تظهر الأشرطة فقط
  await sleep(600);
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(reader.classList.contains('immersive') && !sheetOn(),
     'نقرة الفراغ تخفي الأشرطة فقط بلا ورقة');
  click(w, body.querySelectorAll('.wpage')[3]);
  ok(!reader.classList.contains('immersive') && !sheetOn(),
     'نقرة فراغ ثانية تعيد الأشرطة بلا ورقة');

  // دخول الوضع من جديد: نقرة فقرة تفتح الورقة
  d.getElementById('rEdit').click();
  click(w, paras()[1]);
  ok(sheetOn() && d.getElementById('fixText').value.includes('فقرة ثانية'),
     'إعادة فتح الوضع ونقرة فقرة تفتح ورقتها');

  // إغلاق الوضع بالزر بعد إغلاق الورقة: لا ورقة من نقرة كتابة
  d.getElementById('fixSave').click();
  d.getElementById('rEdit').click();
  click(w, paras()[0]);
  ok(sheetOn(), 'فتح الوضع مجددًا يفتح الورقة بنقرة فقرة');
  d.getElementById('fixSave').click();
  click(w, paras()[0]);
  ok(!sheetOn() && !body.classList.contains('editing'),
     'بعد آخر حفظ لا ورقة من أي نقرة كتابة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
