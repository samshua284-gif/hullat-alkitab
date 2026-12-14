/* اختبار 1.20: صفحة كتاب الكاتب تُلائم الشاشة كاملة — محتواها
   (نص وصورة كبيرة كاللقطة) يُصغَّر ليدخل في ارتفاعها ورقمها ظاهر
   تحتها بلا تمرير لأسفل، وقرصة تكبيرها حتى ٤× وتصغيرها دون
   الطبيعي تعمل مع سحب وهي مكبّرة وتقليب عند الحجم الطبيعي */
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
let clock = 1000;
const touch = (w, stage, type, pts) => {
  const e = new w.Event(type);
  e.touches = type === 'touchend' ? [] : pts;
  e.changedTouches = pts;
  Object.defineProperty(e, 'timeStamp', { value: clock });
  stage.dispatchEvent(e);
};
const swipe = async (w, stage, dx, dy) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 200, clientY: 400 }]);
  for (let i = 1; i <= 4; i++) {
    clock += 40;
    touch(w, stage, 'touchmove', [{ clientX: 200 + dx * i / 4, clientY: 400 + (dy || 0) * i / 4 }]);
  }
  clock += 40;
  touch(w, stage, 'touchend', [{ clientX: 200 + dx, clientY: 400 + (dy || 0) }]);
  await sleep(420);
};
const pinch = async (w, stage, d0, d1) => {
  clock += 1000;
  touch(w, stage, 'touchstart', [{ clientX: 195 - d0 / 2, clientY: 400 }, { clientX: 195 + d0 / 2, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchmove', [{ clientX: 195 - d1 / 2, clientY: 400 }, { clientX: 195 + d1 / 2, clientY: 400 }]);
  clock += 60;
  touch(w, stage, 'touchend', [{ clientX: 195 - d1 / 2, clientY: 400 }]);
  await sleep(30);
};
const dim = (el, prop, v) =>
  Object.defineProperty(el, prop, { value: v, configurable: true });

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const style = { font: 'serif', size: 28, color: '#23403d', bg: '#fbf3df' };
  const book = {
    writer: true, title: 'عروس الشرق', author: 'هلال', kicker: 'من تأليف الكاتب', note: '',
    images: { im1: { data: 'data:image/png;base64,iVBORw0KGgo=', size: 'full', caption: '' } },
    chapters: [
      { title: '', blocks: [{ type: 'p', text: 'صفحة أولى قصيرة.' }], style },
      { title: 'الصلاة على خير الخلق', titleStyle: { color: '#e600c8', size: 34 },
        blocks: [
          { type: 'p', text: 'تحسين الكتابة في هذا الكتاب أو إعادة صياغتها بخط وألوان جميلة تتوافق مع سرد الكتاب' },
          { type: 'image', id: 'im1' }
        ], style }
    ]
  };
  const id = w.HullatApp.addBookToLibrary(book);
  w.HullatApp.openBook(id, { fromStart: true, fromWriter: true });
  await sleep(30);
  const body = d.getElementById('bookBody');
  const pages = d.querySelectorAll('#bookBody .wpage');
  ok(body.classList.contains('paged') && pages.length === 4,
     'كتاب الكاتب بنمط الصفحات: غلاف وفهرس وصفحتان');

  // CSS: لا تمرير عمودي في الصفحة إطلاقًا
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  ok(/#bookBody\.paged \.wpage\{[^}]*overflow:hidden/.test(css) &&
     !/#bookBody\.paged \.wpage\{[^}]*overflow-y:auto/.test(css),
     'الصفحة لا تقبل التمرير لأسفل (overflow مخفي لا تمرير)');
  ok(/#bookBody\.paged\{[^}]*touch-action:none/.test(css),
     'اللمس كله بيد القارئ: قرصة وسحب وتقليب بلا إيماءات متصفح');

  // بنية الصفحة الثانية: محتوى داخل منطقة ملاءمة ورقمها بعدها تحتها
  const p2 = pages[3];
  const fit = p2.querySelector('.wpage-fit');
  const wrap = p2.querySelector('.wpage-scale');
  const num = p2.querySelector('.wpage-num');
  ok(fit && wrap && wrap.querySelector('section.writer-chapter img') &&
     num && num.textContent === '٢' &&
     fit.compareDocumentPosition(num) & 4 /* DOCUMENT_POSITION_FOLLOWING */,
     'الصفحة الثانية: نصها وصورتها داخل الملاءمة ورقمها ٢ تحتها');

  // محاكاة أبعاد اللقطة: محتوى أطول من الشاشة (١٤٠٠ في منطقة ٧٠٠)
  pages.forEach(p => {
    dim(p.querySelector('.wpage-fit'), 'clientHeight', 700);
    dim(p.querySelector('.wpage-fit'), 'clientWidth', 350);
    dim(p.querySelector('.wpage-scale'), 'scrollWidth', 350);
  });
  dim(wrap, 'scrollHeight', 1400);
  dim(pages[2].querySelector('.wpage-scale'), 'scrollHeight', 300);
  w.HullatApp.fitPagedPages();
  ok(+p2.dataset.fit <= 0.5 && +p2.dataset.fit > 0.49 &&
     wrap.style.transform === 'scale(' + p2.dataset.fit + ')',
     'المحتوى الكبير صُغّر ليدخل كله في الصفحة بهامش أمان ١٪ (1.48): ' + wrap.style.transform);
  ok(+pages[2].dataset.fit === 1 &&
     pages[2].querySelector('.wpage-scale').style.transform === '',
     'الصفحة القصيرة بحجمها الطبيعي بلا تصغير');
  ok(1400 * +p2.dataset.fit <= 700,
     'لا حرف ولا صورة مقصوصة: المحتوى المصغّر داخل ارتفاع المنطقة ورقمها ظاهر');

  const paged = () => w.HullatApp.getPaged();
  w.HullatApp.gotoPaged(3);
  ok(paged().idx === 3 && paged().zoom === 1, 'على الصفحة الثانية بحجمها الطبيعي');

  // قرصة التكبير تعمل على الصفحة نفسها حتى ٤×
  await pinch(w, body, 100, 200);
  ok(paged().zoom === 2 && fit.style.transform.includes('scale(2)'),
     'قرصة ضاعفت الصفحة: ' + fit.style.transform);
  ok(d.getElementById('pagedZoomReset').style.display === 'block',
     'زر «الحجم الطبيعي» ظاهر وهي مكبّرة');
  await pinch(w, body, 100, 400);
  ok(paged().zoom === 4, 'التكبير يبلغ ٤× ولا يتجاوزها: ' + paged().zoom);
  await pinch(w, body, 100, 900);
  ok(paged().zoom === 4, 'قرصة أوسع لا تتجاوز ٤×');

  // سحب وهي مكبّرة يحرّكها ولا يقلّب (1.68: من موضع تثبيت القرصة)
  const tx0 = paged().tx, ty0 = paged().ty;
  await swipe(w, body, -100, -60);
  ok(paged().idx === 3 && paged().tx === tx0 - 100 && paged().ty === ty0 - 60,
     'سحب وهي مكبّرة حرّك الصفحة وبقي عليها: ' + paged().tx + ',' + paged().ty);
  // عند طرفها تمريرة أبعد تقلّب
  await swipe(w, body, -900, 0);
  ok(paged().idx === 2 && paged().zoom === 1,
     'عند الطرف تمريرة أبعد يسارًا قلّبت للسابقة بحجمها الطبيعي');

  // تصغير دون الطبيعي بالقرصة
  w.HullatApp.gotoPaged(3);
  await pinch(w, body, 200, 100);
  ok(Math.abs(paged().zoom - 0.5) < 1e-9 || paged().zoom === 0.7,
     'قرصة صغّرت الصفحة دون الطبيعي: ' + paged().zoom);
  ok(paged().zoom === 0.7, 'التصغير يقف عند ٧٠٪');
  // وهي مصغّرة التمرير يقلّب كالطبيعي
  await swipe(w, body, 140, 0);
  ok(paged().idx === 0 && paged().zoom === 1,
     'وهي مصغّرة تمريرة يمينًا قلّبت ولفّت للغلاف');

  // زر الحجم الطبيعي يعيدها
  w.HullatApp.gotoPaged(3);
  await pinch(w, body, 100, 250);
  ok(paged().zoom === 2.5, 'كبّرت إلى ٢٥٠٪');
  d.getElementById('pagedZoomReset').click();
  ok(paged().zoom === 1 && fit.style.transform === '' &&
     d.getElementById('pagedZoomReset').style.display === 'none',
     'زر «الحجم الطبيعي» أعاد الصفحة واختفى');

  // تقليب الحجم الطبيعي باقٍ، ونقرة إخفاء الأشرطة باقية
  await swipe(w, body, -140, 0);
  ok(paged().idx === 2, 'يسارًا عند الطبيعي قلّب للسابقة');
  await swipe(w, body, 140, 0);
  ok(paged().idx === 3, 'يمينًا عند الطبيعي قلّب للتالية');
  await sleep(600); // انقضاء كتم النقرة بعد التمرير
  body.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(d.getElementById('view-reader').classList.contains('immersive'),
     'نقرة القراءة تخفي الأشرطة كما كانت');
  body.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(!d.getElementById('view-reader').classList.contains('immersive'),
     'نقرة ثانية تعيد الأشرطة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
