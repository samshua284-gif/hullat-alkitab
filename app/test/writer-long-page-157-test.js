/* اختبار 1.57: نص طويل في «اكتب كتابك» ظهر في التنضيد عمودًا
   ضيقًا طويلًا بخط صغير جدًا (لقطة Hilal صفحة ٣) لأن كل صفحة
   كاتب كانت تُصغَّر كلها لتدخل صفحة واحدة مهما طالت. الآن
   الصفحة الطويلة جدًا تُوزَّع صفحات متتابعة بمقياس مقروء وبعرض
   الصفحة في التنضيد والقراءة وHTML وPDF، بلا فقد حرف، وصفحات
   الشعر القصيرة كصفحات «مهجرا» تبقى صفحة واحدة. */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const style = { font: 'serif', size: 17, color: '#b8860b', bg: '#fdf3d8' };
const sentence = 'هذا نص طويل يشرح المشكلة ويطلب مراجعة كاملة للمشروع وفحص كل وظيفة على حدة مع الحفاظ على النص كاملا بلا حذف أي كلمة منه أبدا. ';
const longParas = Array.from({ length: 60 }, (_, i) =>
  ({ type: 'p', text: 'فقرة رقم ' + (i + 1) + ' ' + sentence.repeat(3) }));
const verses = Array.from({ length: 12 }, (_, i) =>
  'بيت شعر رقم ' + (i + 1) + ' لا تتبع النفس تهويبك دروب الضياع');
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const book = { writer: true, title: 'مهجر', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im1: { data: img, size: 'medium', caption: verses.join('\n\n') } },
  chapters: [
    { title: 'لاتتبع النفس', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im1' }] },
    { title: 'نص طويل', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: longParas },
    { title: 'قصيرة', style, blocks: [{ type: 'p', text: 'سطر واحد قصير' }] }] };

function sections(html) {
  return [...html.matchAll(/<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g)]
    .map(m => ({ attrs: m[1], inner: m[2],
      est: E.estimateWriterPage(m[2], m[1]) }));
}

/* التنضيد: الطويلة صفحات متتابعة مقروءة، والشعر صفحة واحدة */
const rendered = E.renderBookHTML(book, 'desert');
const rSecs = sections(rendered);
ok(rSecs.length > 10, 'النص الطويل وُزّع صفحات متتابعة: ' + rSecs.length + ' قسمًا');
ok(rSecs.every(s => s.est.scale >= 0.5),
  'كل صفحة ناتجة بمقياس مقروء لا عمود ضيق: أدنى قياس ' +
  Math.min(...rSecs.map(s => s.est.scale)).toFixed(3));
ok(verses.every(v => rSecs[0].inner.includes(v)) && rSecs[0].est.scale > 0.5,
  'صفحة الشعر «لاتتبع النفس» بقيت واحدة بأبياتها الاثني عشر');
ok(rSecs[1].inner.includes('نص طويل') && rSecs[1].inner.includes('فقرة رقم 1'),
  'عنوان الصفحة الطويلة مع أول متنها لا يتيمًا في صفحة وحده');
ok(longParas.every((p, i) => rendered.includes('فقرة رقم ' + (i + 1) + ' ')) &&
   (rendered.match(/فقرة رقم/g) || []).length >= 60,
  'الفقرات الستون كلها حاضرة بلا فقد');
ok(rSecs.every((s, i) => s.inner.includes(
    '<div class="pnum">' + E.toArabicDigits(i + 1) + '</div>')),
  'أرقام الصفحات متسلسلة بعد التوزيع');

/* HTML/PDF: القياس المخبوز مقروء في كل صفحة */
const printed = E.printBookHTML(book, 'desert');
const pSecs = sections(printed);
const baked = [...printed.matchAll(/--s:([\d.]+)/g)].map(m => parseFloat(m[1]));
ok(pSecs.length === rSecs.length && baked.length === pSecs.length &&
   Math.min(...baked) >= 0.5,
  'HTML وPDF: كل صفحة بقياس مخبوز مقروء: أدنى ' + Math.min(...baked).toFixed(3));

