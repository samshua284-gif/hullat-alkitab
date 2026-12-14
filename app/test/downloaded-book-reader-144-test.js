/* اختبار 1.44: كتاب منزّل من بحث «نص نظيف» ظهر عمودًا ضيقًا طويلًا
   بخط صغير وبلا أرقام صفحات (لقطتا Hilal). السبب: كشف «كتاب الكاتب»
   كان يبحث عن عبارة «من تأليف الكاتب/الشاعر» في أي موضع من HTML،
   فكتاب تراثي وردت العبارة في متنه دخل نمط صفحات الكاتب، وكل فقرة
   طويلة صارت «صفحة» تُصغَّر بملاءمة الشاشة فانكمش عرضها عمودًا
   ضيقًا في الوسط، ولا أرقام لأن صفحاته ليست writer-chapter.
   الآن: الكشف بنيوي فقط (body.writer أو section.writer-chapter أو
   عبارة الغلاف في عنصرها)، والكتاب المنزّل يُقرأ بعرض الصفحة
   الكامل تمريرًا، وشارة أرقام ظاهرة: صفحة كذا من كذا وفصل كذا. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* صفحات فرعية كثيرة على نمط ويكي مصدر، ومتنها فيه العبارة نفسها */
const longPara = 'والجزم بالمجازاة وخبرها كقولك إن تزرني أزرك فإن تكرمني أكرمك، ' +
  'وهذا الكتاب من تأليف الكاتب في النحو، وفيه بيان الشرط وجوابه والجزم بهما. ';
const PAGES = { 'الجمل في النحو': '== الفهرس ==\n* [[الجمل في النحو/باب الشرط]]\n' +
  '* [[الجمل في النحو/باب الجزم]]\n* [[الجمل في النحو/باب النداء]]' };
['باب الشرط', 'باب الجزم', 'باب النداء'].forEach((b, i) => {
  PAGES['الجمل في النحو/' + b] = longPara.repeat(30 + i * 10) +
    '\n\n' + longPara.repeat(20);
});
const HITS = [{ title: 'الجمل في النحو/باب الشرط', wordcount: 900 },
              { title: 'الجمل في النحو', wordcount: 20 }];

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    fetchUrl: (url, cb) => {
      const q = new URL(url).searchParams;
      let data;
      if (q.get('list') === 'search') data = { query: { search: HITS } };
      else if (q.get('list') === 'allpages') {
        const prefix = q.get('apprefix');
        data = { query: { allpages: Object.keys(PAGES)
          .filter(t => t.indexOf(prefix) === 0).map(t => ({ title: t })) } };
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
  const w = boot(mem);
  const d = w.document;

  /* تنزيل الكتاب من البحث كما فعل Hilal */
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'النحو';
  d.getElementById('wsGo').click();
  await sleep(60);
  const res = d.querySelector('#wsResults .result');
  ok(!!res, 'نتيجة البحث ظهرت');
  res.click();
  await sleep(120);

  ok(d.getElementById('view-reader').classList.contains('on'), 'الكتاب المنزّل فُتح في القارئ');
  const body = d.getElementById('bookBody');
  ok(!body.classList.contains('paged'),
    'الكتاب المنزّل لا يدخل نمط صفحات الكاتب رغم عبارة «من تأليف الكاتب» في متنه');
  ok(!body.querySelector('.wpage'),
    'لا صفحات مُصغَّرة بملاءمة الشاشة تضيّق العمود');
  ok(body.querySelectorAll('h2.ch').length === 3,
    'فصوله الثلاثة عناوين في التمرير: ' + body.querySelectorAll('h2.ch').length);
  const paras = body.querySelectorAll('p');
  ok(paras.length >= 6 && paras[0].textContent.length > 1000,
    'فقراته الطويلة كاملة في متن الصفحة لا مقصوصة');
  /* إضافة Hilal: لا فصل وحيد في صفحة وبقية الصفحة فراغ — عنوان
     الفصل يليه متنه متصلًا في التمرير نفسه */
  const heads = [...body.querySelectorAll('h2.ch')];
  ok(heads.every(h => h.nextElementSibling &&
      h.nextElementSibling.tagName === 'P' &&
      h.nextElementSibling.textContent.length > 500),
    'كل عنوان فصل يليه متنه متصلًا بلا صفحة فراغ بعده');
  const style = body.querySelector('style').textContent;
  ok(!/\.wpage|scale\(/.test(style), 'لا تصغير ملاءمة في أنماط القارئ لهذا الكتاب');

  /* أرقام الصفحات ظاهرة أثناء القراءة */
  const badge = d.getElementById('readerPageBadge');
  ok(!!badge, 'شارة أرقام الصفحات موجودة في القارئ');
  ok(badge && badge.classList.contains('on'), 'الشارة ظاهرة عند فتح الكتاب المنزّل');
  ok(badge && /صفحة\s*[٠-٩]+\s*من\s*[٠-٩]+/.test(badge.textContent),
    'الشارة تقول صفحة كذا من كذا: ' + (badge && badge.textContent));
  ok(badge && /الفصل\s*[٠-٩]+\s*من\s*٣/.test(badge.textContent),
    'الشارة تقول الفصل كذا من ٣: ' + (badge && badge.textContent));

  /* ترقيم الفهرس */
  ok(/counter\(/.test(style) && /\.toc/.test(style),
    'مداخل الفهرس مرقّمة بعدّاد');

  /* كتاب الكاتب الحقيقي يبقى صفحات تُقلَّب بأرقامها تحتها */
  const mem2 = {};
  const w2 = boot(mem2);
  const d2 = w2.document;
  d2.querySelector('[data-view="write"]').click();
  d2.getElementById('wrNew').click();
  await sleep(30);
  const title = d2.getElementById('wrTitle');
  if (title) { title.value = 'مهجرا'; title.dispatchEvent(new w2.Event('input', { bubbles: true })); }
  const author = d2.getElementById('wrAuthor');
  if (author) { author.value = 'هلال الدرعي'; author.dispatchEvent(new w2.Event('input', { bubbles: true })); }
  const page = d2.getElementById('wrPage');
  if (page) { page.innerHTML = 'في مهجراً شمسه تفل المراويح'; page.dispatchEvent(new w2.Event('input', { bubbles: true })); }
  await sleep(700);
  const typeset = d2.getElementById('wrTypeset') || d2.getElementById('wrTypeset2');
  ok(!!typeset, 'زر تنضيد كتاب الكاتب موجود');
  if (typeset) typeset.click();
  await sleep(80);
  const body2 = d2.getElementById('bookBody');
  ok(body2.classList.contains('paged'), 'كتاب الكاتب الحقيقي ما زال صفحات تُقلَّب');
  ok(!!body2.querySelector('.wpage-num'), 'رقم صفحة الكاتب ظاهر تحت صفحته');
  const badge2 = d2.getElementById('readerPageBadge');
  ok(!badge2 || !badge2.classList.contains('on'),
    'شارة التمرير لا تزاحم أرقام صفحات الكاتب');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
