/* اختبار 1.51: طلبا Hilal — دائرة بيضاء صغيرة حول أرقام
   الصفحات، ومشكلة HTML لم تُحل بعد 1.49 (الصفحة الأخيرة لا
   تظهر كاملة). تشخيص عدم عمل 1.49 على هاتفه: رفع القصّ كان
   معلّقًا بسكربت يضيف صنف screenfit، فعارض HTML لا يشغّل
   سكربت (أو يصفح بقواعد الطباعة) بقي على ارتفاع ١٧١مم وقصّ
   overflow فاختفى نصف الأخيرة الأطول. الآن: قواعد الشاشة
   الكاملة بلا صنف ولا سكربت وبأولوية قصوى، وقواعد الطباعة
   min-height وoverflow ظاهر فحتى التصفيح بلا سكربت يطول
   بالمحتوى كله، وسكربت حفظ PDF وحده يفرض ١٧١مم وقصًّا
   مؤقتًا inline بأولوية قصوى للقياس والتصغير ثم يرفعهما. */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const page2 = ['لا تتبع النفس تهويبك دروب الضياع',
  'أو تلحقك في غياهيب الزمان المحيق','ومن ياخذ الناس عبره والليالي متاع',
  'تسايره دنيته كالسمن فوق الدقيق','النفس مذرا خيال ولا عليها قناع',
  'تشوف من عين صبرك كل فجٍ يضيق','بيت أخير أول لا يضيع',
  'بيت أخير ثانٍ لا يضيع','آخر بيت في الصفحة الأخيرة'];
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const style = { font: 'serif', size: 21, color: '#b8860b', bg: '#fdf3d8' };
const book = { writer: true, title: 'مهجرا', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im2: { data: img, size: 'medium', caption: page2.join('\n\n') } },
  chapters: [
    { title: 'مهجرا شمسي', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'p', text: 'صفحة أولى قصيرة' }] },
    { title: 'لاتتبع النفس', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im2' }] }] };
const html = E.printBookHTML(book, 'desert');

/* بلا سكربت أصلًا: قواعد الشاشة نفسها لا قصّ فيها */
ok(html.includes('@media screen{/*hullat151*/body.writer .cover') &&
   html.includes('{height:auto !important;overflow:visible !important}') &&
   html.includes('body.writer section.writer-chapter{min-height:0 !important}'),
   'قواعد شاشة بلا صنف ولا سكربت: لا ارتفاع ثابت ولا قصّ');
ok(!/height:171mm;overflow:hidden/.test(html.replace(/setProperty\("height","171mm"/g, '')),
   'لا ارتفاع طباعة ثابت مع قصّ في CSS نفسه');
ok(html.includes('min-height:171mm;overflow:visible'),
   'قواعد الطباعة تطول بالمحتوى فحتى التصفيح بلا سكربت كامل');
ok(page2.every(v => html.includes(v)), 'أبيات الأخيرة كلها في HTML بآخر بيت');

/* الدائرة البيضاء: HTML شاشة وطباعة، والقارئ */
const circle = 'border-radius:50%;background:#ffffff;border:1px solid #c9a227';
ok((html.split(circle).length - 1) >= 2,
   'دائرة بيضاء حول الرقم في HTML على الشاشة وفي الطباعة');
const appCss = fs.readFileSync(path.join(__dirname, '../assets/www/css/app.css'), 'utf8');
ok(appCss.includes('#bookBody.paged .wpage-num') &&
   appCss.includes('border-radius:50%;background:#ffffff'),
   'دائرة بيضاء حول رقم الصفحة في القارئ');
const appJs = fs.readFileSync(path.join(__dirname, '../assets/www/js/app.js'), 'utf8');
ok(appJs.includes('#bookBody .wpage-num{color:#3d2a17 !important;background:#ffffff !important}'),
   'الرقم داكن مقروء في دائرته البيضاء ليلًا');

/* عارض بلا سكربت: DOM كما هو، الأخيرة كاملة ورقمها موجود */
const domNo = new JSDOM(html, { url: 'file:///book.html' });
const dNo = domNo.window.document;
const secsNo = dNo.querySelectorAll('section.writer-chapter');
ok(secsNo.length === 2 && page2.every(v => secsNo[1].textContent.includes(v)) &&
   secsNo[1].querySelector('.pnum').textContent === '٢',
   'بلا تشغيل سكربت: الصفحة الأخيرة كاملة برقمها ٢');
ok(!dNo.documentElement.classList.contains('printfit') &&
   !secsNo[1].style.height,
   'لا صنف طباعة ولا ارتفاع مضمّن يخفي نصًا بلا سكربت');

/* إعادة تصدير HTML محفوظ قبل 1.51: يُحقن الإصلاح فوقه */
const oldSaved = html.replace(/\/\*hullat151\*\//g, '')
  .replace('{height:auto !important;overflow:visible !important}',
           '{height:auto;overflow:visible}');
const refixed = E.printFitHTML(oldSaved);
ok(refixed.includes('hullat151') &&
   refixed.includes('{height:auto !important;overflow:visible !important}'),
   'HTML محفوظ قبل 1.51 يتصلح عند إعادة تصديره');
ok(E.printFitHTML(html).includes('hullat151') &&
   (E.printFitHTML(html).match(/hullat151/g) || []).length ===
   (html.match(/hullat151/g) || []).length,
   'إعادة تصدير HTML 1.51 لا تحقن مرتين');

(async () => {
  /* بسكربت على شاشة هاتف: لا printfit ولا هندسة طباعة */
  const dom = new JSDOM(html, { url: 'file:///book.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  await new Promise(r => setTimeout(r, 60));
  const last = d.querySelectorAll('section.writer-chapter')[1];
  ok(!d.documentElement.classList.contains('printfit') &&
     d.documentElement.classList.contains('screenfit') &&
     !last.style.height && page2.every(v => last.textContent.includes(v)),
     'شاشة بسكربت: لا هندسة طباعة والأخيرة كاملة');

  /* مسار PDF (WebView ١px): فرض مؤقت وتصغير كما كان */
  const wrap = last.querySelector('.pfit');
  const dim = (el, prop, v) =>
    Object.defineProperty(el, prop, { value: v, configurable: true });
  dim(last, 'clientHeight', 646); dim(last, 'clientWidth', 438);
  dim(wrap, 'scrollHeight', 1100); dim(wrap, 'offsetHeight', 1100);
  dim(wrap, 'scrollWidth', 393); dim(wrap, 'offsetWidth', 393);
  Object.defineProperty(w, 'innerWidth', { value: 1, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  const s = parseFloat(last.getAttribute('data-printfit'));
  ok(d.documentElement.classList.contains('printfit') &&
     last.style.getPropertyValue('height') === '171mm' &&
     last.style.getPropertyPriority('height') === 'important' &&
     s > 0 && s < 1 && 1100 * s <= 646 - 34,
     'PDF: فرض ١٧١مم مؤقتًا وتصغير يدخل الأخيرة كاملة: ' + s.toFixed(3));

  /* العودة للشاشة ترفع الفرض المؤقت */
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  ok(!last.style.height && !last.style.overflow &&
     wrap.style.transform === '',
     'عودة الشاشة ترفع هندسة الطباعة المؤقتة');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
