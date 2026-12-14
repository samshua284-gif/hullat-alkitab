/* اختبار 1.42: «نص نظيف» — بحث «النحو» كان يعيد صفحات فرعية قصيرة
   وفهارس، والضغط ينزّل الصفحة وحدها، وتنظيف الويكي يحذف قالب
   الأبيات فيضيع المتن (غلاف وفهرس «بداية الكتاب» فارغ في لقطات
   Hilal). الآن النتائج تُجمَع تحت الكتاب الأم، والضغط ينزّل الكتاب
   كاملًا بصفحاته الفرعية فصولًا، والقصير حقًا يُعرض متنه كاملًا */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* بيانات محاكاة على نمط لقطات Hilal وويكي مصدر الحقيقي */
const PAGES = {
  'الجمل في النحو':
    '{{ترويسة|العنوان=الجمل في النحو|المؤلف=الخليل بن أحمد}}\n' +
    '== الفهرس ==\n* [[الجمل في النحو/المقدمة]]\n' +
    '* [[الجمل في النحو/تفسير الياءات]]\n' +
    '* [[الجمل في النحو/باب لم يظهر في البحث]]\n[[تصنيف:نحو]]',
  'الجمل في النحو/المقدمة':
    '{{ترويسة|العنوان=المقدمة}}\nهذا متن المقدمة في النحو، كلام طويل ' +
    'يشرح أصول الجمل وأقسام الكلام شرحًا وافيًا لا يختصر.\n\n' +
    'فقرة ثانية من المقدمة فيها تفصيل الاسم والفعل والحرف.',
  'الجمل في النحو/تفسير الياءات':
    'هذا متن تفسير الياءات كاملًا، فيه بيان ياء الإضافة وياء النسب ' +
    'وأحكامهما في أواخر الأسماء والأفعال بيانًا مفصلًا.',
  'الجمل في النحو/باب لم يظهر في البحث':
    'هذا متن باب لم يظهر في نتائج البحث أصلًا، لكنه من صفحات الكتاب ' +
    'الفرعية فيجب أن ينزل مع الكتاب كاملًا لا أن يضيع.',
  'تشبه في النحو بالأخفش':
    '{{ترويسة|العنوان=تشبه في النحو بالأخفش|المؤلف=كشاجم}}\n' +
    '{{أبيات|تشبهت في النحو بالأخفش * فصرت في الناس كالأعمش|' +
    'بيت ثان من القصيدة هنا * وشطره الثاني يليه}}\n[[تصنيف:كشاجم]]'
};
const HITS = [
  { title: 'مقدمة في النحو (1961)', wordcount: 45 },
  { title: 'الجمل في النحو/المقدمة', wordcount: 102 },
  { title: 'تشبه في النحو بالأخفش', wordcount: 43 },
  { title: 'الجمل في النحو/تفسير الياءات', wordcount: 153 },
  { title: 'الجمل في النحو', wordcount: 20 }
];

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
    ttsStop: () => {}, setImmersive: () => {},
    fetchUrl: (url, cb) => {
      const u = new URL(url);
      const q = u.searchParams;
      let data;
      if (q.get('list') === 'search') {
        data = { query: { search: HITS } };
      } else if (q.get('list') === 'allpages') {
        const prefix = q.get('apprefix');
        data = { query: { allpages: Object.keys(PAGES)
          .filter(t => t.indexOf(prefix) === 0)
          .map(t => ({ title: t })) } };
      } else {
        const titles = (q.get('titles') || '').split('|');
        data = { query: { pages: titles.map(t => PAGES[t] != null
          ? { title: t, revisions: [{ slots: { main: { content: PAGES[t] } } }] }
          : { title: t, missing: true }) } };
      }
      setTimeout(() => w.HullatCallback(cb, true, JSON.stringify(data)), 1);
    }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  const WS = w.HullatWikisource;

  /* تنظيف الويكي: قالب الأبيات متنُه باقٍ، والترويسة والتصنيف ذاهبان */
  const poem = WS.cleanWikitext(PAGES['تشبه في النحو بالأخفش']);
  ok(poem.includes('تشبهت في النحو بالأخفش') && poem.includes('بيت ثان من القصيدة') &&
     !poem.includes('ترويسة') && !poem.includes('تصنيف'),
     'قالب الأبيات يُحفظ متنه ولا يضيع مع الترويسة والتصنيف');

  /* التجميع: الصفحات الفرعية تحت كتابها الأم، والكامل أولًا */
  const groups = WS.groupHits(HITS, 'النحو');
  ok(groups[0].root === 'الجمل في النحو' && groups[0].hits.length === 3 &&
     groups[0].words === 275,
     'نتائج «النحو» مجمّعة: «الجمل في النحو» كتابًا كاملًا أولًا بثلاث صفحات');

  /* بحث فعلي بالنقر: لا صفحة فرعية وحدها في النتائج */
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'النحو';
  d.getElementById('wsGo').click();
  await sleep(30);
  const cards = [...d.querySelectorAll('#wsResults .result')];
  ok(cards.length === 3 && cards[0].textContent.includes('الجمل في النحو') &&
     cards[0].textContent.includes('الكتاب كاملًا') &&
     !cards.some(c => c.textContent.includes('الجمل في النحو/')),
     'النتائج ثلاثة كتب لا صفحات فرعية قصيرة وحدها');

  /* ضغط الكتاب: ينزل كاملًا بصفحاته كلها فصولًا بمتنها */
  cards[0].click();
  await sleep(60);
  let books = JSON.parse(mem['hullat.books'] || '[]');
  let book = books.find(b => b.title === 'الجمل في النحو');
  ok(!!book && book.html.includes('متن المقدمة في النحو') &&
     book.html.includes('متن تفسير الياءات كاملًا') &&
     book.html.includes('باب لم يظهر في نتائج البحث أصلًا'),
     'الكتاب نزل كاملًا: المقدمة وتفسير الياءات وحتى الصفحة غير الظاهرة في البحث');
  ok(book.html.includes('المقدمة') && book.html.includes('تفسير الياءات') &&
     (book.html.match(/class="ch"/g) || []).length >= 3,
     'صفحاته الفرعية فصول في الفهرس لا غلاف وفهرس فارغ');
  ok(!/بداية الكتاب<\/a>/.test(book.html) ||
     book.html.includes('متن المقدمة'),
     'لا «بداية الكتاب» فارغة وحدها');

  /* القصير حقًا: قصيدة الأخفش تُعرض أبياتها كاملة لا فارغة */
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'النحو';
  d.getElementById('wsGo').click();
  await sleep(30);
  const poemCard = [...d.querySelectorAll('#wsResults .result')]
    .find(c => c.textContent.includes('تشبه في النحو بالأخفش'));
  poemCard.click();
  await sleep(60);
  books = JSON.parse(mem['hullat.books'] || '[]');
  book = books.find(b => b.title === 'تشبه في النحو بالأخفش');
  ok(!!book && book.html.includes('تشبهت في النحو بالأخفش') &&
     book.html.includes('بيت ثان من القصيدة هنا'),
     'القصير حقًا متنه القصير كامل في مكتبته لا فارغ');

  /* غلاف مربع المكتبة: «الجمل في اللغه» كاملًا لا «الجمل في» فقط،
     والعنوان الطويل خطه أصغر تلقائيًا ويلتف داخل المربع */
  const mem2 = { 'hullat.books': JSON.stringify([
    { id: 'u1', title: 'الجمل في اللغه', author: 'هلال الدرعي', html: '<p>متن</p>' },
    { id: 'u2', title: 'مقامات بديع الزمان الهمذاني صياغة معاصرة جدًا', author: '', html: '<p>متن</p>' },
    { id: 'u3', title: 'كتاب مستورد بعنوان طويل جدًا يتجاوز المربع', author: '', kind: 'pdf', pages: 9 }
  ]) };
  const w2 = boot(mem2), d2 = w2.document;
  const covers = [...d2.querySelectorAll('.bookcover')];
  const c1 = covers.find(c => c.textContent.includes('الجمل'));
  ok(!!c1 && c1.textContent.includes('الجمل في اللغه'),
     'غلاف «الجمل في اللغه» يظهر كاملًا بكلمة «اللغه»');
  const c2 = covers.find(c => c.textContent.includes('صياغة'));
  const size2 = parseFloat(c2.querySelector('span').style.fontSize);
  const size1 = parseFloat(c1.querySelector('span').style.fontSize);
  ok(c2.textContent.includes('مقامات بديع الزمان الهمذاني صياغة معاصرة جدًا') &&
     size2 < size1,
     'العنوان الطويل كامل على الغلاف وبخط أصغر تلقائيًا (' + size1 + ' ← ' + size2 + ')');
  const c3 = covers.find(c => c.textContent.includes('مستورد'));
  ok(!!c3 && c3.textContent.includes('يتجاوز المربع'),
     'غلاف المستورد عنوانه كامل أيضًا');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
