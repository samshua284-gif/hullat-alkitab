/* اختبار 1.28: «إضافة صفحة» تُلحق الصفحة الجديدة بآخر الكتاب
   لا بعد الحالية (شكوى Hilal: أضاف صفحة فانتقلت إلى الثانية،
   وبعد التنضيد لم تظهر حيث توقعها في آخر كتابه)، وكل صفحة
   في المسودة تظهر في التنضيد وPDF بترتيبها نفسه بلا ضياع */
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
    ttsStop: () => {},
    pickImage: cb => setTimeout(() => w.HullatCallback(cb, true,
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='), 5),
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'طُبع'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
function tap(w, el) {
  for (const t of ['pointerdown', 'pointerup', 'click'])
    el.dispatchEvent(new w.MouseEvent(t, { bubbles: true, cancelable: true }));
}
const savedPages = mem => JSON.parse(mem['hullat.drafts'])[0].pages;

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  tap(w, d.querySelector('[data-view="write"]'));
  tap(w, d.getElementById('wrNew'));
  d.getElementById('wrTitle').value = 'كتاب الصفحات الأربع';
  const ed = d.getElementById('wrPage');

  // ثلاث صفحات بمحتوى مميز لكلٍّ
  const texts = ['نص الصفحة الأولى المميز.', 'نص الصفحة الثانية المميز.', 'نص الصفحة الثالثة المميز.'];
  for (let i = 0; i < 3; i++) {
    if (i) tap(w, d.getElementById('wrAddPage'));
    d.getElementById('wrPageTitle').value = 'عنوان ' + (i + 1);
    ed.innerHTML = texts[i];
    ed.dispatchEvent(new w.Event('input', { bubbles: true }));
  }
  ok(d.getElementById('wrCounter').textContent.includes('٣ من ٣'), 'ثلاث صفحات، الحالية الثالثة');

  // العودة للأولى ثم إضافة صفحة: يجب أن تُلحق بآخر الكتاب رابعةً
  tap(w, d.getElementById('wrPrev'));
  tap(w, d.getElementById('wrPrev'));
  ok(d.getElementById('wrCounter').textContent.includes('١ من ٣'), 'الحالية الأولى قبل الإضافة');
  tap(w, d.getElementById('wrAddPage'));
  ok(d.getElementById('wrCounter').textContent.includes('٤ من ٤'),
     'الصفحة الجديدة رابعة في آخر الكتاب لا ثانية: ' + d.getElementById('wrCounter').textContent);
  ok(ed.textContent.trim() === '' && d.getElementById('wrPageTitle').value === '',
     'الجديدة فارغة لا نسخة من الأولى');
  let pages = savedPages(mem);
  ok(pages.length === 4 && pages[0].text.includes('الأولى المميز') &&
     pages[1].text.includes('الثانية المميز') && pages[2].text.includes('الثالثة المميز') &&
     pages[3].text === '',
     'ترتيب المسودة المحفوظة: الأولى، الثانية، الثالثة، الجديدة آخرًا');

  // الكتابة فيها كاللقطة: عنوان «قصيده» ونص
  d.getElementById('wrPageTitle').value = 'قصيده';
  ed.innerHTML = 'في مهجرا في مهجراً شمسه تفل المراويح الظل فالداخل';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));

  // التنضيد: أربع صفحات بترتيب المسودة نفسه والجديدة آخرها برقم ٤
  tap(w, d.getElementById('wrTypeset'));
  await sleep(30);
  const secs = [...d.querySelectorAll('#bookBody section.writer-chapter')];
  ok(secs.length === 4, 'المنضّد أربع صفحات كاتب: ' + secs.length);
  const order = secs.map(s => s.textContent);
  ok(order[0].includes('الأولى المميز') && order[1].includes('الثانية المميز') &&
     order[2].includes('الثالثة المميز') && order[3].includes('قصيده') &&
     order[3].includes('المراويح'),
     'ترتيب المنضّد كالمسودة والجديدة ظاهرة آخرًا بعنوانها ونصها');
  const nums = [...d.querySelectorAll('#bookBody .wpage-num')].map(n => n.textContent.trim());
  ok(nums.join(',') === '١,٢,٣,٤', 'أرقام الصفحات تحتها بالترتيب: ' + nums.join(','));

  // PDF: الصفحات الأربع نفسها بترتيبها، الجديدة آخرًا
  tap(w, d.getElementById('wrPdf'));
  await sleep(30);
  const pdf = mem.__printed || '';
  /* أقسام الصفحات نفسها بترتيبها (العنوان يظهر في الفهرس قبلها
     فلا يكفي أول ظهور في الملف) */
  const pdfSecs = pdf.split('<section class="writer-chapter"').slice(1);
  ok(pdfSecs.length === 4 && pdfSecs[0].includes('الأولى المميز') &&
     pdfSecs[1].includes('الثانية المميز') && pdfSecs[2].includes('الثالثة المميز') &&
     pdfSecs[3].includes('قصيده') && pdfSecs[3].includes('المراويح'),
     'PDF أربع صفحات بترتيب المسودة والجديدة آخرًا: ' + pdfSecs.length);

  // الحفظ وإعادة الفتح: الترتيب باقٍ
  pages = savedPages(mem);
  ok(pages.length === 4 && pages[3].title === 'قصيده' &&
     pages[3].text.includes('المراويح'),
     'المحفوظة أخيرًا: الجديدة رابعة بعنوانها ونصها');

  // حقل تعليق الصورة كبير متعدد الأسطر (طلب Hilal في 1.28)
  const mem2 = {};
  const w2 = boot(mem2), d2 = w2.document;
  tap(w2, d2.querySelector('[data-view="write"]'));
  tap(w2, d2.getElementById('wrNew'));
  tap(w2, d2.getElementById('wrAddImage'));
  await sleep(60);
  const capBtn = d2.querySelector('[data-act="caption"]');
  ok(!!capBtn, 'زر تعليق الصورة ظاهر تحتها');
  tap(w2, capBtn);
  const cap = d2.querySelector('[data-cap]');
  ok(!!cap && cap.tagName === 'TEXTAREA' && +cap.getAttribute('rows') >= 4 &&
     cap.classList.contains('wr-caption'),
     'حقل التعليق مربع متعدد الأسطر لا سطر صغير');
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/textarea\.wr-caption\{[^}]*min-height:112px[^}]*font-size:17px/.test(css),
     'ارتفاع الحقل وخطه كبيران في CSS');
  cap.value = 'تعليق طويل على الصورة\nفي سطر ثانٍ واضح';
  cap.dispatchEvent(new w2.Event('input', { bubbles: true }));
  await sleep(700); // الحفظ التلقائي
  const figcap = d2.querySelector('#wrPage figcaption');
  ok(!!figcap && figcap.textContent.includes('سطر ثانٍ'),
     'التعليق يظهر تحت الصورة في الصفحة');
  const draft2 = JSON.parse(mem2['hullat.drafts'])[0];
  const img2 = Object.values(draft2.images || {})[0] || {};
  ok((img2.caption || '').includes('سطر ثانٍ'), 'التعليق محفوظ مع المسودة بأسطره');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
