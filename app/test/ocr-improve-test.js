/* اختبار 1.5: مصحّح معجمي صارم، مراجعة كلمات منخفضة الثقة، ناتج OCR منظّم */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  ok(html.includes('js/dict.js'), 'dict.js مضمّن في الصفحة');
  ok(html.includes('id="ocrReview"'), 'قسم مراجعة الكلمات موجود');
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
  const d = w.document, A = w.HullatApp;
  ok(Object.keys(w.HULLAT_DICT || {}).length > 3000, 'القاموس محمّل بأكثر من 3000 كلمة');

  /* مصحّح: مرشّحة وحيدة تُصحَّح، الصحيحة لا تُمسّ */
  let r = A.correctOcrText('قال عخسى بن هشام اللاس مجتمعون وكذلك قال', ['عخسى', 'اللاس', 'وكذلك']);
  ok(r.text.includes('عيسى'), 'عخسى ← عيسى');
  ok(r.text.includes('الناس'), 'اللاس ← الناس');
  ok(r.text.includes('وكذلك'), 'وكذلك الصحيحة لم تُفسد');
  ok(r.fixed === 2, 'عدد المصحّحات 2');

  /* مرشّحات متعددة أو معدومة: مراجعة لا تصحيح صامت */
  r = A.correctOcrText('كلمة ززززز هنا', ['ززززز']);
  ok(r.fixed === 0 && r.review['ززززز'], 'بلا مرشّحة: تذهب للمراجعة');
  const multi = A.dictCandidates('الحصاة');
  ok(multi.length >= 1, 'مرشّحات الحصاة موجودة: ' + multi.join('،'));

  /* تحليل ناتج الجسر JSON ونص عادي */
  let p = A.parseOcrPayload(JSON.stringify({ text: 'نص', low: ['كلمة'] }));
  ok(p.text === 'نص' && p.low.length === 1, 'JSON يُحلَّل');
  p = A.parseOcrPayload('نص عادي قديم');
  ok(p.text === 'نص عادي قديم' && p.low.length === 0, 'نص عادي توافق رجعي');

  /* تدفق قراءة الصور: تصحيح + رقائق مراجعة + بديل بنقرة */
  ocrPayload = JSON.stringify({
    text: '## المقامة الحرزية\nقال عخسى بن هشام كلاما ززززز طويلا هنا اليوم',
    low: ['عخسى', 'ززززز']
  });
  d.getElementById('mkOcr').click();
  await sleep(30);
  const ta = d.getElementById('mkText');
  ok(ta.value.includes('عيسى') && !ta.value.includes('عخسى'), 'النص في المحرر مصحّح');
  ok(ta.value.includes('## المقامة الحرزية'), 'العنوان المنظّم باقٍ');
  const chips = d.querySelectorAll('#ocrReview .chip');
  ok(chips.length === 1 && chips[0].textContent === 'ززززز', 'رقاقة مراجعة للكلمة المشكوك فيها');
  chips[0].click();
  await sleep(10);
  ok(d.getElementById('ocrAlts').textContent.includes('لا بديل'), 'نقرة الرقاقة تعرض حال البدائل بصدق');

  /* كلمة ببدائل: نقرة بديل تستبدل في النص */
  ocrPayload = JSON.stringify({ text: 'رأيت الحصاة في الطريق الطويل اليوم', low: ['الحصاة'] });
  ta.value = '';
  d.getElementById('mkOcr').click();
  await sleep(30);
  const chip2 = d.querySelector('#ocrReview .chip');
  if (chip2) {
    chip2.click(); await sleep(10);
    const alt = d.querySelector('#ocrAlts .alt-chip');
    ok(!!alt, 'بدائل معروضة للحصاة');
    if (alt) { alt.click(); await sleep(10);
      ok(!ta.value.includes('الحصاة'), 'البديل استبدل الكلمة في النص'); }
  } else {
    ok(ta.value.includes('الحياة'), 'الحصاة صُحّحت تلقائيًا لمرشّحة وحيدة');
  }

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
