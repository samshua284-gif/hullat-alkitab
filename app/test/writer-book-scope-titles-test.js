/* اختبار 1.39: «الكتاب كله» لا يعمل عند تغيير لون عنوان الصفحة
   أو اسم الكاتب أو العنوان في الصفحة الثانية أو ما بعد الأولى
   (شكوى Hilal). السببان: تغيير عنوان الصفحة كان يمسّ الحالية
   وحدها متجاهلًا الاختيار، والنطاق كان يُصفَّر صامتًا عند
   الانتقال بين الصفحات. الآن «الكتاب كله» يشمل عنوان كل صفحة
   وعنوان الكتاب واسم الكاتب والمتن، من أي صفحة غيّرت، ويبقى
   مختارًا أثناء التنقل، و«هذه الصفحة فقط» للحالية وحدها. */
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
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true }));
  const draft = () => JSON.parse(mem['hullat.drafts'])[0];
  const set = (id, v) => { const el = d.getElementById(id); el.value = v; ev(el, 'input'); };
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'في مهجر';
  d.getElementById('wrAuthor').value = 'هلال الدرعي';
  const ed = d.getElementById('wrPage');

  /* ثلاث صفحات بعناوين ملوّنة مختلفة، «هذه الصفحة فقط» */
  const cols = ['#ff0000', '#00aa00', '#0000ff'];
  for (let i = 0; i < 3; i++) {
    if (i) d.getElementById('wrAddPage').click();
    d.getElementById('wrPageTitle').value = 'قصيدة ' + (i + 1);
    ed.innerHTML = 'نص الصفحة ' + (i + 1) + '.'; ev(ed, 'input');
    set('wrPageTitleColor', cols[i]); set('wrPageTitleSize', 20 + i * 4);
  }
  ok(draft().pages.every((p, i) => p.titleStyle.color === cols[i]),
     'ثلاث صفحات بعناوين مختلفة الألوان محفوظة');

  /* من الثانية: اختيار «الكتاب كله» يطبّق عنوانها على الكل فورًا */
  d.getElementById('wrPrev').click();
  ok(d.getElementById('wrCounter').textContent.includes('٢'), 'في الصفحة الثانية');
  d.getElementById('wrScope').value = 'book';
  ev(d.getElementById('wrScope'), 'change');
  ok(draft().pages.every(p => p.titleStyle.color === '#00aa00' && p.titleStyle.size === 24),
     'اختيار «الكتاب كله» من الثانية طبّق لون عنوانها وحجمه على الصفحات الثلاث');

  /* تغيير عنوان الصفحة والكتاب والاسم والمتن من الثانية يعمّ الكل */
  set('wrPageTitleColor', '#800080'); set('wrPageTitleSize', 32);
  set('wrTitleColor', '#123456'); set('wrTitleSize', 50);
  set('wrAuthorColor', '#654321'); set('wrAuthorSize', 28);
  set('wrColor', '#0f5e5c'); set('wrSize', 22);
  const dr = draft();
  ok(dr.pages.every(p => p.titleStyle.color === '#800080' && p.titleStyle.size === 32),
     'لون عنوان كل صفحة وحجمه تغيّرا من الثانية');
  ok(dr.titleStyle.color === '#123456' && dr.titleStyle.size === 50 &&
     dr.authorStyle.color === '#654321' && dr.authorStyle.size === 28,
     'لون عنوان الكتاب وحجمه ولون اسم الكاتب وحجمه محفوظة');
  ok(dr.pages.every(p => p.style.color === '#0f5e5c' && p.style.size === 22),
     'لون المتن وحجمه على الصفحات الثلاث');

  /* النطاق يبقى «الكتاب كله» بعد الانتقال للثالثة، والتغيير يعمّ */
  d.getElementById('wrNext').click();
  ok(d.getElementById('wrScope').value === 'book',
     'النطاق باقٍ «الكتاب كله» في الثالثة لا يُصفَّر صامتًا');
  set('wrPageTitleColor', '#c9a227');
  ok(draft().pages.every(p => p.titleStyle.color === '#c9a227'),
     'تغيير عنوان الثالثة عمّ عناوين الكتاب كله');

  /* التنضيد وPDF: العناوين والغلاف بالألوان الموحدة */
  const book = w.HullatWriter.draftToBook();
  ok(book.chapters.length === 3 &&
     book.chapters.every(c => c.titleStyle.color === '#c9a227' && c.titleStyle.size === 32) &&
     book.titleStyle.color === '#123456' && book.authorStyle.color === '#654321',
     'التنضيد: فصول بعناوين موحدة وغلاف بلوني العنوان والاسم');
  d.getElementById('wrPdf').click();
  await sleep(30);
  const printed = mem.__printed || '';
  ok((printed.match(/--ptc:#c9a227/g) || []).length >= 3 &&
     printed.includes('--wtc:#123456') && printed.includes('--wac:#654321'),
     'PDF: عناوين الصفحات الثلاث وعنوان الكتاب واسم الكاتب بألوانها');

  /* «هذه الصفحة فقط» يعود للحالية وحدها */
  d.getElementById('wrPrev').click(); d.getElementById('wrPrev').click();
  d.getElementById('wrScope').value = 'page';
  ev(d.getElementById('wrScope'), 'change');
  set('wrPageTitleColor', '#111111');
  const pgs = draft().pages;
  ok(pgs[0].titleStyle.color === '#111111' &&
     pgs[1].titleStyle.color === '#c9a227' && pgs[2].titleStyle.color === '#c9a227',
     '«هذه الصفحة فقط» مسّ عنوان الأولى وحدها');

  /* إعادة الفتح: كل شيء باقٍ، والافتراضي «هذه الصفحة فقط» */
  const w2 = boot(mem), d2 = w2.document;
  d2.querySelector('[data-view="write"]').click();
  d2.querySelector('#draftsBox .result').click();
  ok(d2.getElementById('wrScope').value === 'page',
     'عند فتح المسودة الافتراضي «هذه الصفحة فقط»');
  ok(d2.getElementById('wrTitleColor').value === '#123456' &&
     d2.getElementById('wrAuthorColor').value === '#654321' &&
     d2.getElementById('wrPageTitleColor').value === '#111111',
     'بعد إعادة الفتح ألوان العنوان والاسم وعنوان الصفحة باقية');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
