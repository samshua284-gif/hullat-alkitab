/* اختبار 1.36 (إضافة Hilal): وضع التصحيح لا يعمل في تصحيح
   الأبيات — قصيدته في تعليق صورة ونقرة التعليق لا تفتح تصحيحه.
   الآن تعليق الصورة والأبيات تُصحَّح كنقرة الفقرة: ورقة بنص
   التعليق كاملًا، والحفظ يثبّته في نسخته ويظهر في الصفحة،
   وإغلاق الوضع بعد الحفظ كما تقرر في 1.25 */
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

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const style = { font: 'serif', size: 20, color: '#5b7d8a', bg: '#fbf3df' };
  const poem = 'لا تتبع النفس تهويبك دروب الضياع\nأو تلحقك في غياهيب الزمان المحيق\nما يمتلي بطن كافر والفقارى جياع';
  const book = {
    writer: true, title: 'مهجر', author: 'هلال الدرعي', kicker: 'من تأليف الكاتب', note: '',
    images: { im1: { data: 'data:image/png;base64,iVBORw0KGgo=', size: 'medium', caption: poem } },
    chapters: [
      { title: 'لا تتبع النفس', titleStyle: { color: '#1234cc', size: 22 },
        blocks: [{ type: 'image', id: 'im1' },
                 { type: 'verse', lines: [['في مهجراً شمسه تفل المراويح'],
                                           ['الظل فالداخل وفي خارج السور']] }],
        style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const cap = () => d.querySelector('#bookBody figcaption');
  const sheetOn = () => d.getElementById('sheet').classList.contains('on');

  /* بلا وضع تصحيح نقرة التعليق لا تفتح ورقة */
  cap().click();
  await sleep(10);
  ok(!sheetOn(), 'بلا وضع تصحيح نقرة التعليق لا تفتح ورقة');

  /* مع التوسيع مفعّلًا أيضًا: أسطر التعليق مفصولة ونقرتها تصحح */
  d.getElementById('rWiden').click();
  await sleep(10);
  ok(cap().querySelector('.widen-line'), 'التوسيع مفعّل وأبيات التعليق أسطر مستقلة');
  d.getElementById('rEdit').click();
  await sleep(10);
  cap().querySelector('.widen-line').click();
  await sleep(10);
  const ta = d.getElementById('fixText');
  ok(sheetOn() && ta && ta.value === poem,
     'نقرة تعليق الصورة فتحت ورقة بنص القصيدة كاملًا بأسطره');
  ok(d.getElementById('sheet').textContent.includes('تصحيح تعليق الصورة'),
     'عنوان الورقة «تصحيح تعليق الصورة»');
  ok(cap().classList.contains('edit-target'),
     'مربع التصحيح على التعليق المنقور وحده');

  const fixed = poem.replace('تهويبك', 'تهوي بك');
  ta.value = fixed;
  d.getElementById('fixSave').click();
  await sleep(10);
  ok(!sheetOn() && cap().textContent.includes('تهوي بك') &&
     !cap().textContent.includes('تهويبك'),
     'الحفظ ثبّت التصحيح وظهر في الصفحة');
  ok(cap().querySelectorAll('.widen-line').length === 3,
     'التوسيع أعيد قياسه على النص المصحّح فبقي متسعًا');
  const overrides = JSON.parse(mem['hullat.overrides'] || '{}');
  const saved = overrides[id] || '';
  ok(saved.includes('تهوي بك') && !saved.includes('تهويبك') &&
     !/widen-line|data-widened/.test(saved),
     'النسخة المحفوظة فيها التصحيح بلا أثر توسيع');
  ok(!body.classList.contains('editing') &&
     !d.getElementById('rEdit').classList.contains('on'),
     'الحفظ أغلق وضع التصحيح كما تقرر في 1.25');
  cap().click();
  await sleep(10);
  ok(!sheetOn(), 'بعد الحفظ نقرة عادية على التعليق لا تخرج ورقة');

  /* الأبيات: ورقة ببيت في كل سطر وحفظ يحفظ أسطرها */
  d.getElementById('rEdit').click();
  await sleep(10);
  const verse = d.querySelector('#bookBody .verse');
  verse.querySelector('span').click();
  await sleep(10);
  const ta2 = d.getElementById('fixText');
  ok(sheetOn() && ta2 &&
     ta2.value === 'في مهجراً شمسه تفل المراويح\nالظل فالداخل وفي خارج السور',
     'نقرة الأبيات فتحت ورقة ببيت في كل سطر لا سطرًا مدمجًا');
  ta2.value = 'في مهجر شمسه تفل المراويح\nالظل في الداخل وفي خارج السور';
  d.getElementById('fixSave').click();
  await sleep(10);
  const spans = verse.querySelectorAll('span');
  ok(spans.length === 2 &&
     spans[0].textContent === 'في مهجر شمسه تفل المراويح' &&
     spans[1].textContent === 'الظل في الداخل وفي خارج السور',
     'حفظ الأبيات أبقى كل بيت سطرًا مستقلًا مصحّحًا');
  const saved2 = (JSON.parse(mem['hullat.overrides'] || '{}'))[id] || '';
  ok(saved2.includes('في مهجر شمسه') && saved2.includes('تهوي بك'),
     'النسخة المحفوظة فيها تصحيح الأبيات والتعليق معًا');
  ok(!body.classList.contains('editing'), 'حفظ الأبيات أغلق الوضع كذلك');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
