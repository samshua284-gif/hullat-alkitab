/* اختبار 1.45: عيبا Hilal بعد 1.44 — شارة «صفحة ١٦١ من ٢٢٧ ·
   الفصل ١١٨ من ١٧٧» في الأسفل لا تختفي فتحجب آخر سطر، وحرف
   الفاء في «فصل: عليك من العمل ما تطيق» كبير ملوّن عن بقية
   العنوان. السببان: الشارة بلا مؤقّت إخفاء، و«فصل:» بلا «ال»
   وبنقطتين فات كشف العناوين فصار أول فقرة وأصابه الحرف الأول
   المميز. الآن الشارة تختفي وحدها بعد ٢٫٥ ثانية وتعود عند
   التمرير، و«فصل:…» عنوان فصل متناسق الحروف، والكتاب المنزّل
   قبل 1.45 يتصلح عند فتحه وتصدير PDF. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const longPara = 'ينبغي للعاقل ألا يقدم على العزائم حتى يزن نفسه هل يطيقها، ' +
  'ويحرب نفسه في ركوب بعضها سرا من الخلق فإنه لا يأمن أن يرى في حالة لا يصبر عليها. ';
const PAGES = { 'الجمل في النحو': '== الفهرس ==\n* [[الجمل في النحو/باب العمل]]' };
PAGES['الجمل في النحو/باب العمل'] =
  'فصل: عليك من العمل ما تطيق\n\n' + longPara.repeat(20) +
  '\n\nفصل: تفاوت الناس في تقبل المواعظ\n\n' + longPara.repeat(20);
const HITS = [{ title: 'الجمل في النحو/باب العمل', wordcount: 900 },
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
  /* المحرك: «فصل:…» عنوان فصل، ولا حرف مميز عليه في PDF القديم */
  const mem0 = {};
  const w0 = boot(mem0);
  const E = w0.HullatEngine || w0.E;
  ok(!!E, 'المحرك متاح للاختبار');
  if (E) {
    ok(E.headingOf('فصل: عليك من العمل ما تطيق') === 'فصل: عليك من العمل ما تطيق',
      '«فصل:…» يُكشف عنوان فصل');
    const book = E.parseText('فصل: عليك من العمل ما تطيق\n\n' + longPara.repeat(5),
      { title: 'كتاب', author: 'مؤلف' });
    const html = E.renderBookHTML(book, 'desert');
    ok(!/<p class="first">فصل/.test(html),
      'لا فقرة أولى بحرف مميز تبدأ بـ«فصل» في التنضيد الجديد');
    ok(/<h2 class="ch"[^>]*>فصل: عليك/.test(html),
      '«فصل: عليك…» عنوان فصل h2 متناسق الحروف');
    const old = '<html><body><p class="first">فصل: عليك من العمل ما تطيق</p>' +
      '<p class="first">ينبغي للعاقل ألا يقدم</p></body></html>';
    const fixed = E.printFitHTML(old);
    ok(fixed.includes('p.first::first-letter{font-size:inherit !important'),
      'PDF كتاب قديم: قاعدة إلغاء الحرف المميز محقونة (1.46)');
    ok(!fixed.includes('font-size:1.7rem'),
      'لا حرف مميز على أي فقرة في PDF — أول حرف كغيره');
  }

  /* تنزيل الكتاب من البحث كما فعل Hilal */
  const mem = {};
  const w = boot(mem);
  const d = w.document;
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'النحو';
  d.getElementById('wsGo').click();
  await sleep(60);
  const res = d.querySelector('#wsResults .result');
  ok(!!res, 'نتيجة البحث ظهرت');
  res.click();
  await sleep(150);
  const body = d.getElementById('bookBody');
  ok(d.getElementById('view-reader').classList.contains('on'),
    'الكتاب المنزّل فُتح في القارئ');
  const heads = [...body.querySelectorAll('h2.ch')].map(h => h.textContent);
  ok(heads.some(t => t.indexOf('فصل: عليك من العمل ما تطيق') >= 0),
    '«فصل: عليك…» عنوان فصل في القارئ: ' + heads.join(' | '));
  ok(![...body.querySelectorAll('p.first')]
      .some(p => /^\s*(فصل|باب)\s*[:：]/.test(p.textContent)),
    'لا فاء كبيرة ملوّنة: لا p.first تبدأ بـ«فصل:» في القارئ');

  /* الشارة تظهر ثم تختفي وحدها، وتعود عند التمرير */
  const badge = d.getElementById('readerPageBadge');
  ok(badge && badge.classList.contains('on'),
    'شارة الصفحة ظاهرة عند الفتح: ' + (badge && badge.textContent));
  await sleep(1000);
  ok(badge.classList.contains('on'), 'الشارة باقية بعد ثانية');
  await sleep(1900);
  ok(!badge.classList.contains('on'),
    'الشارة اختفت وحدها بعد نحو ٢٫٥ ثانية فلا تحجب آخر سطر');
  w.dispatchEvent(new w.Event('scroll'));
  await sleep(30);
  ok(badge.classList.contains('on'), 'الشارة عادت عند التمرير');
  await sleep(2700);
  ok(!badge.classList.contains('on'), 'واختفت وحدها من جديد بعد التمرير');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
