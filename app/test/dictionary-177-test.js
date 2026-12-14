/* اختبار 1.77: إضافة تاج العروس والمحيط في اللغة عبر OpenITI
   (CC BY-NC-SA)؛ معجم الغني معاصر لا نسخة مفتوحة مشروعة منه فلم يُضف: زر
   «معجم» في الشريط العلوي، ضغط كلمة من قصيدة الخنساء يظهر
   معناها، بحث يدوي، وكلمة غير موجودة تُقال صراحة بلا اختراع */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot() {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html',
    runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, mem = {};
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 844, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {}
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/dict.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const w = boot(), d = w.document, body = d.getElementById('bookBody');
  const sheet = d.getElementById('sheet');
  ok(!w.HULLAT_LEX, 'المعجم لا يُحمَّل عند فتح التطبيق (خفيف على الهاتف)');
  const id = w.HullatApp.addBookToLibrary({
    title: 'أعين ألا فابكي لصخر بدرة', author: 'الخنساء', images: {},
    chapters: [{ title: 'بداية الكتاب', blocks: [
      { type: 'p', text: 'الوجيف اقشعرت الصريخ' },
      { type: 'p', text: 'الهراش عصاب طباق' },
      { type: 'p', text: 'صخر الخيل كلاب' },
      { type: 'p', text: 'كلمة أخيرة في الصفحة لملء الفراغ حتى تُصفَّح الصفحات كما في الهاتف تماما بلا نقص ولا زيادة في النص المكتوب هنا للاختبار وحده لا غيره من الكتب' }
    ] }]
  });
  w.HullatApp.openBook(id, { fromStart: true });
  await sleep(100);
  const btn = d.getElementById('rDict');
  ok(!!btn && btn.textContent.includes('معجم'), 'زر «معجم» في الشريط العلوي للقارئ');

  btn.click();
  await sleep(800);
  ok(!!w.HULLAT_LEX && Object.keys(w.HULLAT_LEX.w).length > 7000 &&
     Object.keys(w.HULLAT_LEX.r).length > 8000 &&
     Object.keys(w.HULLAT_LEX.t).length > 7000 &&
     Object.keys(w.HULLAT_LEX.m).length > 12000,
     'المعجم حُمّل عند أول استعمال: ويكاموس ' + Object.keys(w.HULLAT_LEX.w).length +
     ' ولسان العرب ' + Object.keys(w.HULLAT_LEX.r).length +
     ' وتاج العروس ' + Object.keys(w.HULLAT_LEX.t).length +
     ' والمحيط ' + Object.keys(w.HULLAT_LEX.m).length);
  ok(sheet.classList.contains('on') && sheet.textContent.includes('ابحث يدويًا') &&
     sheet.textContent.includes('تاج العروس') && sheet.textContent.includes('المحيط في اللغة') &&
     sheet.textContent.includes('معجم الغني لا نسخة مفتوحة مشروعة منه فلم يُضف'),
     'ورقة المعجم تذكر مصادره وتصرح بتعذر الغني');

  /* بحث يدوي */
  sheet.querySelector('#dictQ').value = 'درع';
  sheet.querySelector('#dictGo').click();
  await sleep(100);
  ok(sheet.textContent.includes('قَمِيصٌ مِنْ حَدِيدٍ'),
     'بحث يدوي «درع» أظهر معناه: ' + sheet.textContent.slice(0, 120));

  sheet.querySelector('#dictQ').value = 'زقزقةبلا';
  sheet.querySelector('#dictGo').click();
  await sleep(100);
  ok(sheet.textContent.includes('لم أجد') && sheet.textContent.includes('لا أخترع'),
     'كلمة غير موجودة قيلت صراحة بلا اختراع معنى');

  /* إغلاق الورقة وضغط كلمات القصيدة */
  d.getElementById('scrim').click();
  await sleep(50);
  const tapWord = async (word) => {
    const p = [...body.querySelectorAll('p')].find(x => x.textContent.trim().startsWith(word));
    if (!p) return '';
    p.dispatchEvent(new w.MouseEvent('click', { bubbles: true, clientX: 100, clientY: 200 }));
    await sleep(150);
    return sheet.textContent;
  };
  let t = await tapWord('الوجيف');
  ok(sheet.classList.contains('on') && t.includes('الوجيف') && t.includes('سرعة السير') &&
     t.includes('المصدر: المحيط في اللغة'),
     'ضغط «الوجيف» أظهر معناها ومصدر المحيط: ' + t.slice(0, 200));
  d.getElementById('scrim').click(); await sleep(30);
  t = await tapWord('الهراش');
  ok(t.includes('المهارشة في الكلاب'),
     'ضغط «الهراش» أظهر معناها: ' + t.slice(0, 140));
  d.getElementById('scrim').click(); await sleep(30);
  t = await tapWord('صخر');
  ok(t.includes('الحجر العظيم الصلب') && t.includes('المصدر: تاج العروس'),
     'ضغط «صخر» أظهر معناها ومصدر تاج العروس: ' + t.slice(0, 240));
  d.getElementById('scrim').click(); await sleep(30);

  /* إيقاف الوضع بزر المعجم نفسه */
  btn.click();
  await sleep(50);
  ok(!btn.classList.contains('on'), 'زر المعجم أوقف وضع ضغط الكلمات');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
