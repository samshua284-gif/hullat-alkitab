/* اختبار 1.17: كتاب الكاتب ككتاب حقيقي — صفحات تُقلَّب بتمرير
   الإصبع يمينًا/يسارًا بسلاسة قارئ المستورد ورقم الصفحة تحتها،
   بلا عنوان تلقائي «الصفحة ١»، ولون وحجم مستقلان لعنوان الصفحة
   وعنوان الكتاب واسم الكاتب وافتراضيهما مظهرهما الحالي */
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
    ttsStop: () => {},
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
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
const setVal = (w, d, id, v) => {
  const el = d.getElementById(id);
  el.value = v;
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
};

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();

  // الافتراضي يطابق الحالي: لا يتغير مظهر كتابه حتى يغيّر بنفسه
  ok(d.getElementById('wrTitleColor').value === '#8a5a2b' &&
     d.getElementById('wrTitleSize').value === '42',
     'افتراضي عنوان الكتاب لونه وحجمه الحاليان');
  ok(d.getElementById('wrAuthorColor').value === '#8a6d4a' &&
     d.getElementById('wrAuthorSize').value === '23',
     'افتراضي اسم الكاتب لونه وحجمه الحاليان');

  // ثلاثة ألوان وأحجام مختلفة: كتاب وكاتب وعنوان صفحة
  d.getElementById('wrTitle').value = 'كتابي';
  d.getElementById('wrAuthor').value = 'هلال';
  setVal(w, d, 'wrTitleColor', '#123abc');
  setVal(w, d, 'wrTitleSize', '50');
  setVal(w, d, 'wrAuthorColor', '#a11234');
  setVal(w, d, 'wrAuthorSize', '30');
  ok(d.getElementById('wrTitle').style.color === 'rgb(18, 58, 188)',
     'المحرر: معاينة لون عنوان الكتاب فورًا');

  const ed = d.getElementById('wrPage');
  // الأولى بلا عنوان: تبدأ بمحتواها مباشرة
  ed.innerHTML = 'محتوى الصفحة الأولى بلا عنوان تلقائي فوقه.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('wrAddPage').click();
  d.getElementById('wrPageTitle').value = 'الصلاة على خير الخلق';
  setVal(w, d, 'wrPageTitleColor', '#0a7a3d');
  setVal(w, d, 'wrPageTitleSize', '36');
  ed.innerHTML = 'تحسين الكتابة في هذا الكتاب بخط وألوان جميلة.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700); // الحفظ التلقائي

  // PDF: بلا «الصفحة ١»، والعناوين الثلاثة بألوانها وأحجامها
  d.getElementById('wrPdfEnd').click(); await sleep(60);
  const pdf = mem.__printed || '';
  ok(!pdf.includes('الصفحة ١') && !pdf.includes('الصفحة 1'),
     'PDF: لا عنوان تلقائي «الصفحة ١» في الصفحة ولا الفهرس');
  ok(pdf.includes('class="wtitle"') && pdf.includes('--wtc:#123abc') && pdf.includes('--wts:50px'),
     'PDF: عنوان الكتاب بلونه وحجمه المستقلين');
  ok(pdf.includes('wauthor') && pdf.includes('--wac:#a11234') && pdf.includes('--was:30px'),
     'PDF: اسم الكاتب بلونه وحجمه المستقلين');
  ok(pdf.includes('h2 class="ch ptitle"') && pdf.includes('--ptc:#0a7a3d') && pdf.includes('--pts:36px'),
     'PDF: عنوان الصفحة بلونه وحجمه المستقلين');
  ok(pdf.includes('toc-ptitle') && pdf.includes('الصلاة على خير الخلق'),
     'PDF: الفهرس بعنوان الصفحة الذي كتبه وبلونه وحجمه');

  // التنضيد والقراءة: صفحات ككتاب تُقلَّب بالتمرير ورقمها تحتها
  d.getElementById('wrTypesetEnd').click(); await sleep(60);
  const body = d.getElementById('bookBody');
  ok(body.classList.contains('paged'), 'القارئ: كتاب الكاتب بنمط الصفحات لا تمرير عمودي');
  const pages = d.querySelectorAll('#bookBody .wpage');
  ok(pages.length === 4, 'الصفحات: غلاف وفهرس وصفحتاه = ' + pages.length);
  const nums = Array.from(d.querySelectorAll('#bookBody .wpage-num')).map(e => e.textContent);
  ok(nums.join(',') === '١,٢', 'رقم الصفحة تحت كل صفحة كتبها: ' + nums.join(','));
  ok(!Array.from(d.querySelectorAll('#bookBody h2.ch'))
      .some(h => h.textContent.replace(/✦/g, '').trim() === 'الصفحة ١'),
     'القارئ: لا «الصفحة ١» فوق محتواه');
  const h1 = d.querySelector('#bookBody .cover h1.wtitle');
  ok(h1 && h1.style.getPropertyValue('--wtc') === '#123abc' &&
     h1.style.getPropertyValue('--wts') === '50px',
     'الغلاف في القارئ: عنوان الكتاب بلونه وحجمه');
  const author = d.querySelector('#bookBody .cover .author.wauthor');
  ok(author && author.style.getPropertyValue('--wac') === '#a11234' &&
     author.style.getPropertyValue('--was') === '30px',
     'الغلاف في القارئ: اسم الكاتب بلونه وحجمه');
  const readerCSS = d.querySelector('#bookBody style').textContent;
  ok(readerCSS.includes('.cover h1.wtitle{color:var(--wtc) !important;font-size:var(--wts) !important}'),
     'القارئ لا يستبدل لون عنوان الكتاب وحجمه بلون القالب');

  const paged = () => w.HullatApp.getPaged();
  ok(paged() && paged().idx === 0 && pages[0].classList.contains('cur'),
     'يفتح عند الغلاف');
  // إزاحة حية تتبع الإصبع والمجاورة تنزلق معها
  clock += 1000;
  touch(w, body, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  clock += 40;
  touch(w, body, 'touchmove', [{ clientX: 280, clientY: 400 }]);
  ok(pages[0].style.transform.includes('translateX(80px)') &&
     pages[1].classList.contains('neighbor') &&
     pages[1].style.transform.includes('translateX(-310px)'),
     'الصفحة تتبع الإصبع والمجاورة تنزلق معها: ' + pages[0].style.transform);
  clock += 40;
  touch(w, body, 'touchmove', [{ clientX: 340, clientY: 400 }]);
  clock += 40;
  touch(w, body, 'touchend', [{ clientX: 340, clientY: 400 }]);
  await sleep(420);
  ok(paged().idx === 1, 'يمينًا قلّب للفهرس');
  await swipe(w, body, 140);
  ok(paged().idx === 2 && pages[2].textContent.includes('محتوى الصفحة الأولى'),
     'يمينًا قلّب لصفحته الأولى بمحتواها');
  await swipe(w, body, 140);
  ok(paged().idx === 3 && pages[3].textContent.includes('الصلاة على خير الخلق'),
     'يمينًا قلّب لصفحته الثانية بعنوانها');
  await swipe(w, body, 140);
  ok(paged().idx === 0, 'بعد الأخيرة لفّ للغلاف دورة كاملة');
  await swipe(w, body, -140);
  ok(paged().idx === 3, 'يسارًا قبل الأولى لفّ للأخيرة');
  await swipe(w, body, -40);
  ok(paged().idx === 3, 'تمريرة قصيرة رجعت ولم تقلّب');

  // الحفظ مع المسودة: إعادة فتحها تعيد الاختيارات الثلاثة
  d.getElementById('rBack').click(); await sleep(30);
  d.querySelector('[data-view="write"]').click();
  const draftCard = d.querySelector('#draftsBox .result');
  draftCard.click(); await sleep(30);
  ok(d.getElementById('wrTitleColor').value === '#123abc' &&
     d.getElementById('wrTitleSize').value === '50' &&
     d.getElementById('wrAuthorColor').value === '#a11234' &&
     d.getElementById('wrAuthorSize').value === '30',
     'المسودة المحفوظة: لونا العنوان والكاتب وحجماهما كما اختارهما');
  d.getElementById('wrNext').click(); await sleep(30);
  ok(d.getElementById('wrPageTitleColor').value === '#0a7a3d' &&
     d.getElementById('wrPageTitleSize').value === '36',
     'المسودة المحفوظة: لون عنوان الصفحة الثانية وحجمه مستقلان');

  // كتاب بلا اختيارات عناوين: مظهره الحالي لا يتغير
  const E = w.HullatEngine;
  const plain = E.renderBookHTML(
    { writer: true, title: 'قديم', author: 'كاتب', kicker: 'من تأليف الكاتب', note: '',
      chapters: [{ title: '', blocks: [{ type: 'p', text: 'نص.' }],
        style: { font: 'serif', size: 20, color: '#3d2a17', bg: '#fbf3df' } }] }, 'desert');
  ok(!plain.includes('class="wtitle"') && !plain.includes('الصفحة ١'),
     'كتاب كاتب قديم بلا اختيارات: لا لون مفروض ولا عنوان تلقائي');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
