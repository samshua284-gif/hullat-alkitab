/* اختبار 1.48: أبيات الشعر تصل كاملة بعد الحفظ في HTML وPDF —
   صفحة «مهجرا شمسي» بصورة و١٠ أبيات في تعليقها كاللقطة كان آخر
   بيتين مقطوعين: القياس بعرض الشاشة/WebView الحفظ (١px) صغّر
   بقياس خاطئ فإذا اتسع تخطيط الطباعة كبرت الصورة وقصّ overflow
   آخر الأبيات. الآن القياس بعرض طباعة A5 (١١٦مم) حتمًا، وقيد
   الصورة ٣٨مم باقٍ، وهامش أمان، وإعادة قياس عند الصور والخطوط،
   وHTML المحفوظ يخرج بسكربت الملاءمة نفسه. توليد PDF الفعلي
   قِيس خارجيًا بـWeasyPrint: كان ٨ أبيات من ١٠ فصار ١٠ في ٣
   صفحات (غلاف وفهرس وصفحة) بلا صفحة زائدة. */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const verses = ['في مهجراً شمسه تفل المراويح','الظل فالداخل وفي خارج السور',
  'شفت الأمل شمعه بوسط المصابيح','وقت الدجئ اسدل ظلامه على النور',
  'شعور صايم يوم صلى التراويح','حس بقبول وخاطره صار مجبور',
  'واقول كل الناس مرضئ ومجاريح','والي تعالج عالج انسان مقهور',
  'ومن مالقى علاجه يفل المسابيح','يسبح الربه على كامل الدور'];
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const book = { writer: true, title: 'مهجرا', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im1: { data: img, size: 'medium', caption: verses.join('\n') } },
  chapters: [{ title: 'مهجرا شمسي', titleStyle: { color: '#5b3df0', size: 28 },
    style: { font: 'serif', size: 21, color: '#b8860b', bg: '#fdf3d8' },
    blocks: [{ type: 'image', id: 'im1' }] }] };
const html = E.printBookHTML(book, 'desert');
ok(verses.every(v => html.includes(v)), 'الأبيات العشرة كلها في HTML المنضّد بآخر بيتين');
ok(html.includes('max-height:38mm') && !html.includes('maxHeight="none"'),
   'قيد ارتفاع الصورة في الطباعة باقٍ لا يُرفع فتدفع الأبيات خارجًا');
ok(html.includes('document.body.style.width="116mm"') &&
   html.includes('html.printfit body{max-width:116mm'),
   'القياس بعرض طباعة A5 (١١٦مم) حتمًا لا بعرض الشاشة أو WebView الحفظ');
ok(html.includes('if(s<1)s*=0.97') && html.includes('document.fonts.ready') &&
   html.includes('addEventListener("load",function(){fit(pm);})') &&
   html.includes('addEventListener("resize",function(){fit();})'),
   'هامش أمان ٣٪ وإعادة قياس عند تحميل الصور والخطوط وتغيّر الحجم');
ok(E.printFitHTML(html) === html.replace('</head>',
   '<style>p.first::first-letter{font-size:inherit !important;color:inherit !important;font-weight:inherit !important}</style></head>') ||
   (E.printFitHTML(html).match(/data-printfit/g) || []).length ===
   (html.match(/data-printfit/g) || []).length,
   'إعادة تصدير HTML المحفوظ لا تحقن سكربت الملاءمة مرتين');

/* محاكاة قياس: محتوى طبيعي ٩٠٠ في صفحة ٦٤٦ — القياس المصغّر
   بهامش الأمان يدخل كله فلا يُقصّ آخر بيت */
(async () => {
  const dom = new JSDOM(html, { url: 'file:///book.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  await new Promise(r => setTimeout(r, 60));
  const sec = d.querySelector('section.writer-chapter');
  const wrap = sec.querySelector('.pfit');
  ok(!!wrap && verses.every(v => wrap.textContent.includes(v)),
     'سكربت الملاءمة لفّ محتوى الصفحة والأبيات العشرة داخله');
  const dim = (el, prop, v) =>
    Object.defineProperty(el, prop, { value: v, configurable: true });
  dim(sec, 'clientHeight', 646); dim(sec, 'clientWidth', 438);
  dim(wrap, 'scrollHeight', 900); dim(wrap, 'offsetHeight', 900);
  dim(wrap, 'scrollWidth', 393); dim(wrap, 'offsetWidth', 393);
  /* وضع الطباعة كما في WebView حفظ PDF (١px): منذ 1.49 الشاشة
     العادية لا تصغّر ولا تقصّ، والتصغير للطباعة وحدها */
  Object.defineProperty(w, 'innerWidth', { value: 1, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  const s = parseFloat(sec.getAttribute('data-printfit'));
  const availH = 646 - 34; /* حشوات jsdom صفر + احتياطي الرقم */
  ok(s > 0 && s < 1 && 900 * s <= availH,
     'المحتوى الطويل صُغّر بهامش أمان ليدخل كله: قياس ' + s.toFixed(3) +
     ' وارتفاعه ' + Math.round(900 * s) + ' داخل ' + availH);
  ok(wrap.style.transform.includes('scale('), 'التصغير مطبّق فعلًا على محتوى الصفحة');

  const app = fs.readFileSync(path.join(__dirname,
    '../assets/www/js/app.js'), 'utf8');
  ok((app.match(/printFitHTML\(html\)/g) || []).length >= 2 &&
     app.includes('printFitHTML(cur.html)'),
     'HTML المحفوظ من المكتبة والتصدير يخرج بملاءمة صفحاته كـPDF');
  ok(app.includes("classList.remove('printfit')") && app.includes("querySelectorAll('.pfit')"),
     'استيراد HTML المحفوظ يفكّ أغلفة الملاءمة فلا يصغّر مرتين');
  ok(app.includes('if (s < 1) s *= 0.99') && app.includes('document.fonts.ready'),
     'قارئ الصفحات بهامش أمان وإعادة ملاءمة عند استقرار الخطوط');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
