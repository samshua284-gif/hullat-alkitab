/* حُلّة الكتاب — محرر «اكتب كتابك»: صفحات، خطوط وألوان، حفظ تلقائي، تنضيد وتصدير */
(function () {
  'use strict';
  var E = window.HullatEngine, A = window.HullatApp;
  var $ = function (id) { return document.getElementById(id); };
  var drafts = A.store.get('drafts', []); // [{id,title,author,style,pages:[{title,text,style}],updated}]
  var cur = null, pageIdx = 0, saveTimer = null;
  var DEFAULT_STYLE = { font: "'Noto Naskh Arabic',serif", size: 20, color: '#3d2a17', bg: '#fbf3df' };
  /* لون وحجم مستقلان لعنوان الكتاب واسم الكاتب (1.17)، وافتراضيهما
     مظهرهما الحالي تمامًا (لون قالب الصحراوي وحجماه في القارئ)
     فلا يتغير كتابه القائم حتى يغيّر بنفسه */
  var DEFAULT_TITLE_STYLE = { color: '#8a5a2b', size: 42 };
  var DEFAULT_AUTHOR_STYLE = { color: '#8a6d4a', size: 23 };
  var DEFAULT_PAGE_TITLE_SIZE = 28; /* حجم عنوان الصفحة الحالي في القارئ */
  /* عبارة الغلاف فوق اسم الكاتب (1.41): اختيار صريح بين
     «من تأليف الكاتب» و«من تأليف الشاعر» يُحفظ مع المسودة،
     والمسودة القديمة بلا اختيار تبقى «من تأليف الكاتب» كما هي */
  var KICKERS = ['من تأليف الكاتب', 'من تأليف الشاعر'];
  function ensureKicker(d) {
    if (KICKERS.indexOf(d.kicker) < 0) d.kicker = KICKERS[0];
  }
  function renderKicker() {
    if (!cur) return;
    ensureKicker(cur);
    document.querySelectorAll('input[name="wrKicker"]').forEach(function (r) {
      r.checked = r.value === cur.kicker;
    });
  }
  function ensureTitleStyles(d) {
    if (!d.titleStyle) d.titleStyle = Object.assign({}, DEFAULT_TITLE_STYLE);
    if (!d.authorStyle) d.authorStyle = Object.assign({}, DEFAULT_AUTHOR_STYLE);
  }

  function persist() { A.store.set('drafts', drafts); }
  function autosave() {
    if (!cur) return;
    syncFromForm();
    cur.updated = Date.now();
    persist();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك ✓';
    renderDrafts();
  }
  function queueSave() { clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 500); }

  function pageCountLabel(n) {
    if (n === 1) return 'صفحة واحدة';
    if (n === 2) return 'صفحتان';
    if (n >= 3 && n <= 10) return E.toArabicDigits(n) + ' صفحات';
    return E.toArabicDigits(n) + ' صفحة';
  }
  function renderDrafts() {
    var box = $('draftsBox');
    if (!drafts.length) {
      box.innerHTML = '<p class="note" style="margin-top:16px">لا مسودات بعد. ابدأ كتابك الأول، وسيُحفظ تلقائيًا صفحةً صفحة.</p>';
      return;
    }
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> مسوداتي</h2>' + drafts.map(function (d) {
      return '<div class="card result" data-id="' + d.id + '"><div class="t">' + E.esc(d.title || 'كتاب بلا عنوان') + '</div>' +
        /* بلا نقطة فاصلة ملاصقة للعدد (1.41): «هلال الدرعي · ٣ صفحة»
           قُرئت «٣٠ صفحة» في لقطة Hilal، فالعدد وحده بصيغته الصحيحة */
        '<div class="d">' + (d.author ? E.esc(d.author) + ' — ' : '') +
        pageCountLabel(d.pages.length) + ' — انقر للفتح والكتابة</div>' +
        '<button type="button" class="btn alt small wr-draft-del" data-deldraft="' + d.id + '">حذف المسودة</button></div>';
    }).join('');
    box.querySelectorAll('.result').forEach(function (el) {
      el.onclick = function () { openDraft(el.dataset.id); };
    });
    box.querySelectorAll('[data-deldraft]').forEach(function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        drafts = drafts.filter(function (d) { return d.id !== b.dataset.deldraft; });
        if (cur && cur.id === b.dataset.deldraft) { cur = null; $('wrEditor').style.display = 'none'; }
        persist(); renderDrafts(); A.toast('حُذفت المسودة');
      };
    });
  }

  function newDraft() {
    var d = {
      id: 'd' + Date.now().toString(36), title: '', author: '', kicker: KICKERS[0],
      titleStyle: Object.assign({}, DEFAULT_TITLE_STYLE),
      authorStyle: Object.assign({}, DEFAULT_AUTHOR_STYLE),
      style: Object.assign({}, DEFAULT_STYLE),
      pages: [{ title: '', text: '', style: Object.assign({}, DEFAULT_STYLE) }], images: {}, updated: Date.now()
    };
    drafts.unshift(d); persist();
    openDraft(d.id);
  }
  function openDraft(id) {
    /* مزامنة المسودة المفتوحة قبل التبديل: وإلا كتب الحفظ المؤجل
       محررها فوق المسودة الجديدة أو ضاع آخر تعديل فيها */
    if (cur && cur.id !== id) { clearTimeout(saveTimer); autosave(); }
    cur = drafts.filter(function (d) { return d.id === id; })[0];
    if (!cur) return;
    ensureTitleStyles(cur); /* مسودة قديمة: الافتراضي مظهرها الحالي */
    pageIdx = 0;
    $('wrScope').value = 'page'; /* الافتراضي عند فتح المسودة: الصفحة الحالية فقط */
    $('wrEditor').style.display = 'block';
    $('wrTitle').value = cur.title; $('wrAuthor').value = cur.author;
    renderKicker();
    renderTitleStyles();
    renderPage();
    $('wrEditor').scrollIntoView();
  }
  function pageStyle() {
    var p = cur.pages[pageIdx];
    return Object.assign({}, cur.style, p.style || {});
  }
  /* معاينة لون عنوان الكتاب واسم الكاتب وحجميهما في حقليهما،
     واختياراتهما مستقلة عن لون متن الصفحات وحجمه */
  function renderTitleStyles() {
    if (!cur) return;
    ensureTitleStyles(cur);
    $('wrTitleColor').value = cur.titleStyle.color;
    $('wrTitleSize').value = cur.titleStyle.size;
    $('wrTitleSizeVal').textContent = E.toArabicDigits(cur.titleStyle.size);
    $('wrTitle').style.color = cur.titleStyle.color;
    $('wrTitle').style.fontSize = Math.min(34, cur.titleStyle.size) + 'px';
    $('wrAuthorColor').value = cur.authorStyle.color;
    $('wrAuthorSize').value = cur.authorStyle.size;
    $('wrAuthorSizeVal').textContent = E.toArabicDigits(cur.authorStyle.size);
    $('wrAuthor').style.color = cur.authorStyle.color;
    $('wrAuthor').style.fontSize = Math.min(30, cur.authorStyle.size) + 'px';
  }
  function applyTitleStyleChange() {
    if (!cur) return;
    ensureTitleStyles(cur);
    cur.titleStyle = { color: $('wrTitleColor').value, size: +$('wrTitleSize').value };
    cur.authorStyle = { color: $('wrAuthorColor').value, size: +$('wrAuthorSize').value };
    renderTitleStyles();
    syncFromForm(); cur.updated = Date.now(); persist();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك ✓';
  }
  ['wrTitleColor', 'wrTitleSize', 'wrAuthorColor', 'wrAuthorSize'].forEach(function (id) {
    $(id).addEventListener('input', applyTitleStyleChange);
    $(id).addEventListener('change', applyTitleStyleChange);
  });
  document.querySelectorAll('input[name="wrKicker"]').forEach(function (r) {
    r.addEventListener('change', function () { if (cur) autosave(); });
  });
  /* لون عنوان الصفحة وحجمه مستقلان عن متنها، ولكل صفحة اختيارها */
  function renderPageTitleStyle() {
    var p = cur.pages[pageIdx], st = pageStyle();
    var ts = p.titleStyle || { color: st.color, size: DEFAULT_PAGE_TITLE_SIZE };
    $('wrPageTitleColor').value = ts.color;
    $('wrPageTitleSize').value = ts.size;
    $('wrPageTitleSizeVal').textContent = E.toArabicDigits(ts.size);
    $('wrPageTitle').style.color = ts.color;
    $('wrPageTitle').style.fontSize = Math.min(32, ts.size) + 'px';
  }
  function applyPageTitleStyleChange() {
    if (!cur) return;
    var ts = {
      color: $('wrPageTitleColor').value, size: +$('wrPageTitleSize').value
    };
    if ($('wrScope').value === 'book') {
      /* «الكتاب كله» يشمل عنوان كل صفحة (1.39): كان تغييره يمسّ
         الحالية وحدها مهما كان الاختيار، من أي صفحة غيّرت */
      cur.pages.forEach(function (pg) { pg.titleStyle = Object.assign({}, ts); });
    } else {
      cur.pages[pageIdx].titleStyle = ts;
    }
    renderPageTitleStyle();
    syncFromForm(); cur.updated = Date.now(); persist();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك ✓';
  }
  ['wrPageTitleColor', 'wrPageTitleSize'].forEach(function (id) {
    $(id).addEventListener('input', applyPageTitleStyleChange);
    $(id).addEventListener('change', applyPageTitleStyleChange);
  });
  /* محرر يعرض الصور في مواضعها: صيغة الحفظ باقية كما هي
     (نص فيه [[صورة:id]])، والعرض يحوّل العلامة صورةً فعليًا
     داخل الصفحة، والحفظ يعيدها علامة في النص المحفوظ */
  var IMG_W = { small: '45%', medium: '70%', full: '100%' };
  function figureHTML(id) {
    var img = (cur.images || {})[id] || {};
    /* شريط أزرار ظاهر دائمًا تحت الصورة نفسها: لا اعتماد على نقر
       الصورة ولا على لوحة بعيدة أسفل الصفحة لا يراها الكاتب */
    return '<figure class="wr-fig" contenteditable="false" data-img="' + id + '">' +
      '<img draggable="false" src="' + (img.data || '') + '" style="width:' + (IMG_W[img.size] || '70%') + '" alt=""/>' +
      (img.caption ? '<figcaption>' + E.esc(img.caption) + '</figcaption>' : '') +
      '<div class="wr-figbar">' +
      '<button type="button" data-act="smaller" data-id="' + id + '">تصغير −</button>' +
      '<button type="button" data-act="bigger" data-id="' + id + '">تكبير +</button>' +
      '<button type="button" data-act="up" data-id="' + id + '">لأعلى ↑</button>' +
      '<button type="button" data-act="down" data-id="' + id + '">لأسفل ↓</button>' +
      '<button type="button" data-act="caption" data-id="' + id + '">تعليق</button>' +
      '<button type="button" data-act="del" data-id="' + id + '">حذف الصورة</button>' +
      '</div></figure>';
  }
  function textToEditorHTML(text) {
    return String(text || '').split(/(\[\[صورة:[A-Za-z0-9_-]+\]\])/g).map(function (part) {
      var m = part.match(/^\[\[صورة:([A-Za-z0-9_-]+)\]\]$/);
      if (m) return figureHTML(m[1]);
      return E.esc(part)
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
          '<a href="$2" class="wr-link" contenteditable="false" data-url="$2">$1</a>')
        .replace(/\n/g, '<br>');
    }).join('');
  }
  function serializeEditor() {
    var out = [];
    (function walk(node) {
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { out.push(n.data); return; }
        if (n.nodeType !== 1) return;
        var tag = n.tagName;
        if (tag === 'BR') { out.push('\n'); return; }
        if (tag === 'A' && n.dataset.url) {
          out.push('[' + n.textContent + '](' + n.dataset.url + ')'); return;
        }
        if (tag === 'FIGURE' && n.dataset.img) {
          out.push('\n[[صورة:' + n.dataset.img + ']]\n'); return;
        }
        if (tag === 'DIV' || tag === 'P') {
          var cur2 = out.join('');
          if (cur2 && !/\n$/.test(cur2)) out.push('\n');
          walk(n);
          out.push('\n');
          return;
        }
        walk(n);
      });
    })($('wrPage'));
    return out.join('').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, '');
  }
  function renderPage() {
    var p = cur.pages[pageIdx], st = pageStyle();
    $('wrCounter').textContent = 'الصفحة ' + E.toArabicDigits(pageIdx + 1) + ' من ' + E.toArabicDigits(cur.pages.length);
    $('wrPageTitle').value = p.title || '';
    renderPageTitleStyle();
    var ta = $('wrPage');
    ta.innerHTML = textToEditorHTML(p.text || '');
    ta.style.fontFamily = st.font;
    ta.style.fontSize = st.size + 'px';
    ta.style.color = st.color;
    ta.style.background = st.bg;
    $('wrFont').value = st.font;
    $('wrSize').value = st.size;
    if ($('wrSizeVal')) $('wrSizeVal').textContent = E.toArabicDigits(st.size);
    $('wrColor').value = st.color;
    $('wrBg').value = st.bg;
    renderImages(null);
    /* النطاق لا يُصفَّر عند الانتقال بين الصفحات (1.39): كان يعود
       «هذه الصفحة فقط» صامتًا، فمن اختار «الكتاب كله» ثم انتقل
       للثانية وغيّر لم يجد أثرًا على بقية الكتاب (شكوى Hilal) */
    $('wrPrev').disabled = pageIdx === 0;
    $('wrNext').disabled = pageIdx === cur.pages.length - 1;
  }
  function syncFromForm() {
    if (!cur) return;
    cur.title = $('wrTitle').value.trim();
    cur.author = $('wrAuthor').value.trim();
    var kp = document.querySelector('input[name="wrKicker"]:checked');
    if (kp && KICKERS.indexOf(kp.value) >= 0) cur.kicker = kp.value;
    cur.pages[pageIdx].title = $('wrPageTitle').value.trim();
    cur.pages[pageIdx].text = serializeEditor();
  }
  function gotoPage(i) {
    syncFromForm(); autosave();
    pageIdx = Math.max(0, Math.min(cur.pages.length - 1, i));
    renderPage();
  }

  $('wrNew').onclick = newDraft;
  $('wrPrev').onclick = function () { gotoPage(pageIdx - 1); };
  $('wrNext').onclick = function () { gotoPage(pageIdx + 1); };
  $('wrAddPage').onclick = function () {
    if (!cur) return;
    syncFromForm(); /* محتوى الصفحة الحالية يُحفظ فيها هي أولًا */
    /* الصفحة الجديدة تُلحق بآخر الكتاب دائمًا (1.28): كانت تُدخل
       بعد الحالية، فمن أضاف وهو في الأولى انتقلت صفحته إلى
       الثانية ولم يجدها في آخر كتابه بعد التنضيد كما يتوقع.
       تبدأ بمظهر آخر صفحة ثم تستقل بألوانها وحجمها */
    var last = cur.pages[cur.pages.length - 1];
    cur.pages.push({ title: '', text: '',
      style: Object.assign({}, cur.style, last.style || {}),
      titleStyle: last.titleStyle ? Object.assign({}, last.titleStyle) : null });
    pageIdx = cur.pages.length - 1;
    /* بلا autosave قبل العرض: مزامنتها تكتب محرر الصفحة السابقة
       فوق الصفحة الجديدة الفارغة فتظهر نسخة منها لا صفحة مستقلة */
    cur.updated = Date.now(); persist(); renderDrafts(); renderPage();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك ✓';
    A.toast('أُضيفت صفحة جديدة في آخر الكتاب: الصفحة ' +
      E.toArabicDigits(pageIdx + 1) + ' من ' + E.toArabicDigits(cur.pages.length));
  };
  $('wrDelPage').onclick = function () {
    if (!cur) return;
    if (cur.pages.length === 1) { A.toast('لا تُحذف الصفحة الوحيدة'); return; }
    /* بلا autosave هنا: مزامنتها تكتب نص الصفحة المحذوفة فوق التالية */
    cur.title = $('wrTitle').value.trim(); cur.author = $('wrAuthor').value.trim();
    cur.pages.splice(pageIdx, 1);
    pageIdx = Math.max(0, pageIdx - 1);
    cur.updated = Date.now(); persist(); renderDrafts(); renderPage();
    A.toast('حُذفت الصفحة');
  };
  ['wrTitle', 'wrAuthor', 'wrPageTitle', 'wrPage'].forEach(function (id) {
    $(id).addEventListener('input', queueSave);
  });

  function applyStyleChange() {
    if (!cur) return;
    var st = {
      font: $('wrFont').value, size: +$('wrSize').value,
      color: $('wrColor').value, bg: $('wrBg').value
    };
    if ($('wrScope').value === 'book') {
      /* اختيار صريح منه: يطبق على الكتاب كله، كل صفحة بنسختها */
      cur.style = Object.assign({}, st);
      cur.pages.forEach(function (pg) { pg.style = Object.assign({}, st); });
    } else {
      /* الافتراضي: الصفحة الحالية فقط. تُثبَّت أنماط بقية الصفحات
         الفعلية أولًا حتى لا ترث تغييرًا لم تقصده (شكوى Hilal:
         تغيير الثانية ينطبق على الأولى) */
      cur.pages.forEach(function (pg) {
        if (!pg.style) pg.style = Object.assign({}, cur.style);
      });
      cur.pages[pageIdx].style = st;
    }
    /* أثر فوري على المحرر نفسه بلا إعادة رسمه: إعادة الرسم كانت
       تقتل المؤشر والتحديد وتفصل الكاتب عن موضعه */
    var ta = $('wrPage');
    ta.style.fontFamily = st.font; ta.style.fontSize = st.size + 'px';
    ta.style.color = st.color; ta.style.background = st.bg;
    if ($('wrSizeVal')) $('wrSizeVal').textContent = E.toArabicDigits(st.size);
    syncFromForm(); cur.updated = Date.now(); persist();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك ✓';
  }
  ['wrFont', 'wrSize', 'wrColor', 'wrBg'].forEach(function (id) {
    $(id).addEventListener('input', applyStyleChange);
    $(id).addEventListener('change', applyStyleChange);
  });
  /* اختيار «الكتاب كله» يطبّق نمط الصفحة الحالية على الكتاب كله
     فور اختياره (1.37): كان الاختيار وحده لا يفعل شيئًا حتى
     يغيّر لونًا أو حجمًا بعده، فبدت الميزة لا تعمل (لقطة Hilal) */
  $('wrScope').addEventListener('change', function () {
    if (!cur || $('wrScope').value !== 'book') return;
    applyStyleChange();
    /* وعنوان الصفحة الحالية بلونه وحجمه على عناوين الصفحات كلها،
       وعنوان الكتاب واسم الكاتب على الغلاف أصلًا للكتاب كله */
    var p = cur.pages[pageIdx];
    if (p.titleStyle) {
      var ts = Object.assign({}, p.titleStyle);
      cur.pages.forEach(function (pg) { pg.titleStyle = Object.assign({}, ts); });
      cur.updated = Date.now(); persist();
    }
    A.toast('طُبّق لون هذه الصفحة وعنوانها وحجم خطها على الكتاب كله');
  });

  /* إعادة ضبط الأنماط: لا تمسّ النصوص أو الصور أو ترتيب الصفحات. */
  function defaultPageTitleStyle() {
    return { color: DEFAULT_STYLE.color, size: DEFAULT_PAGE_TITLE_SIZE };
  }
  function resetCurrentPageStyles() {
    if (!cur) return;
    syncFromForm();
    cur.pages[pageIdx].style = Object.assign({}, DEFAULT_STYLE);
    cur.pages[pageIdx].titleStyle = defaultPageTitleStyle();
    cur.updated = Date.now(); persist(); renderPage();
    $('wrSaved').textContent = 'أُعيدت أنماط هذه الصفحة إلى الافتراضي ✓';
  }
  function resetBookPageStyles() {
    if (!cur) return;
    syncFromForm();
    cur.style = Object.assign({}, DEFAULT_STYLE);
    cur.pages.forEach(function (pg) {
      pg.style = Object.assign({}, DEFAULT_STYLE);
      pg.titleStyle = defaultPageTitleStyle();
    });
    cur.updated = Date.now(); persist(); renderTitleStyles(); renderPage();
    $('wrSaved').textContent = 'أُعيدت أنماط صفحات الكتاب كلها إلى الافتراضي ✓';
  }
  function resetAllDefaultStyles() {
    if (!cur) return;
    syncFromForm();
    cur.style = Object.assign({}, DEFAULT_STYLE);
    cur.pages.forEach(function (pg) {
      pg.style = Object.assign({}, DEFAULT_STYLE);
      pg.titleStyle = defaultPageTitleStyle();
    });
    cur.titleStyle = Object.assign({}, DEFAULT_TITLE_STYLE);
    cur.authorStyle = Object.assign({}, DEFAULT_AUTHOR_STYLE);
    renderTitleStyles(); renderPage();
    cur.updated = Date.now(); persist();
    $('wrSaved').textContent = 'أُعيدت جميع إعدادات الخط والألوان إلى القيم الافتراضية ✓';
  }
  /*
   * لا نستخدم window.confirm هنا: MainActivity لا يثبت WebChromeClient،
   * ولذلك لا تُعرض نافذة JavaScript confirm داخل WebView على Android
   * ويُلغى الحدث بصمت. أزرار إعادة الضبط تنفّذ مباشرة وتعرض نتيجة الحفظ.
   */
  $('wrResetPage').type = 'button';
  $('wrResetBook').type = 'button';
  $('wrResetAll').type = 'button';
  $('wrResetPage').onclick = function (ev) {
    ev.preventDefault();
    if (cur) resetCurrentPageStyles();
    else A.toast('افتح مسودة أولًا لإعادة ضبط الصفحة');
  };
  $('wrResetBook').onclick = function (ev) {
    ev.preventDefault();
    if (cur) resetBookPageStyles();
    else A.toast('افتح مسودة أولًا لإعادة ضبط صفحات الكتاب');
  };
  $('wrResetAll').onclick = function (ev) {
    ev.preventDefault();
    if (cur) resetAllDefaultStyles();
    else A.toast('افتح مسودة أولًا لإعادة جميع الإعدادات');
  };

  /* التنضيد: كل صفحة فصل بعنوانها، بأنماط الكاتب */
  function draftToBook() {
    syncFromForm();
    ensureTitleStyles(cur);
    /* كل صفحة كتبها صفحة كتاب واحدة بمحتواها، بلا عنوان تلقائي
       «الصفحة ١» فوقها (1.17): عنوانها الاختياري وحده إن كتبه،
       وصفحة فارغة تبقى صفحة في الكتاب لا تُحذف من عدده */
    var chapters = cur.pages.map(function (p) {
      var parsed = E.parseText(p.text || '', {});
      var blocks = [];
      parsed.chapters.forEach(function (c) { blocks = blocks.concat(c.blocks); });
      if (!blocks.length) blocks = [{ type: 'p', text: '' }];
      return { title: p.title || '', blocks: blocks,
        titleStyle: p.titleStyle ? Object.assign({}, p.titleStyle) : null,
        style: Object.assign({}, cur.style, p.style || {}) }; /* كل صفحة بنمطها المستقل */
    });
    return {
      writer: true, /* كتاب كاتب: أنماط صفحاته كما اختارها، بلا حرف أول مميز */
      title: cur.title || 'كتاب بلا عنوان', author: cur.author, images: cur.images || {},
      titleStyle: Object.assign({}, cur.titleStyle),
      authorStyle: Object.assign({}, cur.authorStyle),
      kicker: KICKERS.indexOf(cur.kicker) >= 0 ? cur.kicker : KICKERS[0],
      note: '' /* بلا «نسخة منضدة» على الغلاف (1.29) */,
      chapters: chapters
    };
  }
  function styledBookHTML() {
    var book = draftToBook();
    var html = E.printBookHTML(book, A.settings.readTheme); /* PDF كالتنضيد: كل صفحة صفحة واحدة (1.22) */
    var st = cur.style;
    var extra = '<style>body{font-family:' + st.font + ';font-size:' + (st.size / 16) + 'rem;' +
      'color:' + st.color + ';background:' + st.bg + '}</style>';
    /* أنماط الصفحات الخاصة مضمّنة في أقسام فصولها من المحرك نفسه؛
       كانت هنا قواعد #ch تصل العنوان وحده فتظهر الفقرات بلون القالب */
    return html.replace('</head>', extra + '</head>');
  }
  $('wrTypeset').onclick = function () {
    if (!cur) return;
    autosave();
    var id = A.addBookToLibrary(draftToBook(), cur.libraryId);
    cur.libraryId = id; persist();
    A.toast('نُضّد كتابك وأُضيف إلى مكتبتي للمعاينة');
    A.openBook(id, { fromStart: true, fromWriter: true }); /* فور التنضيد: من الغلاف، والخروج لقائمة «اكتب كتابك» */
  };
  $('wrPdf').onclick = function () {
    if (!cur) return;
    autosave();
    var html = styledBookHTML(), title = cur.title || 'كتابي';
    if (!A.bridgeCall('printHtml', [html, title], function (ok, msg) { A.toast(msg); })) {
      var w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print();
    }
  };
  $('wrTypesetEnd').onclick = function () { $('wrTypeset').click(); };
  $('wrPdfEnd').onclick = function () { $('wrPdf').click(); };
  $('wrToLibrary').onclick = function () {
    if (!cur) return;
    autosave();
    cur.libraryId = A.addBookToLibrary(draftToBook(), cur.libraryId); persist();
    A.toast('أُضيف «' + (cur.title || 'كتابك') + '» إلى مكتبتي');
    A.show('home');
  };
  $('wrDeleteDraft').onclick = function () {
    if (!cur) return;
    drafts = drafts.filter(function (d) { return d.id !== cur.id; });
    persist(); cur = null;
    $('wrEditor').style.display = 'none';
    renderDrafts();
    A.toast('حُذفت المسودة');
  };

  /* ---------- صور الصفحة ---------- */
  function pageImageIds() {
    var ids = [], re = /\[\[صورة:([A-Za-z0-9_-]+)\]\]/g, m;
    var text = cur.pages[pageIdx].text || '';
    while ((m = re.exec(text))) ids.push(m[1]);
    return ids;
  }
  /* أزرار الصورة تظهر عند نقرها داخل الصفحة: تعليق وحجم ونقل وحذف */
  function selectFigure(id) {
    $('wrPage').querySelectorAll('figure.wr-fig').forEach(function (f) {
      f.classList.toggle('selected', f.dataset.img === id);
    });
    renderImages(id);
  }
  var SIZE_ORDER = ['small', 'medium', 'full'];
  function resizeImage(id, dir) {
    cur.images = cur.images || {};
    var img = cur.images[id]; if (!img) return;
    var i = SIZE_ORDER.indexOf(img.size || 'medium');
    i = Math.max(0, Math.min(SIZE_ORDER.length - 1, i + dir));
    img.size = SIZE_ORDER[i];
    var fig = $('wrPage').querySelector('figure[data-img="' + id + '"]');
    if (fig) fig.querySelector('img').style.width = IMG_W[img.size];
    syncFromForm(); cur.updated = Date.now(); persist(); renderDrafts();
    A.toast('حجم الصورة: ' + (img.size === 'small' ? 'صغير' : img.size === 'medium' ? 'متوسط' : 'كامل العرض'));
  }
  function deleteImage(id) {
    var fig = $('wrPage').querySelector('figure[data-img="' + id + '"]');
    if (fig) fig.remove();
    if (cur.images) delete cur.images[id];
    syncFromForm(); cur.updated = Date.now(); persist(); renderDrafts();
    renderImages(null);
    A.toast('حُذفت الصورة');
  }
  function moveImage(id, dir) {
    syncFromForm();
    var lines = cur.pages[pageIdx].text.split('\n');
    var marker = '[[صورة:' + id + ']]';
    var idx = lines.findIndex(function (l) { return l.trim() === marker; });
    if (idx < 0) { A.toast('الصورة في أول الصفحة أو آخرها'); return; }
    lines.splice(idx, 1);
    var target = dir < 0 ? Math.max(0, idx - 2) : Math.min(lines.length, idx + 2);
    if (target === idx) { A.toast(dir < 0 ? 'الصورة في أول الصفحة' : 'الصورة في آخر الصفحة'); }
    lines.splice(target, 0, marker);
    cur.pages[pageIdx].text = lines.join('\n');
    cur.updated = Date.now(); persist(); renderDrafts();
    renderPage(); selectFigure(id);
  }
  /* لمس ونقر: أزرار الصورة الظاهرة تعمل بحدث اللمس نفسه، ونقر
     الصورة يفتح لوحة تعليقها أسفل المحرر مباشرة ويمرّر إليها */
  function onEditorTap(ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (btn) {
      ev.preventDefault(); ev.stopPropagation();
      var id = btn.dataset.id, act = btn.dataset.act;
      if (act === 'smaller') resizeImage(id, -1);
      else if (act === 'bigger') resizeImage(id, 1);
      else if (act === 'del') deleteImage(id);
      else if (act === 'up') moveImage(id, -1);
      else if (act === 'down') moveImage(id, 1);
      else if (act === 'caption') {
        selectFigure(id);
        var cap = document.querySelector('[data-cap="' + id + '"]');
        if (cap) { cap.scrollIntoView({ block: 'center' }); cap.focus(); }
      }
      return;
    }
    var link = ev.target.closest ? ev.target.closest('a.wr-link') : null;
    if (link) {
      ev.preventDefault();
      editingLink = link;
      $('wrLinkText').value = link.textContent;
      $('wrLinkUrl').value = link.dataset.url || '';
      $('wrLinkInsert').textContent = 'حفظ تعديل الرابط';
      $('wrLinkDelete').style.display = '';
      var box = $('wrLinkBox');
      box.style.display = 'block';
      box.scrollIntoView({ block: 'center' });
      return;
    }
    var fig = ev.target.closest ? ev.target.closest('figure.wr-fig') : null;
    if (fig) selectFigure(fig.dataset.img);
  }
  $('wrPage').addEventListener('click', onEditorTap);
  $('wrPage').addEventListener('paste', function (ev) {
    /* لصق نص صافٍ بلا تنسيق غريب يدخل الصفحة */
    var cd = ev.clipboardData || window.clipboardData;
    if (!cd) return;
    ev.preventDefault();
    var text = cd.getData('text/plain') || '';
    if (document.execCommand) document.execCommand('insertText', false, text);
  });
  function renderImages(selectedId) {
    var box = $('wrImages');
    if (!cur) { box.innerHTML = ''; return; }
    cur.images = cur.images || {};
    var ids = selectedId ? [selectedId] : [];
    if (!ids.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> الصورة المختارة</h2>' + ids.map(function (id, i) {
      var img = cur.images[id] || {};
      return '<div class="card">' +
        '<label class="f" style="margin-right:0">تعليق تحت الصورة (اختياري)</label>' +
        /* حقل تعليق كبير متعدد الأسطر (1.28): كان سطرًا واحدًا صغيرًا
           يضيق بالكتابة والقراءة، فصار مربعًا واسعًا بخط أوضح */
        '<textarea data-cap="' + id + '" class="wr-caption" rows="4" placeholder="تعليق الصورة">' +
        E.esc(img.caption || '') + '</textarea>' +
        '<label class="f" style="margin-right:0">الحجم</label>' +
        '<select data-size="' + id + '" style="width:100%;margin:0">' +
        '<option value="small"' + (img.size === 'small' ? ' selected' : '') + '>صغير</option>' +
        '<option value="medium"' + (img.size === 'medium' ? ' selected' : '') + '>متوسط</option>' +
        '<option value="full"' + (!img.size || img.size === 'full' ? ' selected' : '') + '>كامل العرض</option></select>' +
        '<div class="row" style="padding:0">' +
        '<button class="btn alt small" data-up="' + id + '">نقل لأعلى</button>' +
        '<button class="btn alt small" data-down="' + id + '">نقل لأسفل</button>' +
        '<button class="btn alt small" data-del="' + id + '">حذف الصورة</button></div></div>';
    }).join('');
    box.querySelectorAll('[data-cap]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        cur.images[inp.dataset.cap].caption = inp.value;
        var fig = $('wrPage').querySelector('figure[data-img="' + inp.dataset.cap + '"]');
        if (fig) {
          var cap = fig.querySelector('figcaption');
          if (inp.value && !cap) { cap = document.createElement('figcaption'); fig.appendChild(cap); }
          if (cap) { cap.textContent = inp.value; cap.style.display = inp.value ? '' : 'none'; }
        }
        queueSave();
      });
    });
    box.querySelectorAll('[data-size]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        cur.images[sel.dataset.size].size = sel.value;
        var fig = $('wrPage').querySelector('figure[data-img="' + sel.dataset.size + '"]');
        if (fig) fig.querySelector('img').style.width = IMG_W[sel.value] || '100%';
        autosave();
      });
    });
    box.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.dataset.del;
        var fig = $('wrPage').querySelector('figure[data-img="' + id + '"]');
        if (fig) fig.remove(); /* من الصفحة أولًا حتى لا تعيدها المزامنة */
        delete cur.images[id];
        syncFromForm(); autosave(); renderPage();
        A.toast('حُذفت الصورة');
      };
    });
    function move(id, dir) {
      syncFromForm();
      var lines = cur.pages[pageIdx].text.split('\n');
      var marker = '[[صورة:' + id + ']]';
      var idx = lines.findIndex(function (l) { return l.trim() === marker; });
      if (idx < 0) return;
      lines.splice(idx, 1);
      var target = dir < 0 ? Math.max(0, idx - 2) : Math.min(lines.length, idx + 2);
      lines.splice(target, 0, marker);
      cur.pages[pageIdx].text = lines.join('\n');
      /* بلا autosave: مزامنته من المحرر تلغي النقل قبل عرضه */
      cur.updated = Date.now(); persist();
      $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك';
      renderPage(); selectFigure(id);
    }
    box.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { move(b.dataset.up, -1); }; });
    box.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { move(b.dataset.down, 1); }; });
  }
  /* موضع المؤشر داخل المحرر يُحفظ قبل فتح الاستوديو أو صندوق الرابط */
  var savedRange = null;
  document.addEventListener('selectionchange', function () {
    var sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount && $('wrPage').contains(sel.anchorNode))
      savedRange = sel.getRangeAt(0).cloneRange();
  });
  function editorRange() {
    var sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount && $('wrPage').contains(sel.anchorNode))
      return sel.getRangeAt(0);
    return savedRange && $('wrPage').contains(savedRange.startContainer) ? savedRange : null;
  }
  function insertAtCaret(node) {
    var ta = $('wrPage'), range = editorRange();
    if (range) {
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node); range.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      savedRange = range.cloneRange();
    } else ta.appendChild(node);
  }
  $('wrAddImage').onclick = function () {
    if (!cur) return;
    var done = function (dataUrl) {
      cur.images = cur.images || {};
      var id = 'img' + Date.now().toString(36);
      cur.images[id] = { data: dataUrl, caption: '', size: 'medium' };
      var holder = document.createElement('div');
      holder.innerHTML = figureHTML(id);
      var fig = holder.firstChild;
      insertAtCaret(fig);
      /* سطر فارغ بعد الصورة ليكتب الكاتب بعدها فورًا */
      var after = document.createElement('div'); after.innerHTML = '<br>';
      fig.parentNode.insertBefore(after, fig.nextSibling);
      syncFromForm(); autosave(); selectFigure(id);
      A.toast('أُضيفت الصورة في موضع المؤشر؛ انقرها لتعليقها وحجمها');
    };
    if (A.bridgeCall('pickImage', [], function (ok, payload) {
      if (!ok) { A.toast(payload); return; }
      done(payload);
    })) return;
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { done(r.result); };
      r.readAsDataURL(f);
    };
    inp.click();
  };

  /* ---------- روابط داخل النص ---------- */
  var editingLink = null;
  $('wrAddLink').onclick = function () {
    if (!cur) return;
    var range = editorRange();
    var sel = range ? range.toString().trim() : '';
    if (sel) $('wrLinkText').value = sel;
    var box = $('wrLinkBox');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
    if (box.style.display === 'block') $('wrLinkUrl').focus();
  };
  $('wrLinkInsert').onclick = function () {
    if (!cur) return;
    var text = $('wrLinkText').value.trim();
    var url = $('wrLinkUrl').value.trim();
    if (!E.isValidUrl(url)) { A.toast('صيغة الرابط غير صحيحة؛ يجب أن يبدأ بـ https:// أو http://'); return; }
    if (editingLink && $('wrPage').contains(editingLink)) {
      editingLink.textContent = text || url;
      editingLink.dataset.url = url; editingLink.href = url;
      editingLink = null;
    } else {
      var a = document.createElement('a');
      a.href = url; a.className = 'wr-link';
      a.setAttribute('contenteditable', 'false'); a.dataset.url = url;
      a.textContent = text || url;
      insertAtCaret(a);
    }
    $('wrLinkBox').style.display = 'none';
    $('wrLinkInsert').textContent = 'إدراج الرابط في موضع المؤشر';
    $('wrLinkDelete').style.display = 'none';
    $('wrLinkText').value = ''; $('wrLinkUrl').value = '';
    syncFromForm(); autosave();
    A.toast('أُدرج الرابط؛ سيظهر ملوّنًا وقابلًا للنقر في القراءة');
  };

  $('wrLinkDelete').onclick = function () {
    if (editingLink && $('wrPage').contains(editingLink)) {
      var t = document.createTextNode(editingLink.textContent);
      editingLink.parentNode.replaceChild(t, editingLink);
    }
    editingLink = null;
    $('wrLinkBox').style.display = 'none';
    $('wrLinkInsert').textContent = 'إدراج الرابط في موضع المؤشر';
    $('wrLinkDelete').style.display = 'none';
    syncFromForm(); autosave();
    A.toast('حُذف الرابط وبقي نصه');
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && cur) autosave();
  });

  renderDrafts();
  window.HullatWriter = { drafts: function () { return drafts; }, draftToBook: draftToBook,
    pageText: serializeEditor };
})();
