/* اختبار 1.27: مجلد حفظ PDF يُتذكّر فلا يظهر المنتقي في كل حفظ.
   جافا: إذن دائم صريح قراءة+كتابة، تحقق من الإذن المحفوظ قبل
   الحفظ التلقائي، commit فوري، لا نسيان للمجلد إلا عند
   SecurityException، استبدال ملف بنفس الاسم، إرفاق WebView
   التوليد بالنافذة. واجهة: الإعدادات تعرض المجلد الحالي وزر
   تغييره يعمل ويحدّث العرض. */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
const JAVA = fs.readFileSync(process.env.HOME +
  '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

ok(JAVA.includes('takePersistableUriPermission(tree, rw)'),
   'الإذن الدائم يُؤخذ صراحة قراءة+كتابة لا بأعلام النتيجة وحدها');
ok(JAVA.includes('getPersistedUriPermissions') && JAVA.includes('isWritePermission'),
   'تحقق من إذن الكتابة الدائم المحفوظ فعلًا');
ok(JAVA.includes('hasPersistedWrite(Uri.parse(saved))'),
   'الحفظ التلقائي مشروط بإذن كتابة دائم قائم');
ok(JAVA.includes('.putString("hullat.pdfSaveTree", tree.toString())') &&
   JAVA.includes('commit()'),
   'معرّف المجلد يُحفظ بـcommit فوري يبقى بعد إغلاق التطبيق');
ok(JAVA.includes('fromSaved && e instanceof SecurityException'),
   'لا يُنسى المجلد ولا يظهر المنتقي إلا عند فقد الإذن فعلًا');
ok(!/fromSaved\) \{\s*\/\* المجلد المحفوظ تعذّر/.test(JAVA),
   'أي خطأ آخر لا ينسى المجلد (لا منتقي في كل حفظ)');
ok(JAVA.includes('deleteSameNameChild(tree, name)'),
   'ملف سابق بنفس الاسم يُستبدل فلا يفشل الحفظ الثاني');
ok(JAVA.includes('addContentView(pv') && JAVA.includes('adapter.onLayout(attrs, attrs'),
   'WebView توليد PDF مرفق بالنافذة وتخطيطه بسمات كاملة');
ok(JAVA.includes('getSaveFolderName') && JAVA.includes('changeSaveFolder'),
   'جسر عرض مجلد الحفظ وتغييره من الإعدادات');

(async () => {
  const mem = {};
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  let folder = '';
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    setImmersive: () => {}, ttsStop: () => {},
    getSaveFolderName: () => folder,
    changeSaveFolder: cb => { folder = 'كتبي';
      setTimeout(() => w.HullatCallback(cb, true, folder), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;
  d.querySelector('#mainNav button[data-view="settings"]').click();
  await sleep(20);
  ok(d.getElementById('saveFolderName').textContent.includes('لم يُختَر مجلد بعد'),
     'الإعدادات تعلن غياب مجلد محفوظ أول مرة');
  d.getElementById('changeSaveFolder').click();
  await sleep(30);
  ok(d.getElementById('saveFolderName').textContent.includes('كتبي'),
     'بعد التغيير تعرض الإعدادات المجلد الحالي');
  ok(d.getElementById('toast').textContent.includes('مجلد الحفظ الآن: كتبي'),
     'إعلان تغيير المجلد');
  folder = 'كتبي';
  d.querySelector('#mainNav button[data-view="home"]').click();
  d.querySelector('#mainNav button[data-view="settings"]').click();
  await sleep(20);
  ok(d.getElementById('saveFolderName').textContent.includes('تلقائيًا في مجلد: كتبي'),
     'عودة للإعدادات تعرض المجلد المحفوظ محدّثًا');
  console.log(fail ? fail + ' FAIL' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
