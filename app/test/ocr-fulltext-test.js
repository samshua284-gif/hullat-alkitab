/* اختبار 1.7: نص OCR كامل لا مقطوع، عدّاد، عرض من الأول، فواصل صفحات،
   أسطر قصيرة حقيقية باقية، هراء الأرقام ما زال محذوفًا، قصّ هوامش PDF */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  const java = fs.readFileSync(process.env.HOME +
    '/workspace/hullat-alkitab/app/java/com/hullat/alkitab/MainActivity.java', 'utf8');
  ok(html.includes('id="mkCount"'), 'عدّاد نص الكتاب موجود');
  ok(/#mkText\{height:50vh/.test(css), 'مربع نص الكتاب كبير بملء الشاشة تقريبًا');
  ok(/conf >= 10f/.test(java) && !/conf >= 30f/.test(java), 'عتبة ثقة OCR صارت 10 لا 30');
  ok(java.includes('نهاية الصفحة'), 'فواصل صفحات في دمج OCR');
  ok(java.includes('trimWhiteMargins'), 'قصّ هوامش صفحة PDF البيضاء في الجسر');

  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  const mem = {};
  let ocrPayload = null;
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    pickImagesOcr: cb => setTimeout(() => w.HullatCallback(cb, true, ocrPayload), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document, A = w.HullatApp, ta = d.getElementById('mkText');

  /* تنظيف: سطر قصير حقيقي يبقى، هراء الأرقام يُحذف، فاصل الصفحة يبقى */
  const cleaned = A.cleanOcrText(
    'بلغت\nهه 3335: مه اترتا خذدذدذد1د1د2_2021_ذ_1111111 1\n' +
    'حدثنا عيسى بن هشام قال خرجت إلى بلخ\n—— نهاية الصفحة 1 ——\n' +
    'صديّق ومحمد\n## صفحة جرح الزمن يبكي لها');
  ok(cleaned.includes('بلغت'), 'سطر الكلمة الواحدة الحقيقية بقي');
  ok(!/3335|111111/.test(cleaned), 'هراء الأرقام ما زال محذوفًا');
  ok(cleaned.includes('نهاية الصفحة'), 'فاصل الصفحة بقي في المحرر');
  ok(cleaned.includes('صديّق ومحمد'), 'سطر قصير من لقطة Hilal بقي');

  /* فاصل الصفحة لا يدخل الكتاب المنضّد */
  const book = w.HullatEngine.parseText(cleaned, { title: 'اختبار' });
  const bookText = JSON.stringify(book.chapters);
  ok(!bookText.includes('نهاية الصفحة'), 'فاصل الصفحة لا يدخل الكتاب');
  ok(bookText.includes('حدثنا عيسى'), 'المتن دخل الكتاب');

  /* نص OCR طويل يدخل كاملًا ويظهر من أوله والعدّاد صحيح */
  const longLines = [];
  for (let i = 1; i <= 60; i++) longLines.push('سطر رقم ' + i + ' من نص الصفحة المقروءة كاملًا هنا');
  ocrPayload = JSON.stringify({
    text: longLines.join('\n') + '\n—— نهاية الصفحة 1 ——\n' + longLines.join('\n'),
    low: ['المقروءة']
  });
  ta.value = 'نص سابق'; ta.scrollTop = 500;
  d.getElementById('mkOcr').click();
  await sleep(40);
  ok(ta.value.startsWith('نص سابق'), 'النص تراكم على السابق دون فقد');
  ok((ta.value.match(/سطر رقم/g) || []).length === 120, 'كل الأسطر الـ120 دخلت كاملة');
  ok(ta.scrollTop === 0, 'العرض من أول النص لا من وسطه');
  const count = d.getElementById('mkCount').textContent;
  ok(count.includes('سطرًا') && count.includes('كلمة'), 'العدّاد يعرض أسطرًا وكلمات: ' + count);

  /* عدّاد دقيق على نص معروف */
  A.setMkText('كلمة كلمتان ثلاث\nسطر ثانٍ هنا');
  ok(d.getElementById('mkCount').textContent === '٢ سطرًا · ٦ كلمة',
    'عدّاد صحيح: ' + d.getElementById('mkCount').textContent);
  ok(ta.scrollTop === 0 && ta.selectionStart === 0, 'المؤشر والتمرير عند البداية');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
