/* اختبار محرر «اكتب كتابك»: 3 صفحات، خط ولون مختلفان، حفظ وإغلاق وفتح وتصدير */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mem = {};

function boot() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'طُبع'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  let w = boot(), d = w.document;
  d.querySelector('[data-view="write"]').click();
  ok(d.getElementById('view-write').classList.contains('on'), 'تبويب اكتب كتابك يفتح');
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'ديوان الرمل';
  d.getElementById('wrAuthor').value = 'هلال';
  d.getElementById('wrPageTitle').value = 'المقدمة';
  d.getElementById('wrPage').innerHTML = 'هذه صفحتي الأولى أكتبها بنفسي.';
  d.getElementById('wrPage').dispatchEvent(new w.Event('input'));
  d.getElementById('wrAddPage').click();
  d.getElementById('wrPageTitle').value = 'قصيدة الليل';
  d.getElementById('wrPage').innerHTML = 'في سرمد الليل تنهشني الذياب ❁ ولا حل صبحي كنها شمسي تغيب';
  // خط ولون مختلفان لهذه الصفحة فقط
  d.getElementById('wrScope').value = 'page';
  d.getElementById('wrFont').value = "'Traditional Arabic',serif";
  d.getElementById('wrColor').value = '#7a1f1f';
  d.getElementById('wrBg').value = '#fdf8ec';
  d.getElementById('wrColor').dispatchEvent(new w.Event('input'));
  d.getElementById('wrAddPage').click();
  d.getElementById('wrPage').innerHTML = 'صفحة ثالثة أخيرة.';
  d.getElementById('wrPage').dispatchEvent(new w.Event('input'));
  await sleep(700); // الحفظ التلقائي
  ok(d.getElementById('wrCounter').textContent.includes('٣'), 'عدّاد الصفحات عند الثالثة: ' + d.getElementById('wrCounter').textContent);
  d.getElementById('wrPrev').click();
  ok(d.getElementById('wrPageTitle').value === 'قصيدة الليل', 'التنقل السابق يعرض الصفحة الثانية');
  ok(d.getElementById('wrPage').style.color === 'rgb(122, 31, 31)', 'لون الصفحة الخاصة مطبق');

  const saved = JSON.parse(mem['hullat.drafts']);
  ok(saved.length === 1 && saved[0].pages.length === 3, 'المسودة محفوظة تلقائيًا بثلاث صفحات');
  ok(saved[0].pages[1].style && saved[0].pages[1].style.color === '#7a1f1f', 'نمط الصفحة الثانية محفوظ');

  // إغلاق التطبيق وفتحه: بيئة جديدة بنفس الذاكرة
  w = boot(); d = w.document;
  d.querySelector('[data-view="write"]').click();
  const card = d.querySelector('#draftsBox .result');
  ok(!!card && card.textContent.includes('ديوان الرمل'), 'المسودة تظهر بعد إعادة الفتح');
  card.click();
  ok(d.getElementById('wrTitle').value === 'ديوان الرمل', 'العنوان مستعاد');
  ok(d.getElementById('wrPage').textContent.includes('صفحتي الأولى'), 'نص الصفحة الأولى مستعاد');

  // تنضيد وتصدير PDF وإضافة للمكتبة
  const book = w.HullatWriter.draftToBook();
  ok(book.chapters.length === 3 && book.chapters[1].title === 'قصيدة الليل', 'التنضيد: 3 فصول بعناوين الصفحات');
  ok(book.chapters[1].blocks[0].type === 'verse', 'بيت الشعر كُشف في صفحة الكاتب');
  d.getElementById('wrPdf').click();
  await sleep(50);
  ok(mem.__printed && mem.__printed.includes('ديوان الرمل') && mem.__printed.includes('الفهرس'), 'تصدير PDF أرسل الكتاب المنضّد للطباعة');
  d.getElementById('wrToLibrary').click();
  const books = JSON.parse(mem['hullat.books'] || '[]');
  ok(books.length === 1 && books[0].title === 'ديوان الرمل', 'أُضيف إلى مكتبتي');

  console.log(fail ? '\n' + fail + ' FAILURES' : '\nALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
