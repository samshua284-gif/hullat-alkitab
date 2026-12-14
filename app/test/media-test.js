/* اختبار صور وروابط «اكتب كتابك» */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mem = {};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.HTMLElement.prototype.scrollIntoView = function () {};
w.scrollTo = function () {};
w.Android = {
  storeGet: k => mem[k] || null,
  storeSet: (k, v) => { mem[k] = v; },
  readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
  ttsStop: () => {},
  pickImage: cb => setTimeout(() => w.HullatCallback(cb, true, PNG), 5),
  openUrl: (url, cb) => { mem.__opened = url; setTimeout(() => w.HullatCallback(cb, true, ''), 5); },
  saveHtmlPdf: (h, t, cb) => { mem.__printed = h; setTimeout(() => w.HullatCallback(cb, true, 'طُبع'), 5); }
};
for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
  w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
const d = w.document;

(async () => {
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'كتاب الصور والروابط';
  const ta = d.getElementById('wrPage');
  ta.innerHTML = 'فقرة قبل الصورة.<br><br>فقرة بعد الصورة.';
  const r0 = d.createRange();
  r0.setStart(ta.firstChild, 'فقرة قبل الصورة.'.length); r0.collapse(true);
  const sel0 = w.getSelection(); sel0.removeAllRanges(); sel0.addRange(r0);
  d.dispatchEvent(new w.Event('selectionchange'));
  d.getElementById('wrAddImage').click();
  await sleep(60);
  const fig = ta.querySelector('figure.wr-fig img');
  ok(!!fig && fig.src.startsWith('data:image/png'), 'الصورة ظاهرة فعليًا داخل صفحة الكتابة');
  ok(!ta.textContent.includes('[[صورة:'), 'لا كتابة غريبة [[صورة:..]] في مربع النص');
  const savedText = w.HullatWriter.pageText();
  ok(savedText.indexOf('[[صورة:') > savedText.indexOf('فقرة قبل') &&
     savedText.indexOf('[[صورة:') < savedText.indexOf('فقرة بعد'),
     'الصورة محفوظة في وسط الصفحة بين الفقرتين');
  const cap = d.querySelector('[data-cap]');
  ok(!!cap, 'حقل تعليق الصورة ظهر');
  cap.value = 'كثبان أدم وقت الغروب';
  cap.dispatchEvent(new w.Event('input'));
  const sizeSel = d.querySelector('[data-size]');
  sizeSel.value = 'medium';
  sizeSel.dispatchEvent(new w.Event('change'));
  await sleep(700);
  const saved = JSON.parse(mem['hullat.drafts']);
  const imgId = Object.keys(saved[0].images)[0];
  ok(saved[0].images[imgId].caption === 'كثبان أدم وقت الغروب' && saved[0].images[imgId].size === 'medium',
    'التعليق والحجم حُفظا مع المسودة');

  // رابط: تحديد كلمة وربطها + رفض صيغة خاطئة
  const linkLine = d.createTextNode('زر مكتبة التراث لمزيد من الكتب.');
  ta.appendChild(d.createElement('br')); ta.appendChild(linkLine);
  const start = linkLine.data.indexOf('مكتبة التراث');
  const r1 = d.createRange();
  r1.setStart(linkLine, start); r1.setEnd(linkLine, start + 'مكتبة التراث'.length);
  const sel1 = w.getSelection(); sel1.removeAllRanges(); sel1.addRange(r1);
  d.dispatchEvent(new w.Event('selectionchange'));
  d.getElementById('wrAddLink').click();
  ok(d.getElementById('wrLinkText').value === 'مكتبة التراث', 'نص الرابط من التحديد');
  d.getElementById('wrLinkUrl').value = 'ليس رابطًا';
  d.getElementById('wrLinkInsert').click();
  ok(!ta.textContent.includes(']('), 'الرابط الخاطئ رُفض');
  d.getElementById('wrLinkUrl').value = 'https://ar.wikisource.org';
  d.getElementById('wrLinkInsert').click();
  ok(w.HullatWriter.pageText().includes('[مكتبة التراث](https://ar.wikisource.org)'), 'الرابط أُدرج بترميزه');

  // تنضيد: صورة بتعليقها ورابط ملوّن في مواضعهما
  const book = w.HullatWriter.draftToBook();
  const types = book.chapters[0].blocks.map(b => b.type).join(',');
  ok(types.includes('image'), 'كتلة الصورة في الكتاب المنضّد: ' + types);
  d.getElementById('wrPdf').click();
  await sleep(60);
  ok(mem.__printed.includes('<figure') && mem.__printed.includes('كثبان أدم وقت الغروب'),
    'الصورة وتعليقها في HTML المصدَّر لـ PDF');
  ok(mem.__printed.includes('width:70%'), 'حجم الصورة المتوسط في التصدير');
  ok(mem.__printed.includes('<a href="https://ar.wikisource.org" class="extlink">مكتبة التراث</a>'),
    'الرابط ملوّن قابل للنقر في التصدير');

  // قراءة داخل التطبيق ونقر الرابط يفتح المتصفح
  d.getElementById('wrTypeset').click();
  await sleep(60);
  const link = d.querySelector('#bookBody a.extlink');
  ok(!!link, 'الرابط ظاهر في القارئ');
  ok(!!d.querySelector('#bookBody figure img'), 'الصورة ظاهرة في القارئ');
  link.click();
  await sleep(30);
  ok(mem.__opened === 'https://ar.wikisource.org/', 'نقر الرابط فتح المتصفح: ' + mem.__opened);

  console.log(fail ? '\n' + fail + ' FAILURES' : '\nALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
