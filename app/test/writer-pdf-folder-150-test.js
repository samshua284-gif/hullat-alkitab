/* اختبار 1.50: «حفظ كملف PDF» من «اكتب كتابك» بمسار مجلد الحفظ
   المحفوظ نفسه كالمكتبة — لا قائمة طباعة تطلب تحديد المجلد كل مرة.
   حفظان متتاليان من اكتب كتابك يذهبان لـsaveHtmlPdf وحده، والجسر
   لا يعرف printHtml أصلًا، والمجلد المحفوظ بإذن كتابة دائم يُستعمل
   تلقائيًا فلا منتقي إلا أول مرة أو عند فقد الإذن فعلًا. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
const JAVA = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mem = {};
const calls = [];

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
  /* محاكاة الجسر: مجلد محفوظ من أول مرة، فكل حفظ ينجح تلقائيًا
     في المجلد نفسه دون منتقي — كما يفعل savePdfFileToPhone */
  saveHtmlPdf: (h, t, cb) => {
    calls.push({ h, t });
    setTimeout(() => w.HullatCallback(cb, true,
      'حُفظ الكتاب في مجلدك المختار: ' + t + '.pdf'), 5);
  },
  getSaveFolderName: () => 'كتبي',
  changeSaveFolder: cb => setTimeout(() => w.HullatCallback(cb, true, 'كتبي'), 5)
};
for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
  w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));

(async () => {
  const d = w.document;
  d.querySelector('[data-view="write"]').click();
  d.getElementById('wrNew').click();
  d.getElementById('wrTitle').value = 'مهجرا';
  d.getElementById('wrPage').innerHTML = 'في مهجرا شمسه تفل المراويح';
  d.getElementById('wrPage').dispatchEvent(new w.Event('input'));
  await sleep(50);

  /* حفظ أول من زر نهاية الصفحات الأعلى، وثانٍ من الزر المكرر أسفل */
  d.getElementById('wrPdf').click();
  await sleep(30);
  ok(calls.length === 1 && calls[0].t === 'مهجرا',
     'الحفظ الأول من اكتب كتابك عبر saveHtmlPdf باسم الكتاب');
  ok(d.getElementById('toast').textContent.includes('حُفظ الكتاب في مجلدك المختار'),
     'إعلان الحفظ في المجلد المختار');
  d.getElementById('wrPdfEnd').click();
  await sleep(30);
  ok(calls.length === 2 && calls[1].t === 'مهجرا',
     'الحفظ الثاني المتتالي بالمسار نفسه بلا منتقي ثانٍ');
  ok(calls.every(c => c.h.includes('printfit')),
     'HTML المحفوظ بملاءمة صفحات الكاتب كالتنضيد');

  /* لا مسار طباعة نظام باقيًا في الواجهة ولا الجسر */
  const js = ['app.js', 'writer.js'].map(f =>
    fs.readFileSync(path.join(WWW, 'js', f), 'utf8')).join('\n');
  ok(!js.includes('printHtml'), 'الواجهة لا تستدعي printHtml من أي مكان');
  ok((js.match(/saveHtmlPdf/g) || []).length >= 3,
     'مكتبتي واكتب كتابك والقارئ كلها على saveHtmlPdf');
  ok(!/void printHtml\(/.test(JAVA), 'الجسر حذف printHtml فلا رجوع لقائمة الطباعة');

  /* المجلد المحفوظ: إذن دائم يُتحقق منه، والمنتقي وحده عند غيابه */
  ok(/saved != null && hasPersistedWrite\(Uri\.parse\(saved\)\)/.test(JAVA) &&
     /savePdfIntoTree\(Uri\.parse\(saved\)/.test(JAVA),
     'مجلد محفوظ بإذن كتابة دائم: حفظ تلقائي بلا منتقي');
  ok(/takePersistableUriPermission/.test(JAVA),
     'الإذن الدائم يُؤخذ عند اختيار المجلد أول مرة');
  ok(/getPersistedUriPermissions/.test(JAVA),
     'التحقق من بقاء إذن الكتابة الدائم فعلًا قبل الحفظ التلقائي');

  /* الإعدادات تعرض المجلد الحالي وتغييره */
  ok(!!d.getElementById('saveFolderName') && !!d.getElementById('changeSaveFolder'),
     'الإعدادات: عرض مجلد الحفظ الحالي وزر تغييره');

  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
