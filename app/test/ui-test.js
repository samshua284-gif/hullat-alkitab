/* اختبار واجهة حُلّة الكتاب في jsdom: مكتبة، قارئ، بحث، سمات، صناعة، تصحيح */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  // جسر وهمي يقرأ الأصول من القرص كأندرويد
  const mem = {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {},
    ttsSpeak: (t, cb) => setTimeout(() => w.HullatCallback(cb, true, ''), 5)
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  const d = w.document;

  ok(d.querySelectorAll('#libGrid .book').length === 2, 'المكتبة تعرض الكتابين المضمّنين');
  ok(d.body.className === 'theme-desert', 'السمة الافتراضية صحراوية');

  // فتح الشمائل
  d.querySelectorAll('#libGrid .book')[1].click();
  await sleep(50);
  ok(d.getElementById('view-reader').classList.contains('on'), 'القارئ فُتح');
  /* 1.54: صفحات الكتاب الكبير نافذة في DOM وبقيتها في قائمة
     الصفحات، فالعدّ عبر الصفحات كلها لا جسم القارئ وحده */
  const pg = w.HullatApp.getPaged();
  const countInPages = sel => pg.pages.reduce((n, page) =>
    n + page.querySelectorAll(sel).length, 0);
  const heads = countInPages('h2[id]');
  ok(heads >= 50, 'أبواب الشمائل في القارئ: ' + heads);
  ok(countInPages('.num') > 300, 'أحاديث مرقّمة: ' + countInPages('.num'));

  // فهرس
  d.getElementById('rToc').click();
  ok(d.querySelectorAll('#sheet .item').length >= 50, 'ورقة الفهرس تعرض الأبواب');
  d.getElementById('scrim').click();

  // علامة
  d.getElementById('rMark').click();
  d.querySelector('#sheet [data-act="add"]').click();
  ok(JSON.parse(mem['hullat.bookmarks']).length === 1, 'علامة حُفظت من قائمة العلامات');
  d.getElementById('scrim').click();

  // بحث داخل الكتاب
  d.getElementById('rSearchBtn').click();
  d.getElementById('inBookQ').value = 'رسول الله';
  d.getElementById('inBookGo').click();
  await sleep(50);
  ok(d.querySelectorAll('#bookBody mark').length > 10, 'تظليل نتائج البحث: ' + d.querySelectorAll('#bookBody mark').length);

  // تصحيح فقرة
  d.getElementById('rEdit').click();
  const p = d.querySelector('#bookBody p.hadith');
  p.click();
  await sleep(20);
  const ta = d.getElementById('fixText');
  ok(!!ta, 'محرر التصحيح فُتح');
  ta.value = ta.value + ' [تصحيح اختبار]';
  d.getElementById('fixSave').click();
  const ov = JSON.parse(mem['hullat.overrides'] || '{}');
  ok(ov.shamail && ov.shamail.includes('[تصحيح اختبار]'), 'التصحيح حُفظ نسخةً مصحّحة');
  d.getElementById('rEdit').click();

  // رجوع + تقدّم
  w.HullatBack();
  ok(d.getElementById('view-home').classList.contains('on'), 'الرجوع للمكتبة');

  // صناعة كتاب من نص
  d.querySelector('[data-view="make"]').click();
  d.getElementById('mkTitle').value = 'كتاب اختبار';
  d.getElementById('mkAuthor').value = 'مؤلف';
  d.getElementById('mkText').value = '## باب أول\nفقرة أولى للاختبار هنا.\n\nبيت أول ❁ بيت ثانٍ\n\n## باب ثانٍ\nفقرة أخيرة.';
  d.getElementById('mkPreview').click();
  ok(d.getElementById('mkPreviewBox').innerHTML.includes('معاينة'), 'معاينة التنضيد ظهرت');
  d.getElementById('mkSave').click();
  await sleep(50);
  const books = JSON.parse(mem['hullat.books']);
  ok(books.length === 1 && books[0].title === 'كتاب اختبار', 'الكتاب المصنوع حُفظ في المكتبة');
  ok(d.querySelectorAll('#bookBody h2[id]').length === 2, 'الكتاب المصنوع فُتح بفصلين');

  // سمات وخط
  w.HullatBack();
  d.querySelector('[data-view="settings"]').click();
  d.querySelector('[data-theme="night"]').click();
  ok(d.body.className === 'theme-night', 'السمة الليلية طُبّقت');
  const fr = d.getElementById('fontRange');
  fr.value = 26; fr.dispatchEvent(new w.Event('input'));
  ok(JSON.parse(mem['hullat.settings']).font === 26, 'حجم الخط حُفظ');

  // لقطة ثابتة للواجهة الرئيسية بعد التنفيذ
  d.querySelector('[data-view="home"]').click();
  const css = fs.readFileSync(path.join(WWW, 'css/app.css'), 'utf8');
  const snap = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>' +
    css.replace(/@font-face[^}]*}/g, '') +
    '@page{size:110mm 200mm;margin:0}.nav{position:absolute}.view{padding-bottom:60px}</style></head>' +
    '<body class="theme-desert">' + d.getElementById('view-home').outerHTML +
    d.getElementById('mainNav').outerHTML + '</body></html>';
  fs.writeFileSync('/tmp/hullat-home.html', snap.replace('class="view"', 'class="view on"'));
  console.log(fail ? '\n' + fail + ' FAILURES' : '\nALL PASS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e.stack||e); process.exit(1); });
