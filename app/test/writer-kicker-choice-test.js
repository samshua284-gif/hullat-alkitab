/* اختبار 1.41: مربع اختياري مع اسم الكاتب — «من تأليف الكاتب»
   أو «من تأليف الشاعر» — يظهر المختار في أول صفحة بعد التنضيد
   (الغلاف) في القارئ وPDF، ويُحفظ مع المسودة، والقديمة تبقى
   «من تأليف الكاتب» حتى يغيّرها، وإعادة التنضيد تطبّق اختياره */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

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
    saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}
function coverOrder(html, phrase) {
  const cover = html.slice(html.indexOf('class="cover"'), html.indexOf('class="toc"'));
  const iL = cover.indexOf('>العنوان<'), iT = cover.indexOf('مهجرا'),
    iK = cover.indexOf(phrase), iA = cover.indexOf('هلال الدرعي');
  return iL >= 0 && iL < iT && iT < iK && iK < iA &&
    (cover.match(/class="orn"/g) || []).length === 2;
}

(async () => {
  const mem = {};
  let w = boot(mem), d = w.document;
  const draft = () => JSON.parse(mem['hullat.drafts'])[0];
  const radio = v => d.querySelector('input[name="wrKicker"][value="' + v + '"]');
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'مهجرا';
  d.getElementById('wrAuthor').value = 'هلال الدرعي';
  const ed = d.getElementById('wrPage');
  ed.innerHTML = 'في مهجراً شمسه تفل المراويح.';
  ed.dispatchEvent(new w.Event('input', { bubbles: true }));

  ok(radio('من تأليف الكاتب') && radio('من تأليف الشاعر'),
     'الاختياران ظاهران تحت اسم الكاتب');
  ok(radio('من تأليف الكاتب').checked && !radio('من تأليف الشاعر').checked,
     'الافتراضي «من تأليف الكاتب»');
  let book = w.HullatWriter.draftToBook();
  ok(book.kicker === 'من تأليف الكاتب' &&
     coverOrder(w.HullatEngine.renderBookHTML(book, 'desert'), 'من تأليف الكاتب') &&
     coverOrder(w.HullatEngine.printBookHTML(book, 'desert'), 'من تأليف الكاتب'),
     'الغلاف قارئًا وPDF: العنوان، مهجرا، من تأليف الكاتب، هلال الدرعي');

  /* اختيار الشاعر بالنقر الفعلي: يُحفظ ويظهر بعد إعادة التنضيد */
  radio('من تأليف الشاعر').click();
  ok(radio('من تأليف الشاعر').checked && draft().kicker === 'من تأليف الشاعر',
     'نقرة «من تأليف الشاعر» حُفظت مع المسودة');
  book = w.HullatWriter.draftToBook();
  const rHtml = w.HullatEngine.renderBookHTML(book, 'desert');
  const pHtml = w.HullatEngine.printBookHTML(book, 'desert');
  ok(book.kicker === 'من تأليف الشاعر' &&
     coverOrder(rHtml, 'من تأليف الشاعر') && coverOrder(pHtml, 'من تأليف الشاعر') &&
     !rHtml.includes('من تأليف الكاتب') && !pHtml.includes('من تأليف الكاتب'),
     'إعادة التنضيد: «من تأليف الشاعر» في الغلاف قارئًا وPDF ولا أثر للكاتب');

  /* إعادة فتح التطبيق والمسودة: الاختيار باقٍ معلّمًا */
  w = boot(mem); d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.querySelector('#draftsBox .result').click();
  ok(d.querySelector('input[name="wrKicker"][value="من تأليف الشاعر"]').checked,
     'بعد إعادة الفتح اختيار الشاعر باقٍ');
  ok(w.HullatWriter.draftToBook().kicker === 'من تأليف الشاعر',
     'وتنضيده بعد إعادة الفتح بالشاعر');

  /* الرجوع للكاتب يطبّق كذلك */
  d.querySelector('input[name="wrKicker"][value="من تأليف الكاتب"]').click();
  ok(draft().kicker === 'من تأليف الكاتب' &&
     w.HullatWriter.draftToBook().kicker === 'من تأليف الكاتب',
     'الرجوع إلى «من تأليف الكاتب» محفوظ ومطبّق');

  /* مسودة قديمة بلا اختيار: تبقى «من تأليف الكاتب» كما هي */
  const old = JSON.parse(mem['hullat.drafts']);
  delete old[0].kicker;
  old[0].pages = [old[0].pages[0], old[0].pages[0], old[0].pages[0]];
  mem['hullat.drafts'] = JSON.stringify(old);
  w = boot(mem); d = w.document;
  d.querySelector('[data-view="write"]').click();
  const draftLine = d.querySelector('#draftsBox .result .d').textContent;
  ok(draftLine.includes('٣ صفحات') && !draftLine.includes('٣٠') &&
     !draftLine.includes('·'),
     'سطر المسودة «٣ صفحات» بلا نقطة تُقرأ صفرًا: ' + draftLine);
  d.querySelector('#draftsBox .result').click();
  ok(d.querySelector('input[name="wrKicker"][value="من تأليف الكاتب"]').checked &&
     w.HullatWriter.draftToBook().kicker === 'من تأليف الكاتب',
     'المسودة القديمة بلا اختيار تبقى «من تأليف الكاتب»');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
