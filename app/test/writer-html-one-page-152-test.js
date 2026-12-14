/* اختبار 1.52: كل شيء جيد ما عدا ملف HTML يفصل أبيات الصفحة
   الواحدة إلى صفحتين (لقطة Hilal: «لاتتبع النفس» أبياتها موزعة
   على صفحتين وهي صفحة واحدة في كتابه). إصلاح 1.51 جعل الصفحة
   تطول بمحتواها فلا يُقصّ بيت، لكن عارضه يصفح بارتفاع ثابت
   فانقسمت. الآن الملاءمة مخبوزة في HTML نفسه عند الحفظ: تقدير
   متحفظ لارتفاع كل صفحة وتصغير تخطيطي (خط وعنوان وصورة وهوامش
   بنسبة --s) وقسم بارتفاع صفحة واحدة ١٧١مم، فيدخل المحتوى كله
   صفحة واحدة بأبياته كلها بلا اعتماد على سكربت العارض،
   والسكربت تحسين يقيس بدقة إن شُغّل. */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const verses = ['لا تتبع النفس تهويبك دروب الضياع',
  'أو تلحقك في غياهيب الزمان المحيق', 'ومن ياخذ الناس عبره والليالي متاع',
  'تسايره دنيته كالسمن فوق الدقيق', 'النفس مذرا خيال ولا عليها قناع',
  'تشوف من عين صبرك كل فجٍ يضيق', 'والقلب حطاب ليل ونار جمره زواع',
  'ما كل غصنٍ وريق يكون غصنٌ وريق', 'حتى الغصون اليباس تبادل الكيل صاع',
  'يومٍ يصير العدو فيها رفيق وصديق', 'ما يمتلي بطن كافر والفقارى جياع',
  'ما بالك ان شفت حيٍ يبلع عن الموت ريق'];
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const style = { font: 'serif', size: 17, color: '#b8860b', bg: '#fdf3d8' };
const book = { writer: true, title: 'مهجر', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im1: { data: img, size: 'medium', caption: verses.slice(0, 10).join('\n\n') },
            im2: { data: img, size: 'medium', caption: verses.join('\n\n') } },
  chapters: [
    { title: 'مهجرا شمسي', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im1' }] },
    { title: 'لاتتبع النفس', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im2' }] },
    { title: 'قصيرة', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'p', text: 'سطر واحد قصير' }] }] };
const html = E.printBookHTML(book, 'desert');

/* الملاءمة مخبوزة في الملف نفسه */
ok(html.includes('/*hullat152*/') &&
   html.includes('height:171mm !important') &&
   html.includes('font-size:calc(var(--wfs,19.52px) * var(--s,1))'),
   'قسم بارتفاع صفحة واحدة وتصغير تخطيطي مخبوز بلا سكربت');
const scales = [...html.matchAll(/--s:([\d.]+)/g)].map(m => parseFloat(m[1]));
ok(scales.length === 3 && scales[1] > 0.3 && scales[1] < 0.8,
   'قياس صفحة الصورة و١٢ بيتًا مصغّر ليدخل صفحة واحدة: ' + scales[1]);
ok(scales[2] === 1, 'الصفحة القصيرة بلا تصغير');
ok((html.match(/class="pfit"/g) || []).length === 3 &&
   html.includes('<div class="pnum">٢</div>'),
   'غلاف ملاءمة ورقم صفحة موجودان في الملف نفسه');

/* التقدير متحفظ: الارتفاع المقدّر بعد التصغير داخل المتاح */
const sec2 = html.match(/<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g)[1];
const est = E.estimateWriterPage(sec2, 'style="font-size:1.0625rem;--pts:28px"');
ok(est.natural * est.scale <= 561 && est.scale < 1,
   'تقدير الأخيرة بعد التصغير داخل صفحة واحدة: ' +
   Math.round(est.natural) + '×' + est.scale);

/* عارض بلا سكربت أصلًا: صفحة واحدة كاملة برقمها */
const domNo = new JSDOM(html, { url: 'file:///book.html' });
const secsNo = domNo.window.document.querySelectorAll('section.writer-chapter');
ok(secsNo.length === 3 && verses.every(v => secsNo[1].textContent.includes(v)) &&
   secsNo[1].querySelector('.pnum').textContent === '٢' &&
   secsNo[1].getAttribute('data-printfit') === 'baked',
   'بلا تشغيل سكربت: «لاتتبع النفس» كاملة بأبياتها الاثني عشر ورقمها');

/* HTML محفوظ قبل 1.52 يتصلح عند إعادة تصديره، ولا حقن مكرر */
const oldSaved = E.renderBookHTML(book, 'desert').replace('</body>',
  '<style>/*hullat151*/body.writer section.writer-chapter' +
  '{height:auto !important;overflow:visible !important}</style></body>');
const refixed = E.printFitHTML(oldSaved);
ok(refixed.includes('hullat152') && /--s:0\.\d+/.test(refixed) &&
   refixed.includes('class="pfit"'),
   'HTML محفوظ قبل 1.52 تُخبز ملاءمته عند إعادة تصديره');
ok((E.printFitHTML(html).match(/hullat152/g) || []).length ===
   (html.match(/hullat152/g) || []).length,
   'إعادة تصدير HTML 1.52 لا تحقن مرتين');

/* الاستيراد يفك الملاءمة فلا يصغّر الكتاب مرتين في القارئ */
const app = fs.readFileSync(path.join(__dirname, '../assets/www/js/app.js'), 'utf8');
ok(app.includes("querySelectorAll('.pfit')") &&
   app.includes("removeAttribute('data-printfit')"),
   'استيراد HTML يفك غلاف الملاءمة وعلامتها');

(async () => {
  /* عارض يشغّل السكربت على شاشة هاتف: قياس دقيق صفحة واحدة */
  const dom = new JSDOM(html, { url: 'file:///book.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const last = d.querySelectorAll('section.writer-chapter')[1];
  const wrap = last.querySelector('.pfit');
  const dim = (el, prop, v) =>
    Object.defineProperty(el, prop, { value: v, configurable: true });
  dim(last, 'clientHeight', 646); dim(last, 'clientWidth', 352);
  dim(wrap, 'scrollHeight', 900); dim(wrap, 'offsetHeight', 900);
  dim(wrap, 'scrollWidth', 393); dim(wrap, 'offsetWidth', 393);
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  await new Promise(r => setTimeout(r, 60));
  const s = parseFloat(last.getAttribute('data-printfit'));
  ok(d.documentElement.classList.contains('screenfit') &&
     s > 0 && s < 1 && 900 * s <= 646 && wrap.style.transform.includes('scale('),
     'شاشة بسكربت: قياس دقيق يدخل الأخيرة صفحة واحدة: ' + s.toFixed(3));
  ok(verses.every(v => wrap.textContent.includes(v)),
     'الأبيات الاثنا عشر كلها في الصفحة الواحدة');

  /* مسار PDF كما كان: فرض ١٧١مم وتصغير */
  dim(last, 'clientWidth', 438);
  Object.defineProperty(w, 'innerWidth', { value: 1, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  const sp = parseFloat(last.getAttribute('data-printfit'));
  ok(d.documentElement.classList.contains('printfit') &&
     last.style.getPropertyValue('height') === '171mm' &&
     sp > 0 && sp < 1 && 900 * sp <= 646 - 34,
     'PDF: فرض مؤقت وتصغير يدخل الصفحة كاملة: ' + sp.toFixed(3));

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
