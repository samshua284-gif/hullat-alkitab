/* اختبار 1.37: ميزة تطبيق الألوان وحجم الخط على الكتاب كله
   لا تعمل (لقطة Hilal خيار «الكتاب كله (اختيار صريح)»): كان
   الاختيار وحده لا يفعل شيئًا حتى يغيّر لونًا أو حجمًا بعده.
   الآن اختيار «الكتاب كله» يطبّق نمط الصفحة الحالية على كل
   الصفحات فورًا، والتغيير بعده يطبّق عليها كلها كذلك، في
   المحرر والتنضيد وPDF والحفظ؛ و«هذه الصفحة فقط» افتراضي.
   و«توسيع النص» حُذف كليًا بأمره: لا زر في شريط القارئ */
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
  const pages = () => JSON.parse(mem['hullat.drafts'])[0].pages;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'كتاب الألوان';
  const ed = d.getElementById('wrPage');
  ok(d.getElementById('wrScope').value === 'page',
     'الافتراضي: هذه الصفحة فقط');

  /* الأولى حمراء ٣٠، الثانية زرقاء ١٦ — كلٌّ مستقلة */
  ed.innerHTML = 'صفحة حمراء كبيرة.'; ev(ed, 'input');
  d.getElementById('wrColor').value = '#ff0000';
  d.getElementById('wrSize').value = 30;
  ev(d.getElementById('wrColor'), 'input');
  d.getElementById('wrAddPage').click();
  ed.innerHTML = 'صفحة زرقاء صغيرة.'; ev(ed, 'input');
  d.getElementById('wrColor').value = '#0000ff';
  d.getElementById('wrSize').value = 16;
  ev(d.getElementById('wrColor'), 'input');
  ok(pages()[0].style.color === '#ff0000' && pages()[0].style.size === 30 &&
     pages()[1].style.color === '#0000ff' && pages()[1].style.size === 16,
     'صفحتان بلونين وحجمين مختلفين محفوظتين');

  /* اختيار «الكتاب كله» وحده يطبّق نمط الحالية (زرقاء ١٦) فورًا */
  d.getElementById('wrScope').value = 'book';
  ev(d.getElementById('wrScope'), 'change');
  ok(pages().every(p => p.style.color === '#0000ff' && p.style.size === 16),
     'اختيار «الكتاب كله» طبّق لون الحالية وحجمها على الصفحتين فورًا');

  /* تغيير اللون والحجم والخلفية بعده يطبّق على الكل */
  d.getElementById('wrColor').value = '#008000';
  d.getElementById('wrBg').value = '#e8f5e9';
  d.getElementById('wrSize').value = 24;
  ev(d.getElementById('wrColor'), 'input');
  ok(pages().every(p => p.style.color === '#008000' && p.style.size === 24 &&
     p.style.bg === '#e8f5e9'),
     'تغيير اللون والحجم والخلفية بعد الاختيار طبّق على الصفحتين');
  ok(JSON.parse(mem['hullat.drafts'])[0].style.color === '#008000',
     'نمط الكتاب نفسه حُفظ بالأخضر');

  /* المحرر: الأولى صارت خضراء ٢٤، والافتراضي يعود للصفحة فقط */
  d.getElementById('wrPrev').click();
  ok(ed.style.color === 'rgb(0, 128, 0)' && ed.style.fontSize === '24px',
     'الأولى في المحرر خضراء بحجم ٢٤');
  ok(d.getElementById('wrScope').value === 'book',
     'النطاق باقٍ «الكتاب كله» عند الانتقال (1.39)');
  d.getElementById('wrScope').value = 'page';
  ev(d.getElementById('wrScope'), 'change');
  d.getElementById('wrColor').value = '#800080';
  ev(d.getElementById('wrColor'), 'input');
  ok(pages()[0].style.color === '#800080' && pages()[1].style.color === '#008000',
     'تغيير «هذه الصفحة فقط» يمسّ الحالية وحدها');

  /* إعادة «الكتاب كله» من الأولى تطبّق بنفسجيتها على الثانية */
  d.getElementById('wrScope').value = 'book';
  ev(d.getElementById('wrScope'), 'change');
  ok(pages().every(p => p.style.color === '#800080' && p.style.size === 24),
     'إعادة اختيار «الكتاب كله» طبّقت لون الأولى على الكتاب كله');

  /* التنضيد: كل فصل بلون الكتاب وحجمه */
  const book = w.HullatWriter.draftToBook();
  ok(book.chapters.length === 2 &&
     book.chapters.every(c => c.style.color === '#800080' && c.style.size === 24),
     'التنضيد: الفصلان بلون الكتاب كله وحجمه');
  d.getElementById('wrTypeset').click();
  await sleep(30);
  const secs = d.querySelectorAll('#bookBody section.writer-chapter');
  ok(secs.length === 2 &&
     Array.prototype.every.call(secs, s =>
       (s.getAttribute('style') || '').includes('--wpc:#800080')),
     'القارئ: الصفحتان بلون الكتاب كله');

  /* لا زر توسيع في الشريط، ولا أثر له في الإعدادات المحفوظة */
  ok(!d.getElementById('rWiden') &&
     !d.getElementById('rbar').textContent.includes('توسيع النص'),
     'لا زر «توسيع النص» في شريط القارئ');
  ok(!w.HullatApp.applyWidenText && !w.HullatApp.toggleWidenText,
     'منطق التوسيع محذوف من التطبيق');

  /* PDF: الصفحتان بلون الكتاب كله */
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrPdf').click();
  await sleep(30);
  const printed = mem.__printed || '';
  ok((printed.match(/--wpc:#800080/g) || []).length >= 2,
     'PDF: الصفحتان بلون الكتاب كله');

  /* الحفظ بعد إعادة الفتح: النمط باقٍ */
  const w2 = boot(mem), d2 = w2.document;
  d2.querySelector('[data-view="write"]').click();
  d2.querySelector('#draftsBox .result').click();
  ok(d2.getElementById('wrPage').style.color === 'rgb(128, 0, 128)' &&
     d2.getElementById('wrPage').style.fontSize === '24px',
     'بعد إعادة الفتح النمط المطبّق على الكتاب كله باقٍ');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
