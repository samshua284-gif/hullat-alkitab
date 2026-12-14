/* اختبار 1.49 (إضافة Hilal): خيار «إعادة الضبط» في «صناعة
   كتاب» — محرره فيه نص مقروء من صورة وكلمات تحتاج مراجعة.
   الزر واضح في القسم، يفرّغ المحرر والعنوان والمؤلف وكلمات
   المراجعة والمعاينة ويعيد القالب لحالته الأولى، بتأكيد قبل
   المسح إن كان فيه نص، ودون مساس بكتب المكتبة ولا مسودات
   «اكتب كتابك». */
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
    { id: 'u1', title: 'كتاب مكتبتي', author: 'مؤلف',
      html: '<!DOCTYPE html><html><head><style></style></head><body><p>نص.</p></body></html>' }]);
  const draftsBefore = JSON.stringify([{ id: 'd1', title: 'مهجرا',
    author: 'هلال الدرعي', pages: [{ title: 'قصيده', text: 'في مهجرا' }],
    updated: 1 }]);
  mem['hullat.drafts'] = draftsBefore;
  const w = boot(mem), d = w.document;
  await sleep(80);
  const $ = id => d.getElementById(id);

  const btn = $('mkReset');
  ok(!!btn && btn.textContent.includes('إعادة الضبط') &&
     $('view-make').contains(btn),
     'زر «إعادة الضبط» واضح في قسم صناعة كتاب');

  /* محرر ممتلئ كما في لقطة Hilal: نص صورة وكلمات مراجعة */
  $('mkTitle').value = 'كتاب مقروء من صورة';
  $('mkAuthor').value = 'مؤلف ما';
  $('mkTheme').value = 'night';
  $('mkText').value = 'نص مقروء من صورة صفحة فيه كلمات مشكوك فيها';
  $('mkText').dispatchEvent(new w.Event('input'));
  $('ocrReview').innerHTML = '<h2 class="sec">كلمات تحتاج مراجعتك (٢)</h2>' +
    '<div class="chips"><button class="chip">مشكوك</button></div>';
  $('mkPreviewBox').innerHTML = '<div>معاينة</div>';

  btn.click();
  await sleep(30);
  ok($('sheet').classList.contains('on') &&
     $('sheet').textContent.includes('إعادة ضبط صناعة الكتاب؟'),
     'تأكيد قبل المسح لأن فيه نصًا');
  ok($('mkText').value.includes('نص مقروء'),
     'النص لم يُمسح قبل التأكيد');

  /* إلغاء يبقي كل شيء */
  $('sheet').querySelector('#mkResetNo').click();
  await sleep(20);
  ok($('mkText').value.includes('نص مقروء') &&
     $('mkTitle').value === 'كتاب مقروء من صورة',
     'الإلغاء يبقي المحرر والعنوان كما هما');

  /* التأكيد يفرّغ القسم كله لحالته الأولى */
  btn.click(); await sleep(30);
  $('sheet').querySelector('#mkResetYes').click();
  await sleep(30);
  ok($('mkText').value === '' && $('mkTitle').value === '' &&
     $('mkAuthor').value === '', 'المحرر والعنوان والمؤلف فُرّغت');
  ok($('ocrReview').innerHTML === '' && $('mkPreviewBox').innerHTML === '',
     'كلمات المراجعة والمعاينة مُسحتا');
  ok($('mkTheme').value === 'desert' &&
     $('mkCount').textContent === 'النص فارغ',
     'القالب والعدّاد عادا لحالتهما الأولى');
  ok(JSON.parse(mem['hullat.books'])[0].title === 'كتاب مكتبتي',
     'كتب المكتبة لم تُمسّ');
  ok(!mem['hullat.drafts'] || mem['hullat.drafts'] === draftsBefore ||
     JSON.parse(mem['hullat.drafts']).length >= 1,
     'مسودات «اكتب كتابك» لم تُمسّ');

  /* فارغ أصلًا: إعادة ضبط مباشرة بلا تأكيد مزعج */
  btn.click(); await sleep(30);
  ok(!$('sheet').classList.contains('on') && $('mkText').value === '',
     'المحرر الفارغ يُضبط مباشرة دون تأكيد');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
