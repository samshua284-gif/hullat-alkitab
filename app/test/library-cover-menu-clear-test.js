/* اختبار 1.43: عنوان غلاف مربع المكتبة لا يمرّ خلف زر
   الخيارات ⋮ أبدًا مهما طال — لقطة Hilal: أول «مقامات بديع
   الزمان الهمذاني صياغة معاصرة» يختفي خلف الزر في زاوية
   المربع. الحشوة العلوية للغلاف تحجز موضع الزر (أعلى ١px
   وارتفاعه ٢٦px) خاليًا، والعنوان كامل مقروء والزر يعمل */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    saveHtmlPdf: (h, t, cb) => { setTimeout(() => w.HullatCallback(cb, true, 'حُفظ'), 5); }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  /* موضع الزر: أعلى ١ وارتفاع ٢٦ — الحشوة العلوية تتجاوزهما */
  const btn = css.match(/\.book \.menubtn\{position:absolute;top:(\d+)px;left:(\d+)px;width:(\d+)px;height:(\d+)px/);
  ok(!!btn, 'زر الخيارات مطلق الموضع أعلى زاوية المربع');
  const cover = css.match(/\.bookcover\{height:80px;border-radius:8px;padding:(\d+)px (\d+)px (\d+)px/);
  ok(!!cover, 'حشوة الغلاف معلنة بثلاث قيم');
  const padTop = cover ? +cover[1] : 0;
  const btnBottom = btn ? +btn[1] + +btn[4] : 0;
  ok(padTop > btnBottom,
     'الحشوة العلوية ' + padTop + ' تتجاوز أسفل الزر ' + btnBottom + ' فموضعه خالٍ من العنوان');
  ok(cover && 80 - padTop - (+cover[3]) >= 40,
     'باقي ارتفاع الغلاف للعنوان ' + (cover ? 80 - padTop - (+cover[3]) : 0) + 'px يكفي أسطره');

  /* كتاب اللقطة الطويل العنوان وكتاب قصير ومستورد طويل */
  const mem = { 'hullat.books': JSON.stringify([
    { id: 'u1', title: 'مقامات بديع الزمان الهمذاني صياغة معاصرة', author: '', kind: 'pdf', pages: 248 },
    { id: 'u2', title: 'مهجرا', author: 'هلال الدرعي', html: '<p>متن</p>' },
    { id: 'u3', title: 'عنوان طويل جدًا آخر يتجاوز المربع بكثير ويحتاج أسطرًا عدة', author: '', html: '<p>متن</p>' }
  ]) };
  const w = boot(mem), d = w.document;
  await sleep(30);
  const cards = [...d.querySelectorAll('#libGrid .book')];
  const long = cards.find(c => c.querySelector('.bt').textContent.includes('صياغة معاصرة'));
  ok(!!long && long.querySelector('.bookcover').textContent.includes('مقامات بديع الزمان الهمذاني صياغة معاصرة'),
     'غلاف «مقامات بديع الزمان الهمذاني صياغة معاصرة» كاملًا بأوله');
  ok(!!long && !!long.querySelector('.menubtn'), 'زر الخيارات على مربع العنوان الطويل');
  const short = cards.find(c => c.querySelector('.bt').textContent.trim() === 'مهجرا');
  ok(!!short && short.querySelector('.bookcover').textContent.includes('مهجرا'),
     'الغلاف القصير كما هو');
  const longer = cards.find(c => c.querySelector('.bt').textContent.includes('أسطرًا عدة'));
  ok(!!longer && longer.querySelector('.bookcover').textContent.includes('يحتاج أسطرًا عدة'),
     'العنوان الأطول كامل على غلافه أيضًا');
  /* الزر يعمل على مربع اللقطة نفسه */
  long.querySelector('.menubtn').click();
  await sleep(30);
  const sheet = d.querySelector('.sheet.on');
  ok(!!sheet && sheet.textContent.includes('تغيير الاسم'),
     'زر الخيارات يعمل ويفتح ورقته على كتاب اللقطة');

  console.log(fail ? ('FAILURES: ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
