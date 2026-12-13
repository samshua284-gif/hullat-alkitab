/* اختبار 1.29: غلاف كتاب الكاتب بترتيب Hilal — عنوان الكتاب أولًا،
   ثم «من تأليف الكاتب»، وتحتها اسم الكاتب، وبلا «نسخة منضدة بحلة
   الكتاب» نهائيًا، في القارئ وPDF، والقديم يتصلح عند الفتح والتصدير */
const fs = require('fs');
const path = require('path');
const E = require('../assets/www/js/engine.js');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };

const book = {
  writer: true, title: 'قصيده في مهجر', author: 'هلال الدرعي',
  kicker: 'من تأليف الكاتب', note: 'نُسخة مُنضَّدة بحُلّة الكتاب',
  titleStyle: { color: '#8a5a2b', size: 42 }, authorStyle: { color: '#8a6d4a', size: 23 },
  images: {}, chapters: [{ title: 'قصيده', blocks: [{ type: 'p', text: 'في مهجر' }] }]
};
for (const [name, html] of [['القارئ', E.renderBookHTML(book, 'desert')],
                            ['PDF', E.printBookHTML(book, 'desert')]]) {
  const cover = html.slice(html.indexOf('class="cover"'), html.indexOf('class="toc"'));
  const iL = cover.indexOf('>العنوان<'),
    iT = cover.indexOf('قصيده في مهجر'), iK = cover.indexOf('من تأليف الكاتب'),
    iA = cover.indexOf('هلال الدرعي');
  ok(iL >= 0 && iL < iT && iT < iK && iK < iA,
    name + ': «العنوان» ثم عنوان الكتاب ثم من تأليف الكاتب ثم اسم الكاتب (1.30)');
  ok(!cover.includes('منضدة') && !cover.includes('class="note"'),
    name + ': لا «نسخة منضدة بحلة الكتاب» على الغلاف');
  ok((cover.match(/class="orn"/g) || []).length === 2, name + ': الزخارف باقية بينها');
  ok(cover.includes('--wtc:#8a5a2b') && cover.includes('--wts:42px') &&
     cover.includes('--wac:#8a6d4a') && cover.includes('--was:23px'),
    name + ': ألوان وأحجام العنوان والكاتب كما اختارها');
}

/* كتاب كاتب بلا اسم كاتب: لا «من تأليف الكاتب» معلّقة بلا اسم */
const noAuthor = E.renderBookHTML({ ...book, author: '' }, 'desert');
ok(!noAuthor.includes('من تأليف الكاتب') && noAuthor.includes('قصيده في مهجر'),
  'بلا اسم كاتب يبقى العنوان وحده');

/* التراثي بغلافه المعتاد بلا تغيير */
const heritage = E.renderBookHTML(
  E.parseText('## باب\n\nنص', { title: 'المقامات', author: 'الهمذاني' }), 'desert');
const hCover = heritage.slice(heritage.indexOf('class="cover"'), heritage.indexOf('class="toc"'));
ok(hCover.indexOf('مِن عُيونِ الكتب') < hCover.indexOf('المقامات') &&
   hCover.includes('class="note"'), 'غلاف التراثي كما كان');

/* غلاف قديم قبل 1.29 (ترتيب اللقطة) يتصلح عند تصدير PDF */
const oldCover = '<div class="cover"><div class="frame">' +
  '<div class="kicker">من تأليف الكاتب</div><h1 class="wtitle">قصيده في مهجر</h1>' +
  '<div class="orn">✦ ❁ ✦</div><div class="author wauthor">هلال الدرعي</div>' +
  '<div class="orn">✦ ❁ ✦</div><div class="note">نُسخة مُنضَّدة بحُلّة الكتاب</div></div></div>';
const oldHtml = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><style></style></head><body>' +
  oldCover + '<div class="toc"><ol></ol></div>' +
  '<section class="writer-chapter"><p>في مهجر</p></section></body></html>';
const dom = new JSDOM(E.printFitHTML(oldHtml), { runScripts: 'dangerously' });
const fr = dom.window.document.querySelector('.cover .frame');
const texts = [...fr.children].map(el => el.textContent.trim());
ok(texts[0] === 'العنوان' && texts[1] === 'قصيده في مهجر' &&
   texts[3] === 'من تأليف الكاتب' && texts[4] === 'هلال الدرعي',
   'PDF القديم: «العنوان» فوق العنوان والترتيب الجديد عند التصدير: ' + texts.join(' | '));
ok(!fr.textContent.includes('منضدة') && !fr.querySelector('.note'),
  'PDF القديم: «نسخة منضدة» محذوفة عند التصدير');

/* القارئ يصلح الغلاف القديم عند الفتح (كإصلاح 1.17) */
const appJs = fs.readFileSync(path.join(__dirname, '../assets/www/js/app.js'), 'utf8');
ok(appJs.includes("frame.querySelector('.note')") &&
   appJs.includes('frame.insertBefore(h1, frame.firstChild)') &&
   appJs.includes('frame.insertBefore(kicker, author)'),
  'القارئ: الغلاف القديم يتصلح عند الفتح بلا إعادة تنضيد');
const writerJs = fs.readFileSync(path.join(__dirname, '../assets/www/js/writer.js'), 'utf8');
ok(!writerJs.includes("note: 'نُسخة"), 'التنضيد الجديد بلا ملحوظة نسخة منضدة أصلًا');

console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
