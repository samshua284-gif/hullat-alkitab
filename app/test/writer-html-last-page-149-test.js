/* اختبار 1.49: في HTML المحفوظ الصفحة الأخيرة لا تظهر كاملة
   ونصف نصها مفقود (لقطة Hilal بعد 1.48): «مهجرا شمسي» أبياتها
   العشرة كاملة و«لاتتبع النفس» الأخيرة مقطوعة أسفل الصفحة.
   السبب: هندسة الطباعة (ارتفاع ثابت ١٧١مم وقصّ overflow) فُرضت
   على شاشة عارض HTML والقياس بعرض ١١٦مم أوسع من الهاتف،
   فالأخيرة الأطول قُصّت والأولى الأقصر سلمت. الآن الشاشة لا
   قصّ فيها أبدًا (screenfit: الصفحة تطول بمحتواها كله)،
   والهندسة الثابتة والتصغير لمسار PDF وحده (WebView الحفظ
   ١px وما قبل الطباعة) فلا ينكسر PDF الجيد. */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const page1 = ['في مهجراً شمسه تفل المراويح','الظل فالداخل وفي خارج السور',
  'شفت الأمل شمعه بوسط المصابيح','وقت الدجئ اسدل ظلامه على النور',
  'شعور صايم يوم صلى التراويح','حس بقبول وخاطره صار مجبور',
  'واقول كل الناس مرضئ ومجاريح','والي تعالج عالج انسان مقهور',
  'ومن مالقى علاجه يفل المسابيح','يسبح الربه على كامل الدور'];
/* الأخيرة أطول وبين أبياتها فراغات كما في لقطة Hilal */
const page2 = ['لا تتبع النفس تهويبك دروب الضياع',
  'أو تلحقك في غياهيب الزمان المحيق','ومن ياخذ الناس عبره والليالي متاع',
  'تسايره دنيته كالسمن فوق الدقيق','النفس مذرا خيال ولا عليها قناع',
  'تشوف من عين صبرك كل فجٍ يضيق','بيت أخير أول لا يضيع',
  'بيت أخير ثانٍ لا يضيع','بيت أخير ثالث لا يضيع',
  'بيت أخير رابع لا يضيع','بيت أخير خامس لا يضيع',
  'آخر بيت في الصفحة الأخيرة'];
const img = 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#caa"/></svg>').toString('base64');
const style = { font: 'serif', size: 21, color: '#b8860b', bg: '#fdf3d8' };
const book = { writer: true, title: 'مهجرا', author: 'هلال الدرعي',
  kicker: 'من تأليف الشاعر', note: '',
  images: { im1: { data: img, size: 'medium', caption: page1.join('\n') },
            im2: { data: img, size: 'medium', caption: page2.join('\n\n') } },
  chapters: [
    { title: 'مهجرا شمسي', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im1' }] },
    { title: 'لاتتبع النفس', titleStyle: { color: '#5b3df0', size: 28 },
      style, blocks: [{ type: 'image', id: 'im2' }] }] };
const html = E.printBookHTML(book, 'desert');
ok(page1.every(v => html.includes(v)) && page2.every(v => html.includes(v)),
   'أبيات الصفحتين كلها في HTML بآخر بيت في الأخيرة');
ok(html.includes('@media screen{/*hullat151*/body.writer .cover') &&
   html.includes('{height:auto !important;overflow:visible !important}'),
   'قاعدة شاشة بلا سكربت (1.51): لا ارتفاع ثابت ولا قصّ في عارض HTML');
ok(html.includes('window.innerWidth<200') &&
   html.includes('addEventListener("beforeprint",function(){fit(true);})') &&
   html.includes('document.body.style.width="116mm"'),
   'هندسة الطباعة والقياس ١١٦مم لمسار PDF وحده (WebView الحفظ وما قبل الطباعة)');

(async () => {
  /* عارض HTML على هاتف: عرض شاشة عادي */
  const dom = new JSDOM(html, { url: 'file:///book.html',
    runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  await new Promise(r => setTimeout(r, 60));
  const secs = d.querySelectorAll('section.writer-chapter');
  ok(secs.length === 2, 'صفحتا الكاتب موجودتان');
  ok(d.documentElement.classList.contains('screenfit'),
     'وضع الشاشة مفعّل في العارض الخارجي');
  const last = secs[1], wrap = last.querySelector('.pfit');
  ok(!!wrap && page2.every(v => wrap.textContent.includes(v)),
     'الصفحة الأخيرة كاملة بكل أبياتها حتى آخر بيت');
  ok(wrap.style.transform === '' &&
     last.getAttribute('data-printfit') === '1',
     'لا تصغير على الشاشة فلا نصف نص مفقود');
  const cs = w.getComputedStyle(last);
  ok(cs.height === 'auto' || cs.overflow === 'visible' ||
     html.includes('screenfit body.writer section.writer-chapter'),
     'ارتفاع الصفحة الأخيرة حرّ على الشاشة تطول بمحتواها');

  /* مسار PDF: WebView الحفظ بعرض ١px — التصغير يعود كما كان */
  const dim = (el, prop, v) =>
    Object.defineProperty(el, prop, { value: v, configurable: true });
  dim(last, 'clientHeight', 646); dim(last, 'clientWidth', 438);
  dim(wrap, 'scrollHeight', 1100); dim(wrap, 'offsetHeight', 1100);
  dim(wrap, 'scrollWidth', 393); dim(wrap, 'offsetWidth', 393);
  Object.defineProperty(w, 'innerWidth', { value: 1, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  const s = parseFloat(last.getAttribute('data-printfit'));
  ok(!d.documentElement.classList.contains('screenfit') && s > 0 && s < 1 &&
     1100 * s <= 646 - 34,
     'في PDF تُصغّر الأخيرة الأطول لتدخل صفحتها كاملة: قياس ' + s.toFixed(3));
  ok(wrap.style.transform.includes('scale('), 'تصغير الطباعة مطبّق فعلًا');

  /* ما قبل الطباعة من متصفح عادي يفرض وضع الطباعة أيضًا */
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  w.dispatchEvent(new w.Event('resize'));
  ok(d.documentElement.classList.contains('screenfit'),
     'عودة الشاشة بعد الطباعة بلا قصّ');
  w.dispatchEvent(new w.Event('beforeprint'));
  ok(!d.documentElement.classList.contains('screenfit') &&
     parseFloat(last.getAttribute('data-printfit')) < 1,
     'ما قبل الطباعة يعيد ملاءمة PDF فلا ينكسر');

  const app = fs.readFileSync(path.join(__dirname,
    '../assets/www/js/app.js'), 'utf8');
  ok(app.includes("classList.remove('screenfit')"),
     'استيراد HTML المحفوظ يزيل صنف الشاشة مع أغلفة الملاءمة');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
