/* حُلّة الكتاب — محرك التنضيد (المرحلة صفر)
   يحوّل نصًا منظّمًا إلى كتاب HTML منضّد بطِراز المقامات/الشمائل:
   غلاف مزخرف، فهرس بروابط، عناوين ملوّنة، شعر موسّط، أحاديث مرقّمة.
   يعمل في المتصفح وNode (للاختبار). */
(function (global) {
  'use strict';

  var THEMES = {
    heritage: { name: 'التراثي', page: '#fdf8ec', ink: '#2b2118', accent: '#0f5e5c', gold: '#c9a227', verse: '#7a4a12', muted: '#6b5a44', frame: '#0f5e5c' },
    desert:   { name: 'الصحراوي', page: '#fbf3df', ink: '#3d2a17', accent: '#8a5a2b', gold: '#c9a227', verse: '#7c4a21', muted: '#8a6d4a', frame: '#8a5a2b' },
    night:    { name: 'الليلي', page: '#10131c', ink: '#e8e4d8', accent: '#e9c766', gold: '#e9c766', verse: '#f0d48a', muted: '#9aa3b8', frame: '#e9c766' },
    modern:   { name: 'العصري', page: '#ffffff', ink: '#17202b', accent: '#1458d4', gold: '#1458d4', verse: '#1458d4', muted: '#7a8699', frame: '#1458d4' }
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* تنظيف الترقيم: لا مسافة قبل ، . ؟ ! : ؛ ومسافة واحدة بعدها */
  function cleanPunctuation(text) {
    var urls = [];
    var protectedText = String(text).replace(/https?:\/\/[^\s)]+/g, function (u) {
      urls.push(u); return '\u0001' + (urls.length - 1) + '\u0002';
    });
    var cleaned = protectedText
      .replace(/[ \t]+([،.؟!:؛])/g, '$1')
      .replace(/([،؛:])[ \t]*/g, '$1 ')
      .replace(/([.؟!])[ \t]+/g, '$1 ')
      .replace(/[؟]{2,}/g, '؟')
      .replace(/[!]{2,}/g, '!')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .trim();
    return cleaned.replace(/\u0001(\d+)\u0002/g, function (m, i) { return urls[+i]; });
  }

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function toArabicDigits(n) {
    return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
  }
  function fromArabicDigits(s) {
    return String(s).replace(/[٠-٩]/g, function (d) { return AR_DIGITS.indexOf(d); });
  }

  function isVerseLine(line) {
    return /❁|\.{4,}|\*{3,}|%~%/.test(line);
  }
  function splitVerse(line) {
    var parts = line.split(/❁|\.{4,}|\*{3,}|%~%/).map(function (p) { return p.trim(); }).filter(Boolean);
    return parts;
  }

  /* كشف العناوين: # أو ##، أو سطر قصير يبدأ بباب/المقامة/الفصل/الكتاب، أو بين قوسين مزخرفين */
  function headingOf(line) {
    var t = line.trim();
    if (!t) return null;
    var m = t.match(/^#{1,3}\s+(.+)$/);
    if (m) return m[1].trim();
    m = t.match(/^(?:###\s*\|?\s*)?\(\s*(المقامة[^)]*)\)$/);
    if (m) return m[1].trim();
    if (t.length <= 70 && /^(بابُ?\s|الْبَابُ\s|المقامةُ?\s|الْمَقَامَةُ\s|الفصلُ?\s|الكتابُ?\s|مقدمة|الخاتمة|فهرس)/.test(t)
        && !/[.؟!]$/.test(t)) {
      return t;
    }
    /* «فصل: عليك من العمل ما تطيق» (1.45): عنوان فصل بلا «ال»
       وبنقطتين كان يفوت الكشف فيصير أول فقرة في الفصل ويصيب
       فاءه الحرف الأول المميز كبيرًا ملوّنًا عن بقية العنوان
       (لقطة Hilal). الآن عنوان فصل كغيره بحروف متناسقة */
    if (t.length <= 90 &&
        /^(فصل|باب|مبحث|مطلب|مسألة|تنبيه|فائدة|خاتمة|مقدمة)\s*[:：]/.test(t)) {
      return t;
    }
    return null;
  }

  /* حديث مرقّم: يبدأ برقم ثم - أو . أو ) */
  function hadithOf(line) {
    var t = line.trim();
    var m = t.match(/^\(?\s*([0-9٠-٩]{1,4})\s*[-.)]\s+(.{10,})$/);
    if (!m) return null;
    var num = parseInt(fromArabicDigits(m[1]), 10);
    var body = m[2].trim();
    var isnad = '', matn = body;
    if (/(حدثنا|أخبرنا|حدّثنا|أخبرني|حدثني)/.test(body)) {
      var idx = body.indexOf('قال:');
      if (idx > 0 && idx < body.length - 10) {
        isnad = body.slice(0, idx + 4).trim();
        matn = body.slice(idx + 4).trim();
      }
    }
    return { type: 'hadith', num: num, isnad: isnad, text: matn };
  }

  /* تحليل النص الخام إلى كتاب منظّم */
  function createTextParser(raw, opts) {
    opts = opts || {};
    var text = String(raw || '').replace(/\r\n?/g, '\n');
    // إزالة علامات OpenITI إن وجدت
    text = text.replace(/^#META#.*$/gm, '')
               .replace(/^###\s*\|\s*\(\s*([^)]*)\)\s*$/gm, '## $1')
               .replace(/^###\s*\|/gm, '## ')
               .replace(/^#\s+/gm, '')
               .replace(/^~~/gm, '')
               .replace(/PageV\d+P\d+/g, '')
               .replace(/\bms\d+\b/g, '')
               // فواصل صفحات قراءة الصور: علامة للمحرر فقط، لا تدخل الكتاب
               .replace(/^—+\s*نهاية الصفحة\s*[0-9٠-٩]*\s*—+$/gm, '');
    var lines = text.split('\n');
    var chapters = [];
    var cur = null;
    function ensureChapter(title) {
      cur = { title: title || 'بداية الكتاب', blocks: [] };
      chapters.push(cur);
      return cur;
    }
    var paraBuf = [];
    function flushPara() {
      if (!paraBuf.length) return;
      var joined = cleanPunctuation(paraBuf.join(' '));
      paraBuf = [];
      if (!joined) return;
      if (!cur) ensureChapter(opts.firstChapter || 'بداية الكتاب');
      var h = hadithOf(joined);
      if (h) { h.text = cleanPunctuation(h.text); h.isnad = cleanPunctuation(h.isnad); cur.blocks.push(h); }
      else cur.blocks.push({ type: 'p', text: joined });
    }
    var i = 0;
    function processLine(line) {
      var t = line.trim();
      if (!t) { flushPara(); return; }
      var head = headingOf(t);
      if (head) { flushPara(); ensureChapter(cleanPunctuation(head)); return; }
      var imgM = t.match(/^\[\[صورة:([A-Za-z0-9_-]+)\]\]$/);
      if (imgM) {
        flushPara();
        if (!cur) ensureChapter(opts.firstChapter || 'بداية الكتاب');
        cur.blocks.push({ type: 'image', id: imgM[1] });
        return;
      }
      if (isVerseLine(t)) {
        flushPara();
        if (!cur) ensureChapter(opts.firstChapter || 'بداية الكتاب');
        var parts = splitVerse(t);
        var last = cur.blocks[cur.blocks.length - 1];
        if (last && last.type === 'verse') last.lines.push(parts);
        else cur.blocks.push({ type: 'verse', lines: [parts] });
        return;
      }
      // سطر حديث مرقّم يبدأ فقرة جديدة دائمًا
      if (/^\(?\s*[0-9٠-٩]{1,4}\s*[-.)]\s+/.test(t) && paraBuf.length) flushPara();
      paraBuf.push(t);
    }
    return {
      total: lines.length,
      done: function () { return i; },
      step: function (n) {
        var end = Math.min(lines.length, i + n);
        for (; i < end; i++) processLine(lines[i]);
        return i >= lines.length;
      },
      result: function () {
    flushPara();
    chapters = chapters.filter(function (c) { return c.blocks.length; });
    if (!chapters.length) chapters = [{ title: 'بداية الكتاب', blocks: [{ type: 'p', text: cleanPunctuation(text) }] }];
    return {
      title: opts.title || 'كتاب بلا عنوان',
      author: opts.author || '',
      kicker: opts.kicker || 'مِن عُيونِ الكتب',
      note: opts.note || 'نُسخة مُنضَّدة بخطٍّ واضح، بألوانٍ تليق بسردها',
      chapters: chapters
    };
      }
    };
  }
  function parseText(raw, opts) {
    var parser = createTextParser(raw, opts);
    parser.step(Infinity);
    return parser.result();
  }
  /* 1.61: تحليل مقسّم دفعات متنازلة للواجهة: كتاب محوّل ٦٣ صفحة
     كان يُحلَّل ويُجمَّع ويُحفظ ويُفتح كتلة متزامنة واحدة بعد اكتمال
     مراجعة كلماته، فتجمّد الهاتف ومات زر الإلغاء واستحال الرجوع
     لمكتبتي. الآن كل مرحلة نبضات صغيرة بينها تنفّس وإلغاء. */
  function parseTextAsync(raw, opts, isCancelled, onProgress, done) {
    var parser = null;
    var tick = function () {
      if (isCancelled && isCancelled()) { done(null); return; }
      if (!parser) parser = createTextParser(raw, opts);
      var finished = parser.step(600);
      if (onProgress) onProgress(parser.done(), parser.total);
      if (!finished) { setTimeout(tick, 0); return; }
      done(parser.result());
    };
    setTimeout(tick, 0);
  }

  /* قواعد طباعة PDF (1.22): سبب الصفحات الفارغة الكثيرة أن الغلاف
     والفهرس بلا كسر صفحة فاجتمعا في صفحة، وعنوان كل صفحة كاتب
     h2.ch فيه page-break-before:always داخل قسمه فبدأ القسم بصفحة
     فارغة، ومحتوى الصفحة (نص وصورة طولية بعرض كامل) أطول من ورقة
     A5 ففاض على صفحات تالية أغلبها فارغ، ورقم @bottom-center عدّ
     الغلاف والفهرس فكثرت الأرقام وخالفت القارئ. الآن: الغلاف صفحة
     والفهرس صفحة، وكل صفحة كاتب صفحة PDF واحدة بارتفاع منطقة
     الطباعة (A5 ناقص الهوامش = ١٧١مم) بلا فيض، صورتها مقيدة
     الارتفاع، ورقمها تحتها كما في القارئ، وسكربت الملاءمة في
     printFitHTML يصغّر المحتوى الأطول حتى يدخل كله بلا قصّ. */
  var PRINT_RULES = [
    ['body', 'padding:0'],
    ['*', '-webkit-print-color-adjust:exact;print-color-adjust:exact'],
    ['.cover', 'page-break-after:always;break-after:page;padding-top:34mm'],
    ['.toc', 'page-break-after:always;break-after:page'],
    ['.toc + h2.ch', 'page-break-before:auto;break-before:auto'],
    ['h2.ch', 'margin-top:0'],
    ['img', 'max-width:100%'],
    /* 1.51: min-height لا height وoverflow ظاهر — عارض HTML على
       هاتف Hilal قد يصفح بقواعد الطباعة ولا يشغّل سكربت الملاءمة
       أصلًا، فالارتفاع الثابت مع القصّ كان يخفي نصف الصفحة
       الأخيرة. الآن الصفحة تطول بمحتواها كله حتى بلا سكربت،
       وسكربت حفظ PDF وحده يفرض ١٧١مم وقصًّا مؤقتًا inline
       بأولوية قصوى أثناء قياسه وتصغيره ثم يرفعهما. */
    ['body.writer .cover,body.writer .toc,body.writer section.writer-chapter',
      'min-height:171mm;overflow:visible;position:relative;box-sizing:border-box;' +
      'page-break-after:always;break-after:page'],
    ['body.writer section.writer-chapter:last-of-type',
      'page-break-after:auto;break-after:auto'],
    ['body.writer .cover', 'padding:30mm 6mm 6mm'],
    ['body.writer .toc', 'padding:10mm 6mm 6mm'],
    ['body.writer section.writer-chapter',
      'padding:5mm 6mm 11mm !important;border-radius:0 !important'],
    ['body.writer h2.ch',
      'page-break-before:auto;break-before:auto;margin:0 0 .6rem'],
    ['body.writer figure', 'margin:.4rem 0'],
    ['body.writer figure img', 'max-height:38mm;object-fit:contain'],
    /* أبيات تعليق الصورة والشعر بتباعد أخف في الطباعة حتى لا
       تدفع آخر الأبيات خارج الصفحة (1.48: آخر بيتين مقطوعان) */
    ['body.writer figcaption', 'line-height:1.72'],
    ['body.writer .verse', 'line-height:1.9'],
    ['body.writer .end', 'margin-top:.5rem;font-size:.85rem'],
    ['body.writer h2.ch .orn', 'font-size:.75rem;margin-top:0;line-height:1.3'],
    /* دائرة بيضاء صغيرة حول رقم الصفحة بأمر Hilal (1.51) */
    ['body.writer .pnum',
      'display:block;position:absolute;bottom:3mm;left:0;right:0;' +
      'margin:0 auto;width:1.9em;height:1.9em;line-height:1.9em;' +
      'border-radius:50%;background:#ffffff;border:1px solid #c9a227;' +
      'color:#3d2a17;text-align:center;font-size:11pt;z-index:2']
  ];
  function printCSS() {
    return '@media print{\n' + PRINT_RULES.map(function (r) {
      return r[0] + '{' + r[1] + '}';
    }).join('\n') + '\n}';
  }

  function bookCSS(theme) {
    var t = THEMES[theme] || THEMES.desert;
    return [
      '@page{size:A5;margin:18mm 16mm 20mm;background:' + t.page + '}',
      '.pnum{display:none}',
      'body{font-family:"Noto Naskh Arabic","Traditional Arabic",serif;background:' + t.page + ';color:' + t.ink + ';font-size:1.22rem;line-height:2.05;text-align:justify;margin:0;padding:1.2rem 1.1rem 3rem}',
      '.cover{text-align:center;padding-top:8vh}',
      '.frame{border:2.5px solid ' + t.frame + ';outline:1px solid ' + t.gold + ';outline-offset:6px;padding:2.2rem 1rem}',
      '.kicker{color:' + t.accent + ';font-size:1.05rem}',
      '.cover h1{font-size:2.1rem;color:' + t.accent + ';margin:1.2rem 0 .4rem;line-height:1.5}',
      '.author{font-size:1.25rem;color:' + t.muted + '}',
      '.orn{color:' + t.gold + ';font-size:1.2rem;margin:1rem 0}',
      '.note{font-size:.95rem;color:' + t.muted + '}',
      'h2.ch{text-align:center;color:' + t.accent + ';font-size:1.5rem;margin:2.2rem 0 1rem;line-height:1.7;page-break-before:always}',
      'h2.ch .orn{display:block;color:' + t.gold + ';font-size:.95rem;margin-top:.3rem;letter-spacing:6px}',
      'p{margin:0 0 .8rem;text-indent:1.6rem}',
      'p.first{text-indent:0}',
      /* لا حرف أول مميز في أي كتاب (1.46 بأمر Hilal): أول حرف
         كغيره لونًا وحجمًا في كل الصفحات */
      'p.hadith{text-indent:0}',
      '.num{color:' + t.gold + ';font-weight:bold}',
      '.isnad{color:' + t.muted + ';font-size:.94em}',
      '.verse{text-align:center;color:' + t.verse + ';line-height:2.1;margin:.8rem 0}',
      '.verse span{display:block}',
      '.end{text-align:center;color:' + t.gold + ';margin-top:1.4rem;letter-spacing:8px}',
      '.toc h2{text-align:center;color:' + t.accent + ';font-size:1.5rem}',
      '.toc ol{list-style:none;padding:0;line-height:2.0;font-size:1.05rem}',
      '.toc a{color:' + t.ink + ';text-decoration:none}',
      'mark{background:#ffe9a8;color:#3d2a17;border-radius:3px;padding:0 2px}',
      'a.extlink{color:' + t.accent + ';text-decoration:underline;text-underline-offset:3px;font-weight:bold}',
      /* شاشة فقط: غلاف مستقل بارتفاع الشاشة وفهرس مستقل بعده (الطباعة لا تتأثر) */
      '@media screen{.cover{min-height:calc(100vh - 5.5rem);display:flex;flex-direction:column;justify-content:center;padding:1rem 0 2rem}' +
      '.toc{margin-top:2.5rem;padding-top:2rem;border-top:1px solid ' + t.gold + '}' +
      'img{max-width:100%}}',
      printCSS()
    ].join('\n');
  }

  /* روابط داخل النص: [نص](https://…) وروابط عارية */
  function renderInline(text) {
    var out = esc(text);
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" class="extlink">$1</a>');
    out = out.replace(/(^|[^"'>=])(https?:\/\/[^\s<]+)/g,
      '$1<a href="$2" class="extlink">$2</a>');
    return out;
  }
  function isValidUrl(u) {
    try { var x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; }
    catch (e) { return false; }
  }

  function renderBlock(b, isFirst, images) {
    if (b.type === 'image') {
      var img = (images || {})[b.id];
      if (!img) return '';
      var w = { tiny: '18%', xsmall: '30%', small: '45%', medium: '70%', full: '100%' }[img.size] || '70%';
      return '<figure style="text-align:center;margin:1rem 0"><img src="' + img.data + '" ' +
        'style="width:' + w + ';max-width:100%;border-radius:10px;border:1px solid #c9a227" alt=""/>' +
        (img.caption ? '<figcaption style="font-size:.9em;color:inherit;margin-top:.4rem;white-space:pre-line">' + esc(img.caption) + '</figcaption>' : '') +
        '</figure>';
    }
    if (b.type === 'verse') {
      return '<div class="verse">' + b.lines.map(function (parts) {
        return '<span>' + parts.map(renderInline).join(' ❁ ') + '</span>';
      }).join('') + '</div>';
    }
    if (b.type === 'hadith') {
      return '<p class="hadith"><span class="num">﴿' + toArabicDigits(b.num) + '﴾</span> ' +
        (b.isnad ? '<span class="isnad">' + esc(b.isnad) + '</span> ' : '') + renderInline(b.text) + '</p>';
    }
    /* لا حرف أول مميز على عنوان فصل جاء فقرة أولى (1.45) */
    return '<p' + (isFirst && !headingOf(b.text) ? ' class="first"' : '') +
      '>' + renderInline(b.text) + '</p>';
  }

  /* نمط صفحة الكاتب كما اختاره تمامًا: خط وحجم ولون وخلفية،
     مضمّنًا في قسم الفصل نفسه فيصل القارئ وPDF معًا ولا يستبدله
     لون القالب (كان يُطبق على العنوان وحده في PDF ولا يصل القارئ) */
  function chapterStyleAttr(c) {
    if (!c.style && !c.titleStyle) return '';
    var s = c.style || {};
    var out = ' style="';
    if (c.style) out += 'font-family:' + esc(s.font) +
      ';font-size:' + (s.size / 16) + 'rem;color:' + esc(s.color) +
      ';background:' + esc(s.bg) + ';padding:1rem;border-radius:12px;' +
      /* متغيرات متن الصفحة (1.30): قواعد المتن تأخذ لونها وخطها
         صراحة لا وراثة وحدها، فلا تتغلب عليها قواعد قالب القراءة
         (شعر بني وتعليق صورة بني ونص أزرق في محرر Hilal) */
      '--wpc:' + esc(s.color) + ';--wpf:' + esc(s.font) + ';';
    /* لون عنوان الصفحة وحجمه مستقلان عن لون متنها وحجمه (1.17) */
    if (c.titleStyle) out += '--ptc:' + esc(c.titleStyle.color) +
      ';--pts:' + (+c.titleStyle.size || 28) + 'px;';
    return out + '"';
  }
  /* لون وحجم مستقلان لعنوان الكتاب واسم الكاتب (1.17): متغيرات
     CSS حتى يبقى الليلي والأبيض والأسود في القارئ قادرين على قلبها */
  function titleVars(st, cVar, sVar) {
    if (!st) return '';
    return ' style="' + cVar + ':' + esc(st.color) + ';' + sVar + ':' +
      (+st.size || 20) + 'px"';
  }

  /* HTML كامل للكتاب: غلاف + فهرس + فصول */
  function tocItem(c, i) {
    if (!c.title) return '';
    var vars = c.titleStyle
      ? ' style="--ptc:' + esc(c.titleStyle.color) + ';--pts:' + (+c.titleStyle.size || 28) + 'px"' : '';
    return '<li' + vars + '><a href="#ch' + (i + 1) + '"' +
      (c.titleStyle ? ' class="toc-ptitle"' : '') + '>' + esc(c.title) + '</a></li>';
  }
  function chapterOpen(c, i) {
    var head = c.title
      ? '<h2 class="ch' + (c.titleStyle ? ' ptitle' : '') + '"' +
        (c.style || c.titleStyle ? '' : ' id="ch' + (i + 1) + '"') + '>' + esc(c.title) +
        '<span class="orn">✦ ✦ ✦</span></h2>\n'
      : '';
    if (c.style || c.titleStyle)
      return '<section class="writer-chapter" id="ch' + (i + 1) + '"' +
        chapterStyleAttr(c) + '>' + head;
    return head;
  }
  function chapterClose(c, i, book) {
    var end = '\n<div class="end">❁ ❁ ❁</div>';
    if (c.style || c.titleStyle)
      return end + (book.writer ? '<div class="pnum">' + toArabicDigits(i + 1) + '</div>' : '') +
        '</section>';
    return end;
  }
  function assembleBookHTML(book, theme, toc, body) {
    /* كتب الكاتب: لا حرف أول مميز، وعنوان الصفحة وشعرها بلون
       الكاتب المختار لا بلون القالب، وعنوان الكتاب واسم الكاتب
       وعنوان الصفحة كلٌّ بلونه وحجمه المستقلين إن اختارهما (1.17) */
    var writerCSS = book.writer
      ? '\np.first::first-letter{font-size:inherit;color:inherit;font-weight:inherit}' +
        '\n.writer-chapter h2.ch{color:inherit}' +
        /* متن الصفحة كله — فقرات وشعر وتعليق صورة وإسناد — بلون
           الصفحة وخطها صراحة وبقوة، لا بلون القالب (1.30) */
        '\n.writer-chapter p,.writer-chapter .verse,.writer-chapter figcaption,' +
        '.writer-chapter .isnad{color:var(--wpc) !important;font-family:var(--wpf)}' +
        '\n.writer-chapter .end{color:inherit}' +
        /* «العنوان» فوق عنوان الكتاب مباشرة باللون الزيتوني (1.31)،
           وكبّرت قليلًا بأمر Hilal (1.34) بلا مزاحمة لعنوان الكتاب */
        '\n.cover .cover-label{color:#6b7c2e;font-size:1.4rem;margin-bottom:.2rem}' +
        '\n.cover h1.wtitle{color:var(--wtc);font-size:var(--wts)}' +
        '\n.cover .author.wauthor{color:var(--wac);font-size:var(--was)}' +
        '\n.writer-chapter h2.ch.ptitle{color:var(--ptc);font-size:var(--pts)}' +
        '\n.toc a.toc-ptitle{color:var(--ptc);font-size:var(--pts)}'
      : '';
    /* غلاف كتاب الكاتب بترتيب Hilal (1.29): عنوان الكتاب أولًا،
       ثم «من تأليف الكاتب»، وتحتها اسم الكاتب، وبلا «نسخة منضدة
       بحلة الكتاب» نهائيًا. الكتب التراثية بغلافها المعتاد. */
    var titleH = '<h1' + (book.titleStyle ? ' class="wtitle"' +
      titleVars(book.titleStyle, '--wtc', '--wts') : '') + '>' + esc(book.title) + '</h1>';
    var authorH = book.author ? '<div class="author' +
      (book.authorStyle ? ' wauthor' : '') + '"' +
      titleVars(book.authorStyle, '--wac', '--was') + '>' + esc(book.author) + '</div>' : '';
    var cover = book.writer
      ? '<div class="cover-label">العنوان</div>' + titleH + '<div class="orn">✦ ❁ ✦</div>' +
        (book.author ? '<div class="kicker">' + esc(book.kicker || 'من تأليف الكاتب') + '</div>' +
          authorH + '<div class="orn">✦ ❁ ✦</div>' : '')
      : '<div class="kicker">' + esc(book.kicker) + '</div>' + titleH +
        '<div class="orn">✦ ❁ ✦</div>' +
        (authorH ? authorH + '<div class="orn">✦ ❁ ✦</div>' : '') +
        '<div class="note">' + esc(book.note) + '</div>';
    var fullHtml = '<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(book.title) + '</title><style>' + bookCSS(theme) + writerCSS + '</style></head>' +
      '<body' + (book.writer ? ' class="writer"' : '') + '>' +
      '<div class="cover"><div class="frame">' + cover +
      '</div></div>' +
      '<div class="toc"><h2>الفهرس<span class="orn">✦ ✦ ✦</span></h2><ol>' + toc + '</ol></div>' +
      body + '</body></html>';
    return fullHtml;
  }

  function renderBookHTML(book, theme) {
    theme = theme || 'desert';
    var toc = book.chapters.map(tocItem).join('');
    var body = book.chapters.map(function (c, i) {
      return chapterOpen(c, i) +
        c.blocks.map(function (b, j) { return renderBlock(b, j === 0, book.images); }).join('\n') +
        chapterClose(c, i, book);
    }).join('\n');
    var fullHtml = assembleBookHTML(book, theme, toc, body);
    /* صفحة كاتب طويلة جدًا تُوزَّع صفحات متتابعة عند التنضيد
       بدل تصغيرها كلها عمودًا ضيقًا (1.57) */
    return book.writer ? splitLongWriterSections(fullHtml) : fullHtml;
  }
  /* 1.61: تجميع HTML مقسّمًا كتلًا كتلًا بنبضات متنازلة، فلا
     يتجمّد الهاتف بعد اكتمال تنضيد كتاب محوّل ولا يموت الإلغاء */
  function renderBookHTMLAsync(book, theme, isCancelled, onProgress, done) {
    theme = theme || 'desert';
    var tocParts = [], bodyParts = [], ci = 0, bi = 0, phase = 0;
    var totalBlocks = book.chapters.reduce(function (n, c) { return n + c.blocks.length; }, 0);
    var doneBlocks = 0;
    var tick = function () {
      if (isCancelled && isCancelled()) { done(null); return; }
      var budget = 300;
      while (budget > 0) {
        if (phase === 0) {
          if (ci >= book.chapters.length) { phase = 1; ci = 0; continue; }
          tocParts.push(tocItem(book.chapters[ci], ci)); ci++; budget -= 10;
        } else if (ci >= book.chapters.length) {
          var fullHtml = assembleBookHTML(book, theme, tocParts.join(''), bodyParts.join(''));
          done(book.writer ? splitLongWriterSections(fullHtml) : fullHtml);
          return;
        } else {
          var c = book.chapters[ci];
          if (bi === 0) bodyParts.push((ci ? '\n' : '') + chapterOpen(c, ci));
          while (bi < c.blocks.length && budget > 0) {
            bodyParts.push((bi ? '\n' : '') + renderBlock(c.blocks[bi], bi === 0, book.images));
            bi++; doneBlocks++; budget--;
          }
          if (bi >= c.blocks.length) {
            bodyParts.push(chapterClose(c, ci, book));
            ci++; bi = 0;
          }
        }
      }
      if (onProgress) onProgress(doneBlocks, totalBlocks);
      setTimeout(tick, 0);
    };
    setTimeout(tick, 0);
  }

  /* ملاءمة مخبوزة في HTML نفسه (1.52): شكوى Hilal أن ملف HTML
     يفصل أبيات الصفحة الواحدة إلى صفحتين — إصلاح 1.51 جعل الصفحة
     تطول بمحتواها فلا يُقصّ بيت، لكن عارضه يصفح بارتفاع ثابت
     فانقسمت «لاتتبع النفس» صفحتين. الحل بلا اعتماد على سكربت
     العارض: عند الحفظ نقدّر ارتفاع محتوى كل صفحة كاتب تقديرًا
     متحفظًا (أكبر من الحقيقي بهامش أمان) ونخبز تصغيره في HTML
     نفسه — خط الصفحة وعنوانها وصورتها وهوامشها تُصغّر بنسبة
     محسوبة (--s) تصغيرَ تخطيط حقيقيًا لا تحويلًا بصريًا يقصّه
     تصفيح بعض العارضات، وقسم بارتفاع صفحة واحدة ١٧١مم — فيدخل كل
     المحتوى صفحة واحدة كاملة كما PDF، في عارض يصفح بقواعد
     الطباعة أو الشاشة ولو عطّل السكربت. السكربت المحقون يبقى
     تحسينًا يقيس بدقة إن شغّله العارض. */
  function stripTags(s) {
    return String(s || '').replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  /* تقدير ارتفاع محتوى صفحة كاتب بالبكسل عند عرض ١٠٤مم (٣٩٣px):
     عنوان وصورة مقيدة ٣٨مم وتعليقها وأبيات وفقرات، بتباعدات
     الطباعة نفسها المفروضة على الشاشة والطباعة معًا في الحقن */
  function estimateWriterPage(inner, attrs) {
    var styleM = String(attrs || '').match(/style="([^"]*)"/);
    var style = styleM ? styleM[1] : '';
    var fsM = style.match(/font-size:\s*([\d.]+)rem/);
    var fontPx = fsM ? parseFloat(fsM[1]) * 16 : 19.52;
    var ptsM = style.match(/--pts:\s*([\d.]+)px/);
    var pts = ptsM ? parseFloat(ptsM[1]) : 24;
    var W = 393;
    function cpl(f) { return Math.max(8, Math.floor(W / (0.52 * f))); }
    function textLines(text, f) {
      var lines = 0;
      String(text).split('\n').forEach(function (ln) {
        lines += Math.max(1, Math.ceil(ln.trim().length / cpl(f)));
      });
      return lines;
    }
    var h = 0, m;
    var rest = String(inner || '');
    /* العنوان ونجومه */
    m = rest.match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (m) {
      var titleText = stripTags(m[1]).replace(/[✦❁]/g, '').trim();
      h += Math.max(1, Math.ceil(titleText.length / cpl(pts))) * pts * 1.7 + 26;
      rest = rest.replace(m[0], '');
    }
    /* الصور وتعليقاتها: الصورة مقيدة الارتفاع ٣٨مم (١٤٤px) */
    rest = rest.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/g, function (all, fig) {
      if (/<img/.test(fig)) {
        /* ارتفاع الصورة مقيد ٣٨مم، والأصغر من ٤٥٪ (1.56) أقصر
           بنسبة عرضها تقديرًا متحفظًا لصورة طولية */
        var wm = fig.match(/width:\s*([\d.]+)%/);
        var pct = wm ? parseFloat(wm[1]) / 100 : 0.7;
        h += Math.min(144, W * pct * 1.5) + 13;
      }
      var cap = fig.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/);
      if (cap) h += textLines(stripTags(cap[1]), fontPx * 0.9) *
        fontPx * 0.9 * 1.72 + 7;
      return '';
    });
    /* الأبيات: كل span بيت بتباعد ١.٩ */
    rest = rest.replace(/<div class="verse">([\s\S]*?)<\/div>/g, function (all, v) {
      var spans = v.match(/<span>([\s\S]*?)<\/span>/g) || [v];
      spans.forEach(function (sp) {
        h += textLines(stripTags(sp), fontPx) * fontPx * 1.9;
      });
      h += 26;
      return '';
    });
    /* خاتمة الصفحة ❁ ❁ ❁ */
    if (/class="end"/.test(rest)) { h += 38; rest = rest.replace(/<div class="end">[\s\S]*?<\/div>/, ''); }
    /* الفقرات بتباعد ٢.٠٥ — نتيجة الاستبدال تُحفظ وإلا حُسبت
       الفقرة مرتين في «المتبقي» فصغُر قياس الصفحة بلا سبب (1.57) */
    rest = rest.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, function (all, p) {
      h += textLines(stripTags(p), fontPx) * fontPx * 2.05 + 13;
      return '';
    });
    /* ما بقي من نص عارٍ أو عناصر قائمة */
    var leftover = stripTags(rest.replace(/<div class="pnum">[\s\S]*?<\/div>/, '')).trim();
    if (leftover) h += textLines(leftover, fontPx) * fontPx * 2.05 + 13;
    /* هامش أمان ١٠٪: التقدير أكبر من الحقيقي فلا يُقصّ بيت،
       والمتاح ٥٦٠px من ١٧١مم بعد الحشو وموضع الرقم */
    var natural = h * 1.10;
    var scale = natural > 0 ? Math.min(1, 560 / natural) : 1;
    return { natural: natural, fontPx: fontPx,
      scale: Math.round(scale * 1000) / 1000 };
  }
  /* خبز الملاءمة في كل قسم كاتب: غلاف مصغّر محسوب ورقم صفحة
     موجود في الملف نفسه لا ينتظر سكربتًا */
  function bakeWriterPageFit(html) {
    var idx = 0;
    return String(html).replace(
      /<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g,
      function (all, attrs, inner) {
        idx++;
        if (/class="pfit"/.test(inner)) return all;
        var pnumM = inner.match(/<div class="pnum">[\s\S]*?<\/div>/);
        var pnum = pnumM ? pnumM[0]
          : '<div class="pnum">' + toArabicDigits(idx) + '</div>';
        var body = pnumM ? inner.replace(pnumM[0], '') : inner;
        var est = estimateWriterPage(body, attrs);
        var vars = '--s:' + est.scale + ';--wfs:' + est.fontPx + 'px;';
        var newAttrs = /style="[^"]*"/.test(attrs)
          ? attrs.replace(/style="([^"]*)"/, 'style="$1;' + vars + '"')
          : attrs + ' style="' + vars + '"';
        if (!/data-printfit/.test(newAttrs))
          newAttrs += ' data-printfit="baked"';
        return '<section class="writer-chapter"' + newAttrs + '>' +
          '<div class="pfit" style="width:104mm;margin:0 auto">' +
          body + '</div>' + pnum + '</section>';
      });
  }


  /* توزيع صفحة الكاتب الطويلة على صفحات متتابعة (1.57): شكوى
     Hilal أن نصًا طويلًا أضافه في «اكتب كتابك» ظهر في التنضيد
     عمودًا ضيقًا طويلًا بخط صغير جدًا (لقطته صفحة ٣) — لأن كل
     صفحة كاتب كانت تُصغَّر كلها لتدخل صفحة واحدة مهما طالت،
     فكلما طال النص ضاق العمود وصغُر الخط. الآن الصفحة التي
     قياس ملاءمتها دون النصف تُقسَّم عند حدود فقراتها وأبياتها
     وجملها إلى صفحات متتابعة كلٌّ منها بمقياس مقروء وبعرض
     الصفحة، بلا فقد حرف. صفحات الشعر القصيرة كصفحات «مهجرا»
     (قياسها فوق النصف) تبقى صفحة واحدة كما أرادها (1.52). */
  var SPLIT_SCALE = 0.5;      /* دون هذا القياس تُوزَّع الصفحة */
  var SPLIT_TARGET = 720;     /* ارتفاع طبيعي مستهدف لكل صفحة ناتجة: قياس ~٠٫٧٨ */
  var SPLIT_UNIT = 460;       /* كتلة أطول من هذا تُقسَّم فلا يبقى العنوان يتيمًا ولا صفحة نصف فارغة */
  function topLevelBlocks(inner) {
    var blocks = [], re = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
    var voidTags = { img: 1, br: 1, hr: 1, input: 1, meta: 1, link: 1 };
    var depth = 0, start = -1, lastEnd = 0, m;
    function pushText(a, b) {
      var t = inner.slice(a, b);
      if (t.trim()) blocks.push('<p>' + t.trim() + '</p>');
    }
    while ((m = re.exec(inner))) {
      var closing = m[1] === '/', tag = m[2].toLowerCase();
      var selfClose = m[4] === '/' || voidTags[tag];
      if (depth === 0 && !closing) {
        pushText(lastEnd, m.index);
        start = m.index;
        if (selfClose) { blocks.push(inner.slice(start, re.lastIndex)); start = -1; lastEnd = re.lastIndex; }
        else depth = 1;
      } else if (depth > 0) {
        if (closing) {
          depth--;
          if (depth === 0 && start >= 0) {
            blocks.push(inner.slice(start, re.lastIndex));
            start = -1; lastEnd = re.lastIndex;
          }
        } else if (!selfClose) depth++;
      }
    }
    if (start >= 0) blocks.push(inner.slice(start));
    else pushText(lastEnd, inner.length);
    return blocks;
  }
  function blockNatural(block, attrs) {
    return estimateWriterPage(block, attrs).natural;
  }
  /* تقسيم كتلة نصية واحدة أطول من صفحة عند حدود الكلمات، مع
     إغلاق الوسوم المضمّنة (روابط/تنسيق) في آخر كل جزء وإعادة
     فتحها في أول التالي فلا ينكسر وسم ولا يضيع حرف */
  function splitInlineBlock(block, attrs) {
    var m = block.match(/^<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*)<\/\1>$/);
    if (!m) return [block];
    var tag = m[1], openAttrs = m[2], inner = m[3];
    var est = estimateWriterPage(block, attrs);
    var cpl = Math.max(10, Math.floor(393 / (0.52 * est.fontPx)));
    var maxChars = Math.max(80, Math.floor(
      (SPLIT_UNIT / (est.fontPx * 2.05)) * cpl * 0.92));
    var tokens = inner.split(/(<[^>]+>)/).filter(function (t) { return t !== ''; });
    var chunks = [], cur = '', curText = 0, stack = [];
    function closeStack() {
      var out = '';
      for (var i = stack.length - 1; i >= 0; i--) out += '</' + stack[i] + '>';
      return out;
    }
    function openStack() {
      return stack.map(function (t) { return '<' + t + '>'; }).join('');
    }
    function flush() {
      if (curText > 0) chunks.push('<' + tag + openAttrs + '>' + cur + closeStack() + '</' + tag + '>');
      cur = openStack(); curText = 0;
    }
    tokens.forEach(function (tok) {
      if (/^</.test(tok)) {
        var tm = tok.match(/^<(\/?)([a-zA-Z][\w-]*)/);
        if (!tm) { cur += tok; return; }
        if (tm[1] === '/') {
          var ix = stack.lastIndexOf(tm[2]);
          if (ix >= 0) stack.splice(ix, 1);
          cur += tok;
        } else if (/\/>$/.test(tok) || /^(br|img|hr)$/.test(tm[2])) {
          cur += tok;
          if (tm[2] === 'br') curText += cpl / 2;
        } else { stack.push(tm[2]); cur += tok; }
        return;
      }
      /* نص: كلمات بمسافاتها، والأسطر الجديدة حدود طبيعية */
      tok.split(/(\s+)/).forEach(function (word) {
        if (!word) return;
        if (/^\s+$/.test(word)) {
          if (curText > 0) { cur += word; curText += word.length; }
          return;
        }
        if (curText > 0 && curText + word.length > maxChars) flush();
        cur += word; curText += word.length;
      });
    });
    flush();
    return chunks.length ? chunks : [block];
  }
  function splitLongBlock(block, attrs) {
    if (blockNatural(block, attrs) <= SPLIT_UNIT) return [block];
    var out = [], i;
    /* أبيات: صفحة الشعر وحدة متوازنة لا تُجزَّأ (1.58: تجزئة
       أبيات «لاتتبع النفس» أخلّت بتوازنها)؛ التجزئة لقصيدة
       أطول من حد معقول وحده */
    if (/^<div class="verse"/.test(block)) {
      var spans = block.match(/<span>[\s\S]*?<\/span>/g) || [];
      if (spans.length <= 40) return [block];
      if (spans.length > 1) {
        var group = [], gh = 0;
        spans.forEach(function (sp) {
          var h = blockNatural('<div class="verse">' + sp + '</div>', attrs);
          if (group.length && gh + h > SPLIT_UNIT) {
            out.push('<div class="verse">' + group.join('') + '</div>');
            group = []; gh = 0;
          }
          group.push(sp); gh += h;
        });
        if (group.length) out.push('<div class="verse">' + group.join('') + '</div>');
        return out;
      }
    }
    /* صورة بتعليق طويل: الصورة مع أول التعليق، وبقيته أبياتًا */
    if (/^<figure/.test(block)) {
      var capM = block.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/);
      /* صورة بتعليق أبيات معقولة: تبقى مع أبياتها صفحة واحدة */
      if (capM && stripTags(capM[1]).split('\n')
          .filter(function (l) { return l.trim(); }).length <= 40)
        return [block];
      if (capM) {
        var lines = stripTags(capM[1]).split('\n')
          .map(function (l) { return l.trim(); }).filter(Boolean);
        var figOpen = block.match(/^<figure[^>]*>/)[0];
        var imgM = block.match(/<img[^>]*>/);
        var first = [], rest = [], fh = imgM ? 160 : 0;
        lines.forEach(function (ln) {
          var h = blockNatural('<div class="verse"><span>' + esc(ln) + '</span></div>', attrs);
          if (!rest.length && fh + h <= SPLIT_UNIT) { first.push(ln); fh += h; }
          else rest.push(ln);
        });
        out.push(figOpen + (imgM ? imgM[0] : '') +
          (first.length ? '<figcaption style="font-size:.9em;color:inherit;margin-top:.4rem;white-space:pre-line">' +
            esc(first.join('\n')) + '</figcaption>' : '') + '</figure>');
        var vg = [], vh = 0;
        rest.forEach(function (ln) {
          var sp = '<span>' + esc(ln) + '</span>';
          var h = blockNatural('<div class="verse">' + sp + '</div>', attrs);
          if (vg.length && vh + h > SPLIT_UNIT) {
            out.push('<div class="verse">' + vg.join('') + '</div>'); vg = []; vh = 0;
          }
          vg.push(sp); vh += h;
        });
        if (vg.length) out.push('<div class="verse">' + vg.join('') + '</div>');
        return out;
      }
      return [block];
    }
    /* قائمة: مجموعات عناصر */
    if (/^<(ul|ol)[\s>]/.test(block)) {
      var items = topLevelBlocks(block.replace(/^<(ul|ol)[^>]*>/, '').replace(/<\/(ul|ol)>$/, ''));
      var listTag = block.match(/^<(ul|ol)/)[1];
      var lg = [], lh = 0;
      items.forEach(function (li) {
        splitLongBlock(li, attrs).forEach(function (unit) {
          var h = blockNatural(unit, attrs);
          if (lg.length && lh + h > SPLIT_UNIT) {
            out.push('<' + listTag + '>' + lg.join('') + '</' + listTag + '>');
            lg = []; lh = 0;
          }
          lg.push(unit); lh += h;
        });
      });
      if (lg.length) out.push('<' + listTag + '>' + lg.join('') + '</' + listTag + '>');
      return out.length ? out : [block];
    }
    /* حاوية عامة: أبناؤها وحدات تُقسَّم وتُحزم */
    var gm = block.match(/^<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*)<\/\1>$/);
    if (gm && /^(div|section|article|main|blockquote)$/.test(gm[1])) {
      var kids = topLevelBlocks(gm[3]);
      if (kids.length > 1) {
        var units = [];
        kids.forEach(function (k) { units = units.concat(splitLongBlock(k, attrs)); });
        var cg = [], ch = 0;
        units.forEach(function (u) {
          var h = blockNatural(u, attrs);
          if (cg.length && ch + h > SPLIT_UNIT) {
            out.push('<' + gm[1] + gm[2] + '>' + cg.join('') + '</' + gm[1] + '>');
            cg = []; ch = 0;
          }
          cg.push(u); ch += h;
        });
        if (cg.length) out.push('<' + gm[1] + gm[2] + '>' + cg.join('') + '</' + gm[1] + '>');
        return out;
      }
    }
    return splitInlineBlock(block, attrs);
  }
  function splitLongWriterSections(html) {
    var out = String(html).replace(
      /<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g,
      function (all, attrs, inner) {
        /* فكّ غلاف ملاءمة مخبوز سابق (HTML محفوظ) قبل القياس */
        var body = inner;
        var pfitM = body.match(/^\s*<div class="pfit"[^>]*>([\s\S]*)<\/div>\s*(<div class="pnum">[\s\S]*?<\/div>)?\s*$/);
        if (pfitM) body = pfitM[1] + (pfitM[2] || '');
        var est = estimateWriterPage(body, attrs);
        if (est.scale >= SPLIT_SCALE) return all;
        var blocks = topLevelBlocks(
          body.replace(/<div class="pnum">[\s\S]*?<\/div>/, ''));
        /* 1.58: التوزيع للنص النثري الطويل وحده؛ صفحة شعر/أبيات
           (أبيات أو صورة بتعليقها) بلا نثر طويل تبقى صفحة واحدة
           كاملة متوازنة كما 1.52 مهما بلغت أبياتها المعقولة،
           وملاءمتها المخبوزة تصغّرها كلها بتناسق */
        var verseLines = 0, proseH = 0;
        blocks.forEach(function (b) {
          if (/^<div class="verse"/.test(b)) {
            verseLines += (b.match(/<span>/g) || []).length;
          } else if (/^<figure/.test(b)) {
            var cm = b.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/);
            if (cm) verseLines += stripTags(cm[1]).split('\n')
              .filter(function (l) { return l.trim(); }).length;
          } else if (!/^<h2[\s>]/.test(b) && !/class="end"/.test(b)) {
            proseH += blockNatural(b, attrs);
          }
        });
        if (verseLines > 0 && verseLines <= 40 && proseH < 300) return all;
        var units = [];
        blocks.forEach(function (b) { units = units.concat(splitLongBlock(b, attrs)); });
        /* حزم الوحدات صفحاتٍ بمقياس مقروء، والعنوان لا يبقى
           يتيمًا أسفل صفحة، وخاتمة الصفحة مع آخر صفحاتها */
        var groups = [], group = [], used = 0;
        units.forEach(function (u, i) {
          var h = blockNatural(u, attrs);
          var isEnd = /class="end"/.test(u);
          var isHead = /^<h2[\s>]/.test(u);
          if (group.length && !isEnd && used + h > SPLIT_TARGET) {
            groups.push(group); group = []; used = 0;
          } else if (isHead && group.length && used > SPLIT_TARGET * 0.72) {
            groups.push(group); group = []; used = 0;
          }
          group.push(u); used += h;
        });
        if (group.length) groups.push(group);
        if (groups.length < 2) return all;
        /* أنماط الصفحة نفسها لكل صفحاتها، بلا قياس مخبوز قديم */
        var cleanAttrs = attrs
          .replace(/\sdata-printfit="[^"]*"/, '')
          .replace(/--s:[\d.]+;?/g, '').replace(/--wfs:[\d.]+px;?/g, '');
        return groups.map(function (g, gi) {
          var a = gi === 0 ? cleanAttrs
            : cleanAttrs.replace(/\sid="[^"]*"/, '') + ' data-cont="1"';
          return '<section class="writer-chapter"' + a + '>' +
            g.join('\n') + '</section>';
        }).join('\n');
      });
    /* ترقيم الصفحات متسلسل بعد التوزيع، في الملف نفسه */
    var n = 0;
    out = out.replace(
      /<section class="writer-chapter"([^>]*)>([\s\S]*?)<\/section>/g,
      function (all, attrs, inner) {
        n++;
        var pnum = '<div class="pnum">' + toArabicDigits(n) + '</div>';
        var body = /<div class="pnum">[\s\S]*?<\/div>/.test(inner)
          ? inner.replace(/<div class="pnum">[\s\S]*?<\/div>/, pnum)
          : inner + pnum;
        return '<section class="writer-chapter"' + attrs + '>' + body + '</section>';
      });
    return out;
  }

  /* HTML جاهز لحفظ PDF كالتنضيد (1.22): قواعد الطباعة نفسها تُحقن
     فوق أي نسخة قديمة (كتاب كاتب منضّد قبل 1.22 بلا body.writer ولا
     أرقام صفحات يتصلح عند التصدير)، وسكربت ملاءمة يفرض تخطيط
     الطباعة بالمليمتر على الشاشة قبل الطباعة فيقيس كل صفحة
     ويصغّر محتواها الأطول حتى يدخل كله في صفحتها بلا قصّ حرف أو
     صورة وبلا فيض لصفحة فارغة، كما يفعل القارئ على الشاشة. */
  function printFitHTML(html) {
    /* كتاب قديم قبل 1.46: قاعدة الحرف الأول المميز مضمّنة في
       نسخته فتظهر ألف «الحمد لله» ونون «نسخة ناطقة» كبيرتين
       ملوّنتين (لقطتا Hilal) — تُلغى بقاعدة إرث قوية تُحقن عند
       تصدير PDF لكل الكتب، فأول حرف كغيره لونًا وحجمًا */
    var noDropCap = '<style>p.first::first-letter{font-size:inherit !important;' +
      'color:inherit !important;font-weight:inherit !important}</style>';
    html = String(html);
    html = html.indexOf('</head>') >= 0
      ? html.replace('</head>', noDropCap + '</head>')
      : noDropCap + html;
    if (html.indexOf('writer-chapter') < 0) return html;
    /* نسخة سبق حقنها بإصلاح 1.52 (HTML محفوظ أعيد تصديره): لا
       حقن مكرر. أما حقن ما قبل 1.52 فلا يمنع: صفحة 1.51 تطول
       بمحتواها فيفصلها عارض Hilal صفحتين (شكواه) — يُحقن الجديد
       فوقه بقواعد أقوى فيغلبه، وتُخبز الملاءمة في أقسامه. */
    if (html.indexOf('hullat152') >= 0)
      /* HTML محفوظ قبل 1.57: صفحته الطويلة تُوزَّع عند إعادة
         تصديره وتُخبز ملاءمة صفحاتها الجديدة، بلا حقن مكرر */
      return bakeWriterPageFit(splitLongWriterSections(html));
    html = bakeWriterPageFit(splitLongWriterSections(html));
    var fitRules = PRINT_RULES.map(function (r) {
      return r[0].split(',').map(function (sel) {
        return 'html.printfit ' + sel.trim();
      }).join(',') + '{' + r[1] + '}';
    }).join('\n') +
      /* عرض منطقة طباعة A5 نفسه (١٤٨ ناقص هامشين ١٦ = ١١٦مم):
         القياس بعرض الشاشة أو WebView بعرض ١px كان يصغّر بقياس
         خاطئ، فإذا اتسع التخطيط للطباعة كبرت الصورة وخرج آخر
         بيتين عن الصفحة وقصّهما overflow (1.48، لقطتا Hilal) */
      '\nhtml.printfit body{max-width:116mm;margin:0 auto}' +
      /* 1.52: هندسة صفحة واحدة في الشاشة والطباعة معًا وبلا
         سكربت — القسم بارتفاع ١٧١مم وحشو الطباعة نفسه، ومحتواه
         في غلاف .pfit مصغّر بالقياس المخبوز (--s) فيدخل كله
         صفحة واحدة بأبياته كلها، لا قصّ (1.49) ولا فصل صفحتين
         (1.51). تباعدات الأبيات وقيد الصورة مفروضة في الوسطين
         حتى يطابق التقدير المخبوز التخطيط الفعلي. */
      '\n/*hullat152*/body.writer section.writer-chapter[data-printfit]' +
      '{height:171mm !important;min-height:0 !important;' +
      'overflow:hidden !important;position:relative;box-sizing:border-box;' +
      'max-width:116mm;margin:0 auto 1rem;' +
      'padding:5mm 6mm 11mm !important;' +
      'page-break-after:always;break-after:page}' +
      '\nbody.writer section.writer-chapter[data-printfit]:last-of-type' +
      '{page-break-after:auto;break-after:auto}' +
      '\nbody.writer .pfit{width:104mm;margin:0 auto}' +
      /* التصغير المخبوز تخطيطي: خط المتن والعنوان والصورة
         والهوامش بنسبة --s نفسها، فيقصر صندوق المحتوى فعلًا
         ويدخل صفحة واحدة في أي تصفيح، لا تحويل بصري وحده */
      '\nbody.writer section.writer-chapter[data-printfit]' +
      '{font-size:calc(var(--wfs,19.52px) * var(--s,1)) !important}' +
      '\nbody.writer section.writer-chapter[data-printfit] h2.ch' +
      '{margin:0 0 calc(.6rem * var(--s,1));' +
      'font-size:calc(24px * var(--s,1));' +
      'page-break-before:auto;break-before:auto}' +
      '\nbody.writer section.writer-chapter[data-printfit] h2.ch.ptitle' +
      '{font-size:calc(var(--pts,28px) * var(--s,1)) !important}' +
      '\nbody.writer section.writer-chapter[data-printfit] h2.ch .orn' +
      '{font-size:calc(.75rem * var(--s,1))}' +
      '\nbody.writer section.writer-chapter figure{' +
      'margin:calc(.4rem * var(--s,1)) 0}' +
      '\nbody.writer section.writer-chapter figure img{' +
      'width:auto !important;' +
      'max-height:calc(38mm * var(--s,1)) !important;' +
      'max-width:calc(100% * var(--s,1));object-fit:contain}' +
      '\nbody.writer section.writer-chapter figcaption{line-height:1.72}' +
      '\nbody.writer section.writer-chapter .verse{line-height:1.9;' +
      'margin:calc(.8rem * var(--s,1)) 0}' +
      '\nbody.writer section.writer-chapter p{' +
      'margin-bottom:calc(.8rem * var(--s,1))}' +
      '\nbody.writer section.writer-chapter .end{' +
      'margin-top:calc(.5rem * var(--s,1));' +
      'font-size:calc(.85rem * var(--s,1))}' +
      '\nbody.writer .pnum{display:block;position:absolute;bottom:3mm;' +
      'left:0;right:0;margin:0 auto;width:1.9em;height:1.9em;' +
      'line-height:1.9em;border-radius:50%;background:#ffffff;' +
      'border:1px solid #c9a227;color:#3d2a17;text-align:center;' +
      'font-size:11pt;z-index:2}' +
      /* شاشة أضيق من ١٢٤مم: الصفحة كلها تصغّر بنسبة عرض الشاشة
         بوحدات الحاوية إن دعمها العارض، فلا يخرج حرف عن الجانبين */
      '\n@media screen{@supports (width:1cqw){' +
      'body{container-type:inline-size}' +
      'body.writer section.writer-chapter[data-printfit]' +
      '{height:calc(171mm * min(1,100cqw / 124mm)) !important}' +
      'body.writer .pfit{transform:scale(calc(var(--s,1) * ' +
      'min(1,100cqw / 124mm))) !important}}}';
    /* كتاب منضّد قبل 1.30: متن صفحاته بلون قسمها صراحة في PDF،
       وتعليق الصورة كان بلون بني مضمّن فيغلبه الإرث القوي */
    var bodyRules = '\nsection.writer-chapter p,section.writer-chapter .verse,' +
      'section.writer-chapter figcaption,section.writer-chapter .isnad' +
      '{color:inherit !important}';
    var inject = '<style>' + printCSS() + '\n' + fitRules + bodyRules + '</style>' +
      '<script>(function(){' +
      'document.body.classList.add("writer");' +
      /* غلاف قديم قبل 1.29 يتصلح عند التصدير: العنوان أولًا ثم
         «من تأليف الكاتب» ثم اسم الكاتب، و«نسخة منضدة» تُحذف */
      'var fr=document.querySelector(".cover .frame");' +
      'if(fr){var nt=fr.querySelector(".note");if(nt)nt.remove();' +
      'var h1=fr.querySelector("h1"),kk=fr.querySelector(".kicker"),' +
      'au=fr.querySelector(".author"),orns=fr.querySelectorAll(".orn");' +
      'var lb=fr.querySelector(".cover-label");' +
      'if(h1&&!lb){lb=document.createElement("div");' +
      'lb.className="cover-label";lb.textContent="العنوان";}' +
      'if(lb){lb.style.cssText="color:#6b7c2e;font-size:1.4rem;margin-bottom:.2rem";' +
      'fr.insertBefore(lb,fr.firstChild);}' +
      'if(h1&&lb)lb.after(h1);else if(h1)fr.insertBefore(h1,fr.firstChild);' +
      'if(kk&&au){fr.insertBefore(kk,au);}' +
      'if(orns.length&&h1)h1.after(orns[0]);}' +
      'var secs=document.querySelectorAll("section.writer-chapter");' +
      'for(var i=0;i<secs.length;i++){if(!secs[i].querySelector(".pnum")){' +
      'var n=document.createElement("div");n.className="pnum";' +
      'n.textContent=String(i+1).replace(/[0-9]/g,function(d){return "٠١٢٣٤٥٦٧٨٩"[+d];});' +
      'secs[i].appendChild(n);}}' +
      /* الملاءمة (1.52): الملاءمة المخبوزة في الملف تعمل بلا هذا
         السكربت أصلًا؛ وإن شغّله العارض قاس بدقة: طباعةً — WebView
         حفظ PDF المرفق بـ١px أو ما قبل الطباعة — بعرض ١١٦مم
         حتمًا، وشاشةً بعرض القسم الفعلي وارتفاعه، فيدخل المحتوى
         كله صفحة واحدة بأبياته كلها في الحالين. إعادة القياس عند
         تحميل الصور والخطوط وتغيّر الحجم. */
      'function ensureWrap(el){var wrap=el.querySelector(":scope > .pfit");' +
      'if(!wrap){wrap=document.createElement("div");wrap.className="pfit";' +
      'Array.prototype.slice.call(el.childNodes).forEach(function(nd){' +
      'if(!(nd.classList&&nd.classList.contains("pnum")))wrap.appendChild(nd);});' +
      'el.insertBefore(wrap,el.firstChild);}return wrap;}' +
      'function fit(pm){var printMode=pm===true||window.innerWidth<200;' +
      'document.documentElement.classList.toggle("printfit",printMode);' +
      'document.documentElement.classList.toggle("screenfit",!printMode);' +
      /* شاشةً (1.52): قياس دقيق لكل قسم كاتب على ارتفاع صفحته
         وعرضه الفعليين فيصغّر محتواه ليدخل صفحة واحدة كاملة؛
         الغلاف والفهرس بلا تصغير. إن لم يقس العارض (أبعاد صفر)
         بقيت الملاءمة المخبوزة كما هي. */
      'if(!printMode){document.querySelectorAll(".cover,.toc")' +
      '.forEach(function(el){var w0=el.querySelector(":scope > .pfit");' +
      'if(w0)w0.style.transform="";});' +
      'document.querySelectorAll("section.writer-chapter")' +
      '.forEach(function(el){var wrap=ensureWrap(el);' +
      'el.style.removeProperty("height");' +
      'el.style.removeProperty("overflow");' +
      'wrap.querySelectorAll("img").forEach(function(im){' +
      'im.style.maxHeight="38mm";' +
      'if(!im.complete)im.addEventListener("load",function(){fit(pm);});});' +
      'wrap.style.transform="none";' +
      'var cs=getComputedStyle(el);' +
      'var availH=el.clientHeight-(parseFloat(cs.paddingTop)||0)-' +
      '(parseFloat(cs.paddingBottom)||0)-10;' +
      'var availW=el.clientWidth-(parseFloat(cs.paddingLeft)||0)-' +
      '(parseFloat(cs.paddingRight)||0);' +
      'var natH=Math.max(wrap.scrollHeight||0,wrap.offsetHeight||0);' +
      'var natW=Math.max(wrap.scrollWidth||0,wrap.offsetWidth||0);' +
      'if(availH<=0||availW<=0||!natH||!natW){' +
      'wrap.style.transform="";return;}' +
      'var s=Math.min(1,availH/natH,availW/natW);if(s<1)s*=0.99;' +
      'wrap.style.transformOrigin="top center";' +
      'wrap.style.transform=s<1?"scale("+s+")":"";' +
      'el.setAttribute("data-printfit",s);});return;}' +
      'var bw=document.body.style.width;document.body.style.width="116mm";' +
      'document.querySelectorAll(".cover,.toc,section.writer-chapter").forEach(function(el){' +
      /* فرض ارتفاع الطباعة وقصّها مؤقتًا inline بأولوية قصوى
         للقياس والتصغير في PDF وحده (1.51) */
      'el.style.setProperty("height","171mm","important");' +
      'el.style.setProperty("overflow","hidden","important");' +
      'var wrap=ensureWrap(el);' +
      'wrap.querySelectorAll("img").forEach(function(im){im.style.maxHeight="38mm";' +
      'if(!im.complete)im.addEventListener("load",function(){fit(pm);});});' +
      'wrap.style.transform="none";' +
      'var cs=getComputedStyle(el);' +
      'var availH=el.clientHeight-(parseFloat(cs.paddingTop)||0)-(parseFloat(cs.paddingBottom)||0)-34;' +
      'var availW=el.clientWidth-(parseFloat(cs.paddingLeft)||0)-(parseFloat(cs.paddingRight)||0);' +
      'var natH=Math.max(wrap.scrollHeight||0,wrap.offsetHeight||0);' +
      'var natW=Math.max(wrap.scrollWidth||0,wrap.offsetWidth||0);' +
      'if(availH<=0||availW<=0||!natH)return;' +
      'var s=Math.min(1,availH/natH,availW/natW);if(s<1)s*=0.97;' +
      'wrap.style.transformOrigin="top center";' +
      'wrap.style.transform=s<1?"scale("+s+")":"";' +
      'el.setAttribute("data-printfit",s);});' +
      'document.body.style.width=bw;}' +
      'fit();window.addEventListener("load",function(){fit();});' +
      'window.addEventListener("resize",function(){fit();});' +
      'window.addEventListener("beforeprint",function(){fit(true);});' +
      'window.addEventListener("afterprint",function(){fit();});' +
      'if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);' +
      'if(window.requestAnimationFrame)requestAnimationFrame(function(){requestAnimationFrame(fit);});' +
      '})();<\/script>';
    return String(html).replace('</body>', inject + '</body>');
  }
  function printBookHTML(book, theme) {
    var html = renderBookHTML(book, theme);
    return book.writer ? printFitHTML(html) : html;
  }

  /* نص عادي من الكتاب (للمشاركة والقراءة الصوتية والتصحيح) */
  function bookToText(book) {
    var out = [book.title, book.author, ''];
    book.chapters.forEach(function (c) {
      if (c.title) out.push('## ' + c.title, '');
      c.blocks.forEach(function (b) {
        if (b.type === 'image') out.push('[[صورة:' + b.id + ']]');
        else if (b.type === 'verse') b.lines.forEach(function (p) { out.push(p.join(' ❁ ')); });
        else if (b.type === 'hadith') out.push(b.num + ' - ' + (b.isnad ? b.isnad + ' ' : '') + b.text);
        else out.push(b.text);
        out.push('');
      });
    });
    return out.join('\n');
  }

  var api = {
    THEMES: THEMES, esc: esc, cleanPunctuation: cleanPunctuation,
    toArabicDigits: toArabicDigits, parseText: parseText, parseTextAsync: parseTextAsync,
    renderBookHTML: renderBookHTML, renderBookHTMLAsync: renderBookHTMLAsync, bookCSS: bookCSS, bookToText: bookToText,
    printBookHTML: printBookHTML, printFitHTML: printFitHTML,
    estimateWriterPage: estimateWriterPage, bakeWriterPageFit: bakeWriterPageFit,
    splitLongWriterSections: splitLongWriterSections,
    headingOf: headingOf, hadithOf: hadithOf, isVerseLine: isVerseLine,
    renderInline: renderInline, isValidUrl: isValidUrl
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.HullatEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
