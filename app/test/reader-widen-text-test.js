/* اختبار 1.36: «توسيع النص» في الشريط العلوي — صفحة قصيدة كاللقطة
   بحجم الخط الطبيعي وفراغ حواف كبير: التفعيل يكبّر الخط ويمدّد
   الأبيات حتى تتسع لعرض الصفحة بلا كسر بيت ولا فيض، ويُحفظ
   الاختيار، والإطفاء يعيد الحجم الطبيعي، وPDF يبقى طبيعيًا */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dim = (el, prop, v) =>
  Object.defineProperty(el, prop, { value: v, configurable: true });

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
  /* قياس نقي: بيت عرضه الطبيعي ٢١٠ في صفحة متاحها ٣٥٠ */
  const mem = {};
  let w = boot(mem), d = w.document;
  const scale = w.HullatApp.computeWidenScale;
  ok(Math.abs(scale(210, 350) - 1.45) < 1e-9,
     'قياس: بيت ٢١٠/٣٥٠ (٦٠٪ من العرض، فراغ حواف ١٤٠) يُكبَّر خطه للسقف ١٤٥٪');
  ok(210 * scale(210, 350) <= 350 * 0.97 + 1e-9,
     'قياس: البيت المكبّر لا يفيض عن ٩٧٪ من العرض، وباقي الفراغ توزّعه المحاذاة المبررة');
  ok(Math.abs(scale(300, 350) - 350 * 0.97 / 300) < 1e-9,
     'قياس: بيت ٣٠٠/٣٥٠ يُكبَّر بقياسه تمامًا حتى ٩٧٪ من العرض');
  ok(scale(500, 350) === 0.8,
     'قياس: بيت أطول من الصفحة يُصغَّر بسقف ٨٠٪ فيبقى سطرًا واحدًا لا ينكسر');

  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/widen-text \.verse span\.widen-fill[^}]*text-align-last:justify/.test(css) &&
     !/widen-text[^}]*letter-spacing/.test(css),
     'التمديد بمحاذاة مبررة بين الكلمات لا بتباعد حروف يقطع وصل العربية');

  const style = { font: 'serif', size: 20, color: '#5b7d8a', bg: '#fbf3df' };
  const poem = [
    'لا تتبع النفس تهويبك دروب الضياع',
    'أو تلحقك في غياهيب الزمان المحيق',
    'ومن ياخذ الناس عبره والليالي متاع',
    'ما يمتلي بطن كافر والفقارى جياع'
  ].join('\n');
  const book = {
    writer: true, title: 'مهجر', author: 'هلال الدرعي', kicker: 'من تأليف الكاتب', note: '',
    images: { im1: { data: 'data:image/png;base64,iVBORw0KGgo=', size: 'medium', caption: poem } },
    chapters: [
      { title: 'لا تتبع النفس', titleStyle: { color: '#1234cc', size: 22 },
        blocks: [{ type: 'image', id: 'im1' },
                 { type: 'verse', lines: [['في مهجراً شمسه تفل المراويح']] },
                 { type: 'p', text: 'فقرة نثرية طويلة تتسع لعرض الصفحة بمحاذاة مبررة وتكبير معتدل دون إخلال بتناسقها.' }],
        style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const btn = d.getElementById('rWiden');
  ok(btn && btn.textContent === 'توسيع النص' &&
     btn.closest('#rbar') && !btn.classList.contains('on'),
     'زر «توسيع النص» في الشريط العلوي مطفأ افتراضيًا');
  const cap = () => d.querySelector('#bookBody figcaption');
  ok(cap() && !cap().querySelector('.widen-line') && !cap().dataset.widened,
     'قبل التفعيل: القصيدة بحجمها الطبيعي وفراغ حوافها كما في اللقطة');

  /* محاكاة عرض الصفحة المتاح كاللقطة */
  const mockWidths = () => {
    d.querySelectorAll('#bookBody figcaption,#bookBody .verse,#bookBody p')
      .forEach(el => dim(el, 'clientWidth', 350));
  };
  mockWidths();
  btn.click();
  await sleep(10);
  ok(body.classList.contains('widen-text') && btn.classList.contains('on') &&
     btn.getAttribute('aria-pressed') === 'true',
     'التفعيل: الصنف على القارئ والزر مضاء');
  const lines = cap().querySelectorAll('.widen-line');
  ok(lines.length === 4 && lines[0].textContent.includes('لا تتبع النفس'),
     'أبيات تعليق الصورة أسطر مستقلة تتسع كلٌّ منها لعرض الصفحة');
  const capPx = parseFloat(cap().style.fontSize);
  const capScale = +cap().dataset.widenScale;
  console.log('قياس القصيدة: خط التعليق ' + capPx.toFixed(1) + 'px بقياس ×' +
    capScale.toFixed(2) + ' في متاح ٣٥٠px');
  ok(capScale > 1.1 && capScale <= 1.45 && capPx > 18,
     'خط القصيدة كبُر بقياس أطول أبياتها: ×' + capScale.toFixed(2));
  ok(Array.prototype.every.call(lines, ln => ln.classList.contains('widen-fill')),
     'كل بيت ممدّد بالمحاذاة المبررة حتى عرض الصفحة فقلّ فراغ الحواف');
  const verse = d.querySelector('#bookBody .verse');
  ok(parseFloat(verse.style.fontSize) > 20 &&
     verse.querySelector('span').classList.contains('widen-fill'),
     'بيت الشعر كبُر واتسع كذلك: ' + verse.style.fontSize);
  const p = d.querySelector('#bookBody section.writer-chapter p');
  ok(Math.abs(parseFloat(p.style.fontSize) - 20 * 1.18) < 0.6,
     'الفقرة كبُرت باعتدال ×١٫١٨ ومحاذاتها مبررة: ' + p.style.fontSize);
  const img = d.querySelector('#bookBody .wpage img');
  const title = d.querySelector('#bookBody h2.ch');
  const num = d.querySelector('#bookBody .wpage-num');
  ok(img && !img.style.fontSize && title && !title.style.fontSize &&
     num && num.textContent === '١',
     'الصورة وعنوان الصفحة ورقمها في أماكنها لا تُمسّ');
  ok(JSON.parse(mem['hullat.settings']).widenText === true,
     'الاختيار محفوظ في الإعدادات');

  /* PDF طبيعي: نسخة الكتاب لا تحمل أثر التوسيع */
  const stored = JSON.parse(mem['hullat.books'])[0].html;
  ok(!/widen-line|widen-text|data-widened/.test(stored),
     'PDF والنسخة المحفوظة طبيعيان بلا أثر توسيع');

  /* إعادة فتح التطبيق: الاختيار يعمل من أول فتح */
  w = boot(mem); d = w.document;
  const id2 = JSON.parse(mem['hullat.books'])[0].id;
  w.HullatApp.openBook(id2, { fromStart: true, fromWriter: true });
  await sleep(30);
  ok(d.getElementById('bookBody').classList.contains('widen-text') &&
     d.getElementById('rWiden').classList.contains('on') &&
     d.querySelector('#bookBody figcaption .widen-line'),
     'بعد إعادة الفتح التوسيع مفعّل كما اختاره');

  /* الإطفاء يعيد الحجم الطبيعي ونص التعليق كما كان */
  d.getElementById('rWiden').click();
  await sleep(10);
  const cap2 = d.querySelector('#bookBody figcaption');
  ok(!d.getElementById('bookBody').classList.contains('widen-text') &&
     !cap2.querySelector('.widen-line') && !cap2.style.fontSize &&
     cap2.textContent === poem &&
     JSON.parse(mem['hullat.settings']).widenText === false,
     'الإطفاء أعاد الحجم الطبيعي ونص القصيدة حرفيًا وحُفظ');

  /* التمرير العمودي: كتاب غير كتاب كاتب يتوسع كذلك */
  const plain = {
    writer: false, title: 'كتاب', author: 'مؤلف', kicker: '', note: '',
    chapters: [{ title: 'باب', blocks: [
      { type: 'verse', lines: [['بيت شعر قصير في صفحة واسعة']] },
      { type: 'p', text: 'نص نثري في كتاب بالتمرير العمودي يتسع لعرض الصفحة عند التوسيع.' }
    ] }]
  };
  /* كتاب تمرير عمودي بنسخته المنضّدة كما تُستورد: بلا أقسام كاتب */
  const books = JSON.parse(mem['hullat.books']);
  books.unshift({ id: 'plain1', title: 'كتاب', author: 'مؤلف',
    html: '<!DOCTYPE html><html lang="ar" dir="rtl"><head><style>' +
      'body{font-size:20px}.verse{text-align:center}.verse span{display:block}</style></head><body>' +
      '<h2 class="ch" id="ch1">باب</h2>' +
      '<div class="verse"><span>بيت شعر قصير في صفحة واسعة</span></div>' +
      '<p>نص نثري في كتاب بالتمرير العمودي يتسع لعرض الصفحة عند التوسيع.</p>' +
      '</body></html>' });
  mem['hullat.books'] = JSON.stringify(books);
  w = boot(mem); d = w.document;
  w.HullatApp.openBook('plain1', { fromStart: true });
  await sleep(30);
  d.querySelectorAll('#bookBody .verse,#bookBody p')
    .forEach(el => dim(el, 'clientWidth', 350));
  d.getElementById('rWiden').click();
  await sleep(10);
  const v2 = d.querySelector('#bookBody .verse');
  ok(!d.getElementById('bookBody').classList.contains('paged') &&
     d.getElementById('bookBody').classList.contains('widen-text') &&
     parseFloat(v2.style.fontSize) > 20,
     'في التمرير العمودي التوسيع يعمل كذلك: ' + v2.style.fontSize);

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