/* فقرة واحدة ضخمة برابط: تُقسَّم عند الكلمات والرابط سليم */
const huge = { writer: true, title: 'ضخمة', author: 'هلال', kicker: 'من تأليف الكاتب',
  note: '', images: {}, chapters: [{ title: 'واحدة', style, blocks: [
    { type: 'p', text: ('كلمة تلو كلمة في فقرة واحدة لا تنتهي أبدا وتملأ صفحات كثيرة متتابعة بلا توقف. ').repeat(120) +
      '[رابط مهم](https://example.com/page) ' + sentence.repeat(20) }] }] };
const hugeHtml = E.renderBookHTML(huge, 'desert');
const hSecs = sections(hugeHtml);
ok(hSecs.length > 3 && hSecs.every(s => s.est.scale >= 0.5),
  'فقرة واحدة ضخمة قُسّمت صفحات مقروءة: ' + hSecs.length);
ok(hugeHtml.includes('<a href="https://example.com/page" class="extlink">رابط مهم</a>'),
  'الرابط داخل الفقرة الضخمة سليم بعد التقسيم');
ok((hugeHtml.replace(/<[^>]+>/g, ' ').match(/كلمة/g) || []).length === 260,
  'لا كلمة ضائعة من الفقرة الضخمة');

/* HTML محفوظ قبل 1.57 بملاءمة 1.52: يتصلح عند إعادة تصديره */
const oldBook = JSON.parse(JSON.stringify(book));
const oldHtml = (() => {
  /* محاكاة نسخة 1.56: قسم طويل واحد بقياس مخبوز صغير جدًا */
  const one = '<section class="writer-chapter" id="ch2" style="font-family:serif;' +
    'font-size:1.0625rem;color:#b8860b;background:#fdf3d8;--wpc:#b8860b;--wpf:serif;' +
    '--ptc:#5b3df0;--pts:28px;--s:0.12;--wfs:17px" data-printfit="baked">' +
    '<div class="pfit" style="width:104mm;margin:0 auto">' +
    '<h2 class="ch ptitle">نص طويل<span class="orn">✦ ✦ ✦</span></h2>' +
    longParas.map(p => '<p>' + p.text + '</p>').join('') +
    '<div class="end">❁ ❁ ❁</div></div><div class="pnum">٢</div></section>';
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<style>/*hullat152*/body.writer section.writer-chapter[data-printfit]' +
    '{height:171mm !important}</style></head><body class="writer">' +
    '<div class="cover"><div class="frame"><h1>مهجر</h1></div></div>' +
    '<div class="toc"><h2>الفهرس</h2><ol></ol></div>' + one + '</body></html>';
})();
const refixed = E.printFitHTML(oldHtml);
const fSecs = sections(refixed);
ok(fSecs.length > 10 && fSecs.every(s => s.est.scale >= 0.5),
  'HTML محفوظ قبل 1.57 وُزّعت صفحته الطويلة عند إعادة تصديره: ' + fSecs.length);
ok((refixed.match(/hullat152/g) || []).length ===
   (oldHtml.match(/hullat152/g) || []).length,
  'إعادة التصدير بلا حقن مكرر');

/* القارئ: كتاب منضّد سابقًا بصفحته الطويلة يُوزَّع عند الفتح */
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
    ttsStop: () => {}, setImmersive: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
(async () => {
  const mem = {};
  mem['hullat.books'] = JSON.stringify([
    { id: 'oldlong', title: 'مهجر', author: 'هلال الدرعي', html: oldHtml }]);
  const w = boot(mem), d = w.document;
  w.HullatApp.openBook('oldlong', { fromStart: true, fromWriter: true });
  await sleep(60);
  const paged = w.HullatApp.getPaged();
  const pages = d.querySelectorAll('#bookBody .wpage');
  const nums = [...d.querySelectorAll('#bookBody .wpage-num')]
    .map(n => n.textContent);
  ok(paged && paged.writer && pages.length > 12,
    'القارئ وزّع صفحة الكتاب السابق الطويلة: ' + pages.length + ' صفحة');
  ok(d.body.textContent.includes('فقرة رقم 60') ||
     [...pages].some(p => p.textContent.includes('فقرة رقم 60')),
    'آخر فقرة حاضرة في صفحات القارئ');
  ok(nums.length > 10 && nums[0] === '١' && nums[nums.length - 1] ===
     E.toArabicDigits(nums.length),
    'أرقام صفحات القارئ متسلسلة في دوائرها: ' + nums[0] + '…' + nums[nums.length - 1]);
  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
