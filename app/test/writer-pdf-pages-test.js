/* اختبار 1.22: حفظ PDF كالتنضيد — الغلاف صفحة والفهرس صفحة وكل
   صفحة كاتب صفحة PDF واحدة بلا صفحات فارغة ولا أرقام كثيرة،
   ورقم الصفحة تحتها كما في القارئ. توليد PDF الفعلي وعدّ صفحاته
   قِيس خارجيًا بـWeasyPrint: كتاب صفحتين بصورة طولية كان ٨ صفحات
   فصار ٤ (غلاف، فهرس، ١، ٢) بلا فراغ. */
const E = require('../assets/www/js/engine.js');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const st = { font: 'serif', size: 24, color: '#2b4a44', bg: '#fdf3d8' };
const book = {
  writer: true, title: 'عروس الشرق', author: 'للكاتب: هلال صالح',
  kicker: 'من تأليف الكاتب', note: 'نُسخة مُنضَّدة بحُلّة الكتاب',
  titleStyle: { color: '#8a5a2b', size: 42 }, authorStyle: { color: '#8a6d4a', size: 23 },
  images: { im1: { data: 'data:image/png;base64,iVBORw0KGgo=', size: 'full', caption: 'دعاء' } },
  chapters: [
    { title: 'الصلاة على خير الخلق', titleStyle: { color: '#e600c8', size: 34 }, style: st,
      blocks: [{ type: 'image', id: 'im1' }] },
    { title: 'صفحة ثانية', titleStyle: { color: '#00c800', size: 28 }, style: st,
      blocks: [{ type: 'p', text: 'تحسين الكتابه في هذا الكتاب' }, { type: 'image', id: 'im1' }] }
  ]
};
const html = E.printBookHTML(book, 'desert');
const plain = E.renderBookHTML(book, 'desert');

ok(html.includes('<body class="writer">'), 'جسم الكتاب موسوم writer لقواعد الطباعة');
ok((html.match(/class="pnum"/g) || []).length >= 2 &&
   html.includes('<div class="pnum">١</div>') && html.includes('<div class="pnum">٢</div>'),
   'رقم كل صفحة تحتها بالأرقام العربية كما في القارئ');
ok(plain.includes('.pnum{display:none}'), 'رقم الطباعة مخفي على الشاشة فلا يزاحم رقم القارئ');
ok(!html.includes('@bottom-center'), 'لا رقم نظام يعدّ الغلاف والفهرس فيكثر الأرقام');
ok(html.includes('@media print{'), 'قواعد طباعة خاصة موجودة');
ok(/\.cover\{page-break-after:always/.test(html) && /\.toc\{page-break-after:always/.test(html),
   'الغلاف صفحة والفهرس صفحة منفصلة');
ok(html.includes('body.writer section.writer-chapter') && html.includes('min-height:171mm;overflow:visible'),
   'كل صفحة كاتب بمنطقة طباعة A5 وتطول بمحتواها بلا قصّ (1.51)');
ok(html.includes('body.writer section.writer-chapter:last-of-type') &&
   html.includes('page-break-after:auto'), 'آخر صفحة بلا كسر بعدها فلا صفحة فارغة أخيرة');
ok(/body\.writer h2\.ch\{page-break-before:auto/.test(html),
   'عنوان الصفحة لا يفرض كسرًا داخل قسمه فلا صفحة فارغة أولى');
ok(html.includes('body.writer figure img') && html.includes('max-height:38mm'),
   'الصورة الطولية مقيدة الارتفاع في الطباعة احتياطيًا');
ok(html.includes('print-color-adjust:exact'), 'ألوان الخلفية تُطبع كما اختارها');
ok(html.includes('html.printfit') && html.includes('data-printfit') &&
   html.includes('beforeprint'), 'سكربت ملاءمة يصغّر المحتوى الطويل حتى يدخل صفحته');
ok(html.includes('im.style.maxHeight="38mm"') && !html.includes('maxHeight="none"'),
   'قيد الصورة يبقى في الملاءمة فلا تدفع آخر الأبيات خارج الصفحة (1.48)');

/* كتاب منضّد قبل 1.22: بلا body.writer ولا أرقام — يتصلح عند التصدير */
const old = plain.replace('<body class="writer">', '<body>')
  .replace(/<div class="pnum">[٠-٩]+<\/div>/g, '');
const fixed = E.printFitHTML(old);
ok(fixed.includes('classList.add("writer")') && fixed.includes('createElement("div")') &&
   fixed.includes('@media print{'), 'نسخة قديمة تُحقن بقواعد الطباعة وأرقام الصفحات عند التصدير');
const heritageFit = E.printFitHTML('<html><head></head><body><p class="first">تراثي</p></body></html>');
ok(heritageFit.includes('p.first::first-letter{font-size:inherit !important') &&
   !heritageFit.includes('printfit'),
   'كتاب غير كاتب: إلغاء الحرف المميز وحده يُحقن (1.46) بلا سكربت ملاءمة');
const heritage = E.printBookHTML(E.parseText('## باب\n\nنص', { title: 'ت' }), 'desert');
ok(!heritage.includes('printfit') && heritage.includes('@media print{'),
   'التراثي بقواعد الغلاف والفهرس المنفصلين بلا سكربت ملاءمة');

console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
