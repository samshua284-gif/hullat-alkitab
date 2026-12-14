/* اختبار 1.69: شكوى Hilal بعد 1.68 «الكتب المستوردة طبيعية في
   التصغير والتكبير، لكن الكتب المنضدة عند التكبير تخرج إلى صفحات
   أخرى أو تختفي الكتابة». السبب: قرصة المنضّد غير الكاتب كانت
   تغيّر حجم الخط لا تكبّر الصفحة، فملاءمة الصفحة تصغّرها بقدر ما
   كبر الخط، وعند رفع الإصبع إعادة تصفيح بمرساة تقفز. الآن قرصة
   كل منضّد تكبّر الصفحة نفسها كالمستورد، بلا خط ولا تصفيح. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let clock = 1000;
const touch = (w, el, type, pts, changed) => {
  const e = new w.Event(type, { bubbles: true, cancelable: true });
  e.touches = pts; e.changedTouches = changed || pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  el.dispatchEvent(e);
};
const dim = (el, prop, v) =>
  Object.defineProperty(el, prop, { value: v, configurable: true });

function boot() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, mem = {};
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
  return { w, mem };
}
/* قرصة من مسافة a إلى b حول مركز (195,400)، رفع إصبع وبقاء آخر */
function pinch(w, body, a, b) {
  clock += 1000;
  touch(w, body, 'touchstart',
    [{ clientX: 195 - a / 2, clientY: 400 }, { clientX: 195 + a / 2, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchmove',
    [{ clientX: 195 - b / 2, clientY: 400 }, { clientX: 195 + b / 2, clientY: 400 }]);
  clock += 60;
  touch(w, body, 'touchend', [{ clientX: 195 + b / 2, clientY: 400 }],
    [{ clientX: 195 - b / 2, clientY: 400 }]);
}
function lift(w, body, x, y) {
  clock += 60;
  touch(w, body, 'touchend', [], [{ clientX: x, clientY: y }]);
}

(async () => {
  /* ---- كتاب منضّد غير كاتب (الشمائل المضمّن) ---- */
  const { w, mem } = boot(), d = w.document;
  d.querySelectorAll('#libGrid .book')[1].click();
  await sleep(80);
  const body = d.getElementById('bookBody');
  const paged = () => w.HullatApp.getPaged();
  ok(paged() && !paged().writer, 'الكتاب المنضّد غير الكاتب مفتوح مصفّحًا');
  w.HullatApp.gotoPaged(5);
  const page = paged().pages[5];
  dim(page.querySelector('.wpage-fit'), 'clientHeight', 700);
  dim(page.querySelector('.wpage-fit'), 'clientWidth', 350);
  dim(page.querySelector('.wpage-scale'), 'scrollWidth', 350);
  dim(page.querySelector('.wpage-scale'), 'scrollHeight', 700);
  w.HullatApp.fitPagedPages();
  const pagesBefore = paged().pages.length;
  const fontBefore = parseFloat(body.style.getPropertyValue('font-size'));
  const textBefore = page.textContent.replace(/\s+/g, ' ').trim().slice(0, 40);

  /* قرصة ×٢: الصفحة نفسها تكبر، لا خط ولا تصفيح ولا قفز */
  pinch(w, body, 100, 200);
  await sleep(30);
  ok(paged().zoom === 2 && paged().idx === 5,
     'قرصة كبّرت صفحة المنضّد ×٢ وبقيت صفحتها: zoom=' + paged().zoom + ' idx=' + paged().idx);
  ok(parseFloat(body.style.getPropertyValue('font-size')) === fontBefore &&
     paged().pages.length === pagesBefore,
     'حجم الخط وعدد الصفحات لم يتغيرا: لا إعادة تصفيح عند التكبير');
  ok(page.querySelector('.wpage-fit').style.transform.includes('scale(2)'),
     'الكتابة مكبّرة ظاهرة بتحويل الصفحة: ' +
     page.querySelector('.wpage-fit').style.transform);

  /* الإصبع الباقي بعد القرصة يسحب المكبّرة داخل صفحتها */
  const tx0 = paged().tx;
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 245, clientY: 350 }]);
  lift(w, body, 245, 350);
  await sleep(450);
  ok(paged().idx === 5 && paged().tx !== tx0 && paged().ty < 0,
     'سحب الإصبع الباقي حرّك المكبّرة داخل صفحتها بلا تقليب: ' +
     Math.round(paged().tx) + ',' + Math.round(paged().ty));

  /* قرصة ثانية فوق المكبّرة ×١٫٥ = ×٣، وثالثة تصغيرًا ترجع ×١٫٥ */
  pinch(w, body, 100, 150); lift(w, body, 270, 400);
  await sleep(30);
  ok(paged().zoom === 3 && paged().idx === 5,
     'قرصة متكررة كبّرت إلى ×٣ في الصفحة نفسها');
  pinch(w, body, 200, 100); lift(w, body, 245, 400);
  await sleep(30);
  ok(paged().zoom === 1.5 && paged().idx === 5 &&
     paged().pages.length === pagesBefore,
     'قرصة تصغير رجعت ×١٫٥ بلا خروج لصفحة أخرى');

  /* سحب عنيف وهي مكبّرة لا يخرج الكتابة ولا يقلّب إلا عند الحافة */
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 195, clientY: 200 }]);
  clock += 60;
  touch(w, body, 'touchmove', [{ clientX: 195, clientY: 900 }]);
  lift(w, body, 195, 900);
  await sleep(450);
  ok(paged().idx === 5 && paged().ty <= 0 && paged().ty >= -350,
     'سحب لأسفل بقيت الكتابة في شاشتها: ty=' + Math.round(paged().ty));
  ok(paged().pages[paged().idx].textContent.replace(/\s+/g, ' ')
       .includes(textBefore),
     'نص الصفحة نفسه ظاهر بعد كل القرصات والسحب');

  /* منزلق الخط في الإعدادات: يغيّر الخط ويعيد التصفيح عند انتهائه */
  const range = d.getElementById('fontRange');
  range.value = 30;
  range.dispatchEvent(new w.Event('input', { bubbles: true }));
  range.dispatchEvent(new w.Event('change', { bubbles: true }));
  await sleep(50);
  ok(parseFloat(body.style.getPropertyValue('font-size')) === 30 &&
     paged().pages.length > pagesBefore,
     'منزلق الخط كبّر الخط وأعاد التصفيح بصفحات أكثر: ' +
     pagesBefore + ' ← ' + paged().pages.length);

  /* ---- كتاب الكاتب: قرصات متكررة وسحب ---- */
  const b2 = boot(), w2 = b2.w, d2 = w2.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const id = w2.HullatApp.addBookToLibrary({
    writer: true, title: 'مهجر', author: 'هلال', kicker: 'من تأليف الشاعر',
    images: {},
    chapters: [
      { title: 'لاتتبع النفس', blocks: [{ type: 'p', text: 'لا تتبع النفس تهويبك دروب الضياع' }], style },
      { title: 'ثانية', blocks: [{ type: 'p', text: 'صفحة ثانية.' }], style }
    ]
  });
  w2.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body2 = d2.getElementById('bookBody');
  const paged2 = () => w2.HullatApp.getPaged();
  w2.HullatApp.gotoPaged(2);
  const wp = paged2().pages[2];
  dim(wp.querySelector('.wpage-fit'), 'clientHeight', 700);
  dim(wp.querySelector('.wpage-fit'), 'clientWidth', 350);
  dim(wp.querySelector('.wpage-scale'), 'scrollWidth', 350);
  dim(wp.querySelector('.wpage-scale'), 'scrollHeight', 300);
  w2.HullatApp.fitPagedPages();
  pinch(w2, body2, 100, 200);
  clock += 60;
  touch(w2, body2, 'touchmove', [{ clientX: 245, clientY: 400 }]);
  lift(w2, body2, 245, 400);
  await sleep(450);
  ok(paged2().zoom === 2 && paged2().idx === 2 && paged2().ty === 0,
     'كاتب: قرصة ×٢ وسحب الباقي بقيا في صفحة القصيدة ظاهرة');
  pinch(w2, body2, 100, 200); lift(w2, body2, 295, 400);
  await sleep(30);
  ok(paged2().zoom === 4 && paged2().idx === 2,
     'كاتب: قرصة ثانية إلى ×٤ في الصفحة نفسها');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
