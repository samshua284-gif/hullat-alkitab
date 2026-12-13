/* اختبار 1.23: وضع التصحيح لا يجمّد الصفحة — نقرة الفقرة تصححها،
   والتمرير يمينًا/يسارًا يقلّب أثناء التصحيح وبعد إغلاقه، في نمط
   الصفحات والتمرير العمودي معًا (لقطة Hilal: تجمّدت لا يمين ولا يسار) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    ttsStop: () => {}, setImmersive: () => {}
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
  for (let i = 1; i <= 4; i++) {
    clock += 40;
    touch(w, stage, 'touchmove', [{ clientX: 200 + dx * i / 4, clientY: 400 }]);
  }
  clock += 40;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 }]);
  await sleep(420);
};

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = {
    writer: true, title: 'عروس الشرق', author: 'هلال', kicker: 'من تأليف الكاتب', note: '',
    images: {},
    chapters: [
      { title: '', blocks: [{ type: 'p', text: 'صفحة أولى قصيرة.' }], style },
      { title: 'الصلاة على خير الخلق',
        blocks: [{ type: 'p', text: 'تحسين الكتابة في هذا الكتاب أو إعادة صياغتها بخط وألوان جميلة تتوافق مع سرد الكتاب' }],
        style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const paged = () => w.HullatApp.getPaged();
  ok(paged() && paged().pages.length === 4, 'كتاب الكاتب بنمط الصفحات');
  w.HullatApp.gotoPaged(3);
  ok(paged().idx === 3, 'على الصفحة الثانية كاللقطة');

  // دخول وضع التصحيح
  d.getElementById('rEdit').click();
  ok(body.classList.contains('editing') &&
     d.getElementById('rEdit').classList.contains('on'),
     'دخول وضع التصحيح: الإطار المنقط وزر التصحيح مفعّل');

  // التمرير أثناء التصحيح يقلّب يمينًا ويسارًا (كان مجمّدًا)
  await swipe(w, body, -140);
  ok(paged().idx === 2, 'أثناء التصحيح تمريرة يسارًا قلّبت للسابقة');
  ok(!d.getElementById('sheet').classList.contains('on'),
     'التمريرة لم تفتح ورقة التصحيح خطأً');
  await swipe(w, body, 140);
  ok(paged().idx === 3, 'أثناء التصحيح تمريرة يمينًا قلّبت للتالية');
  await swipe(w, body, 140);
  ok(paged().idx === 0, 'أثناء التصحيح اللفّ بعد الأخيرة للغلاف باقٍ');
  w.HullatApp.gotoPaged(3);

  // نقرة فقرة أثناء التصحيح تفتح ورقة التصحيح
  await sleep(600); // انقضاء كتم النقرة بعد التمرير
  const para = body.querySelectorAll('.wpage')[3].querySelector('p');
  para.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(d.getElementById('sheet').classList.contains('on') &&
     d.getElementById('fixText') &&
     d.getElementById('fixText').value.includes('تحسين الكتابة'),
     'نقرة الفقرة أثناء التصحيح فتحت ورقة تصحيحها');
  // حفظ التصحيح يغلق الورقة ويبقى الوضع مفتوحًا والتقليب يعمل
  d.getElementById('fixText').value = 'تحسين الكتابة في هذا الكتاب';
  d.getElementById('fixSave').click();
  ok(!d.getElementById('sheet').classList.contains('on') &&
     body.classList.contains('editing'),
     'حُفظ التصحيح وأُغلقت الورقة ووضع التصحيح باقٍ');
  await swipe(w, body, -140);
  ok(paged().idx === 2, 'بعد حفظ التصحيح التمريرة تقلّب فورًا بلا تجميد');

  // الخروج من التصحيح والتقليب فورًا
  d.getElementById('rEdit').click();
  ok(!body.classList.contains('editing'), 'أُغلق وضع التصحيح');
  await swipe(w, body, 140);
  ok(paged().idx === 3, 'بعد إغلاق التصحيح التقليب يعمل فورًا');

  // التمرير العمودي (كتاب تراثي): التصحيح لا يحجب النقرة ولا التمرير
  w.HullatApp.openBook('shamail');
  await sleep(30);
  ok(!paged(), 'الكتاب التراثي بتمريره العمودي المعتاد');
  d.getElementById('rEdit').click();
  ok(body.classList.contains('editing'), 'تصحيح الكتاب العمودي مفتوح');
  const hp = body.querySelector('p');
  hp.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(d.getElementById('sheet').classList.contains('on'),
     'نقرة فقرة الكتاب العمودي تفتح التصحيح');
  d.getElementById('rEdit').click();
  ok(!body.classList.contains('editing'), 'أُغلق تصحيح الكتاب العمودي بلا تجميد');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
