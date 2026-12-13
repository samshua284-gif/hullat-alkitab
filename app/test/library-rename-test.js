/* اختبار 1.21: خيار «✏️ تغيير الاسم» في قائمة خيارات كل كتاب
   بالمكتبة (مستورد PDF ومنضّد وكتاب كاتب ومدمج) — حقل فيه الاسم
   الحالي، والحفظ يثبّت الاسم فورًا في البطاقة و«أكمل قراءتك»
   والقارئ ويبقى بعد إعادة فتح التطبيق، ومسودة الكاتب لا تُمسّ،
   واسم فارغ لا يُحفظ. */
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
  mem['hullat.books'] = JSON.stringify([
    { id: 'u1', kind: 'pdf', title: 'reskha', author: 'كتاب مستورد', pages: 63 },
    { id: 'u2', title: 'كتاب منضد', author: 'مؤلف',
      html: '<!DOCTYPE html><html><head><style></style></head><body><p>نص الكتاب.</p></body></html>' }
  ]);
  mem['hullat.progress'] = JSON.stringify({ u1: { ratio: 0.5, ts: Date.now() } });
  let w = boot(mem), d = w.document;
  const card = (doc, txt) => [...doc.querySelectorAll('#libGrid .book')]
    .find(b => b.textContent.includes(txt));
  async function rename(doc, win, from, to) {
    card(doc, from).querySelector('.menubtn').click(); await sleep(20);
    const item = doc.querySelector('#sheet .item[data-act="rename"]');
    ok(!!item && item.textContent.includes('تغيير الاسم'), 'خيار «تغيير الاسم» في قائمة «' + from + '»');
    item.click(); await sleep(20);
    const inp = doc.getElementById('renameInput');
    ok(inp && inp.value === from, 'الحقل فيه الاسم الحالي «' + from + '»');
    inp.value = to;
    doc.getElementById('renameSave').click(); await sleep(20);
  }

  /* مستورد PDF كما في لقطة Hilal: reskha */
  ok(d.getElementById('continueBox').textContent.includes('reskha'), '«أكمل قراءتك» بالاسم القديم قبل التغيير');
  await rename(d, w, 'reskha', 'رسالة من غريق');
  ok(!!card(d, 'رسالة من غريق') && !card(d, 'reskha'), 'البطاقة بالاسم الجديد فورًا');
  ok(d.getElementById('continueBox').textContent.includes('رسالة من غريق'),
     '«أكمل قراءتك» بالاسم الجديد');
  ok(JSON.parse(mem['hullat.books'])[0].title === 'رسالة من غريق' &&
     JSON.parse(mem['hullat.customTitles']).u1 === 'رسالة من غريق',
     'الاسم محفوظ في ذاكرة التطبيق');

  /* اسم فارغ لا يُحفظ */
  card(d, 'رسالة من غريق').querySelector('.menubtn').click(); await sleep(20);
  d.querySelector('#sheet .item[data-act="rename"]').click(); await sleep(20);
  d.getElementById('renameInput').value = '   ';
  d.getElementById('renameSave').click(); await sleep(20);
  ok(d.getElementById('sheet').classList.contains('on') &&
     !!card(d, 'رسالة من غريق'), 'اسم فارغ: لا يُحفظ والورقة باقية');
  d.getElementById('renameCancel').click(); await sleep(20);

  /* كتاب منضّد: الاسم الجديد في قارئه */
  await rename(d, w, 'كتاب منضد', 'كتابي المنضّد');
  card(d, 'كتابي المنضّد').click(); await sleep(60);
  ok(d.getElementById('rTitle').textContent === 'كتابي المنضّد', 'عنوان القارئ بالاسم الجديد');
  d.getElementById('rBack').click(); await sleep(20);

  /* كتاب مدمج أيضًا */
  await rename(d, w, 'مقامات بديع الزمان الهمذاني', 'المقامات');
  ok(!!card(d, 'المقامات'), 'بطاقة الكتاب المدمج بالاسم الجديد');

  /* كتاب الكاتب: تغيير اسمه في المكتبة لا يمسّ مسودته */
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'عروس الشرق';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'محتوى الصفحة الأولى.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700);
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  d.getElementById('rBack').click(); await sleep(30);
  d.querySelector('[data-view="home"]').click(); await sleep(20);
  await rename(d, w, 'عروس الشرق', 'عروس الشرق — نسخة المكتبة');
  ok(!!card(d, 'نسخة المكتبة'), 'بطاقة كتاب الكاتب بالاسم الجديد');
  const drafts = JSON.parse(mem['hullat.drafts']);
  ok(drafts[0].title === 'عروس الشرق', 'مسودة الكاتب لم تُمسّ');
  d.querySelector('[data-view="write"]').click(); await sleep(20);
  ok(d.querySelector('#draftsBox').textContent.includes('عروس الشرق') &&
     !d.querySelector('#draftsBox').textContent.includes('نسخة المكتبة'),
     'قائمة المسودات باسم المسودة الأصلي');

  /* يبقى بعد إغلاق التطبيق وفتحه */
  w = boot(mem); d = w.document;
  ok(!!card(d, 'رسالة من غريق') && !!card(d, 'كتابي المنضّد') &&
     !!card(d, 'المقامات') && !!card(d, 'نسخة المكتبة'),
     'كل الأسماء الجديدة باقية بعد إعادة الفتح');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
