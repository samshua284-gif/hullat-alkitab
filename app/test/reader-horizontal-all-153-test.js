/* اختبار 1.53: ملاحظة Hilal — الكتب المنزّلة من ويكي مصدر
   والمنضّدة من الكتب المستوردة لا تعمل بالتمرير الأفقي كما
   المستوردة و«اكتب كتابك». الآن كل كتاب منضّد صفحات تُقلَّب
   يمينًا/يسارًا، برقم صفحة ظاهر، والبحث والعلامات والفهرس
   والاستماع والتصحيح والليلي والتكبير تعمل. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const longPara = 'والجزم بالمجازاة وخبرها كقولك إن تزرني أزرك فإن تكرمني أكرمك، ' +
  'وفيه بيان الشرط وجوابه والجزم بهما وعلامات الإعراب كلها. ';
const PAGES = { 'الجمل في النحو': '== الفهرس ==\n* [[الجمل في النحو/باب الشرط]]\n' +
  '* [[الجمل في النحو/باب الجزم]]\n* [[الجمل في النحو/باب النداء]]' };
['باب الشرط', 'باب الجزم', 'باب النداء'].forEach((b, i) => {
  PAGES['الجمل في النحو/' + b] = longPara.repeat(30 + i * 10) +
    '\n\n' + longPara.repeat(20);
});
const HITS = [{ title: 'الجمل في النحو/باب الشرط', wordcount: 900 },
              { title: 'الجمل في النحو', wordcount: 20 }];

function boot(mem, spoken) {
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
    ttsStop: () => {}, setImmersive: () => {},
    ttsSpeak: (t, cb) => { spoken.push(t);
      setTimeout(() => w.HullatCallback(cb, true, ''), 1); },
    fetchUrl: (url, cb) => {
      const q = new URL(url).searchParams;
      let data;
      if (q.get('list') === 'search') data = { query: { search: HITS } };
      else if (q.get('list') === 'allpages') {
        const prefix = q.get('apprefix');
        data = { query: { allpages: Object.keys(PAGES)
          .filter(t => t.indexOf(prefix) === 0).map(t => ({ title: t })) } };
      } else {
        const titles = (q.get('titles') || '').split('|');
        data = { query: { pages: titles.map(t => PAGES[t] != null
          ? { title: t, revisions: [{ slots: { main: { content: PAGES[t] } } }] }
          : { title: t, missing: true }) } };
      }
      setTimeout(() => w.HullatCallback(cb, true, JSON.stringify(data)), 1);
    }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
function swipe(w, el, dx) {
  const t = (x, y) => ({ clientX: x, clientY: y });
  const ev = (type, touches, changed) => {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    e.touches = touches; e.changedTouches = changed || touches;
    el.dispatchEvent(e);
  };
  ev('touchstart', [t(200, 400)]);
  ev('touchmove', [t(200 + dx / 2, 402)]);
  ev('touchmove', [t(200 + dx, 404)]);
  ev('touchend', [], [t(200 + dx, 404)]);
}

(async () => {
  /* كتاب منزّل طويل من ويكي مصدر */
  const mem = {}, spoken = [];
  const w = boot(mem, spoken), d = w.document;
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'النحو';
  d.getElementById('wsGo').click();
  await sleep(60);
  d.querySelector('#wsResults .result').click();
  await sleep(500);
  /* 1.73: التنزيل ينتهي في مكتبتي بإشعار لا فتح مصفّح دفعة واحدة */
  [...d.querySelectorAll('#libGrid .book')].find(b => b.textContent.includes('الجمل في النحو')).click();
  await sleep(80);
  const body = d.getElementById('bookBody');
  const paged = () => w.HullatApp.getPaged();
  ok(body.classList.contains('paged') && paged() && !paged().writer,
     'الكتاب المنزّل بنمط الصفحات المقلّبة أفقيًا');
  ok(paged().pages.length > 6,
     'صفحات شاشة كثيرة لا تمرير عمودي: ' + paged().pages.length);
  ok(paged().pages[0].querySelector('.cover'), 'الغلاف صفحة أولى');
  ok(paged().pages[1].querySelector('.toc'), 'الفهرس صفحة بعد الغلاف');
  const nums = [...body.querySelectorAll('.wpage-num')];
  ok(nums.length === paged().pages.length - 1 &&
     nums[0].textContent === '١' && nums[1].textContent === '٢',
     'رقم صفحة ظاهر في دائرته تحت كل صفحة بعد الغلاف');
  const allText = body.textContent;
  ok((allText.match(/باب الشرط/g) || []).length >= 2 &&
     allText.includes('باب النداء'), 'الفصول الثلاثة حاضرة في الصفحات');
  ok(body.querySelectorAll('p[data-cont]').length >= 1,
     'الفقرة الطويلة قُسّمت على صفحات لا صُغّرت عمودًا ضيقًا');

  /* تقليب يمينًا التالية ويسارًا السابقة واللفّ */
  w.HullatApp.gotoPaged(2);
  swipe(w, body, 160); await sleep(400);
  ok(paged().idx === 3, 'تمريرة يمينًا قلّبت للتالية: ' + paged().idx);
  swipe(w, body, -160); await sleep(400);
  ok(paged().idx === 2, 'تمريرة يسارًا عادت للسابقة: ' + paged().idx);
  w.HullatApp.gotoPaged(paged().pages.length - 1);
  swipe(w, body, 160); await sleep(400);
  ok(paged().idx === 0, 'بعد الأخيرة لفّت للغلاف');

  /* الفهرس يقفز لصفحة الفصل */
  d.getElementById('rToc').click(); await sleep(20);
  const items = [...d.querySelectorAll('#sheet .item')];
  ok(items.length === 3, 'فهرس القارئ بفصوله الثلاثة: ' + items.length);
  items[2].click(); await sleep(20);
  ok(paged().pages[paged().idx].textContent.includes('باب النداء'),
     'قفزة الفهرس وصلت صفحة «باب النداء»');

  /* البحث يظلّل ويقفز لصفحته */
  w.HullatApp.gotoPaged(0);
  d.getElementById('rSearchBtn').click(); await sleep(20);
  d.getElementById('inBookQ').value = 'المجازاة';
  d.getElementById('inBookGo').click(); await sleep(900);
  ok(body.querySelectorAll('mark').length > 3 && paged().idx > 1,
     'البحث ظلّل وقفز لصفحة النتيجة: ' + paged().idx);

  /* العلامة تحفظ وتقفز */
  w.HullatApp.gotoPaged(3);
  d.getElementById('rMark').click(); await sleep(20);
  d.querySelector('#sheet [data-act="add"]').click(); await sleep(20);
  w.HullatApp.gotoPaged(0);
  const markItem = d.querySelector('#sheet [data-mark]');
  ok(!!markItem, 'العلامة في القائمة أمام عينيه');
  markItem.click(); await sleep(20);
  ok(paged().idx === 3, 'القفز بالعلامة عاد لصفحتها: ' + paged().idx);

  /* الليلي والتكبير بالقرصة */
  d.getElementById('rNight').click(); await sleep(20);
  ok(body.querySelector('style').textContent.includes('#10131c') ||
     d.getElementById('rNight').textContent.includes('نهاري'),
     'الليلي يعمل في نمط الصفحات');
  d.getElementById('rNight').click(); await sleep(20);
  const pinchEv = (type, dist) => {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    e.touches = dist ? [{ clientX: 100, clientY: 400 },
                        { clientX: 100 + dist, clientY: 400 }] : [];
    e.changedTouches = e.touches;
    body.dispatchEvent(e);
  };
  const pagesBefore = paged().pages.length;
  pinchEv('touchstart', 100); pinchEv('touchmove', 150);
  pinchEv('touchend', 0); await sleep(30);
  /* 1.71: القرصة تكبّر كلمات الصفحة نفسها بلا إعادة تصفيح */
  ok(paged().zoom === 1 && paged().fontZoom === 1.5 &&
     paged().pages.length === pagesBefore &&
     parseFloat(body.style.getPropertyValue('font-size')) !== 30,
     'القرصة كبّرت كلمات الصفحة داخلها وعدد الصفحات كما هو: ' +
     pagesBefore);
  pinchEv('touchstart', 150); pinchEv('touchmove', 100);
  pinchEv('touchend', 0); await sleep(30);

  /* الاستماع من الصفحة الحالية */
  w.HullatApp.gotoPaged(2);
  d.getElementById('rTts').click(); await sleep(120);
  ok(spoken.length > 2 && spoken.some(t => t.includes('باب الشرط')),
     'الاستماع قرأ عنوان الفصل ومتنه من الصفحة الحالية');
  d.getElementById('rTts').click();

  /* التصحيح أثناء التقليب، والحفظ يدمج الفقرة المقسّمة */
  d.getElementById('rEdit').click(); await sleep(20);
  await sleep(500);
  const para = paged().pages[paged().idx].querySelector('p');
  para.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await sleep(20);
  ok(d.getElementById('sheet').classList.contains('on'),
     'نقرة فقرة في صفحة مقلّبة فتحت التصحيح');
  d.getElementById('fixText').value = 'نص مصحّح من Hilal في باب الشرط.';
  d.getElementById('fixSave').click(); await sleep(20);
  const overrides = JSON.parse(mem['hullat.overrides'] || '{}');
  const savedHtml = Object.values(overrides)[0] || '';
  ok(savedHtml.includes('نص مصحّح من Hilal') &&
     !savedHtml.includes('data-cont') && !savedHtml.includes('wpage'),
     'النسخة المصحّحة بلا أغلفة صفحات ولا تكملة مفتّتة');
  swipe(w, body, 160); await sleep(400);
  ok(paged().idx === 3, 'التقليب يعمل بعد التصحيح');

  /* كتاب منضّد من مستورد (صناعة كتاب من نص طويل) */
  const mem2 = {}, spoken2 = [];
  const w2 = boot(mem2, spoken2), d2 = w2.document;
  d2.querySelector('[data-view="make"]').click();
  d2.getElementById('mkTitle').value = 'كتاب مستورد منضّد';
  d2.getElementById('mkText').value =
    '## الفصل الأول\n\n' + longPara.repeat(25) + '\n\n' + longPara.repeat(15) +
    '\n\n## الفصل الثاني\n\n' + longPara.repeat(25);
  d2.getElementById('mkSave').click();
  await sleep(80);
  const body2 = d2.getElementById('bookBody');
  const paged2 = w2.HullatApp.getPaged();
  ok(body2.classList.contains('paged') && paged2 && paged2.pages.length > 4,
     'المنضّد من المستورد صفحات تُقلَّب: ' +
     (paged2 && paged2.pages.length));
  ok(body2.querySelectorAll('.wpage-num').length === paged2.pages.length - 1,
     'أرقام صفحاته ظاهرة تحتها');
  swipe(w2, body2, 160); await sleep(400);
  ok(paged2.idx === 1, 'تمريرة يمينًا قلّبت صفحته التالية');

  /* كتاب مضمّن (الشمائل) كذلك */
  const mem3 = {}, spoken3 = [];
  const w3 = boot(mem3, spoken3), d3 = w3.document;
  w3.HullatApp.openBook('shamail');
  await sleep(80);
  const paged3 = w3.HullatApp.getPaged();
  ok(paged3 && paged3.pages.length > 20,
     'الكتاب المضمّن صفحات تُقلَّب: ' + (paged3 && paged3.pages.length));
  ok(d3.getElementById('bookBody').querySelector('.wpage-num'),
     'رقم صفحته ظاهر');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
