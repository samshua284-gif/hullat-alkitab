const E = require(process.env.HOME + '/workspace/hullat-alkitab/app/assets/www/js/engine.js');
let fail = 0;
function ok(cond, name) { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fail++; }

// عيّنة بصيغة المصدر الرقمي: ترقيم بمسافات، شعر بفاصل نقاط
const raw = `الْمَقَامَةُ الْقَرِيضِيَّةُ
حَدَّثَنَا عِيسَى بْنُ هِشَامٍ قَالَ :
طَرَحَتْنِي النَّوَى مَطَارِحَهَا حَتَّى إِذَا وَطِئْتُ جُرْجَانَ الْأَقْصَى . فَاسْتَظْهَرْتُ عَلَى الْأَيَّامِ بِضِيَاعٍ ، وَأَمْوَالٍ وَقَفْتُهَا عَلَى التِّجَارَةِ .

فَقُلْنَا : مَا تَقُولُ فِي امْرِئِ الْقَيْسِ ؟ قَالَ : هُوَ أَوَّلُ مَنْ وَقَفَ بِالدِّيَارِ .
أَمَا تَرَوْنِي أَتَغَشَّى طِمْرَا ........ مُمْتَطِيًا فِي الضُّرِّ أَمْرًا مُرَّا
مُضْطَبِنًا عَلَى اللَّيَالِي غِمْرَا ........ مُلَاقِيًا مِنْهَا صُرُوفًا حَمْرَا
قَالَ عِيسَى بْنُ هِشَامٍ : فَأَنَلْتُهُ مَا تَاحَ ، وَأَعْرَضَ عَنَّا فَرَاحَ .

الْمَقَامَةُ الْأَزَاذِيَّةُ
كُنْتُ بِبَغْدَاذَ وَقْتَ الْأَزَاذِ ، فَخَرَجْتُ أَعْتَامُ مِنْ أَنْوَاعِهِ لِابْتِيَاعِهِ .`;

const book = E.parseText(raw, { title: 'مقامات بديع الزمان الهمذاني', author: 'أبو الفضل الهمذاني' });
ok(book.chapters.length === 2, 'فصلان مكتشفان: ' + book.chapters.length);
ok(book.chapters[0].title.includes('الْقَرِيضِيَّةُ'), 'عنوان المقامة الأولى');
const types = book.chapters[0].blocks.map(b => b.type).join(',');
ok(types === 'p,p,verse,p', 'بنية الكتل p,p,verse,p = ' + types);
ok(book.chapters[0].blocks[2].lines.length === 2, 'بيتان في كتلة شعر واحدة');
ok(book.chapters[0].blocks[0].text.includes('قَالَ: طَرَحَتْنِي'), 'تنظيف مسافة قبل النقطتين');
ok(!/ \./.test(book.chapters[0].blocks[0].text), 'لا مسافة قبل النقطة');
ok(book.chapters[0].blocks[1].text.includes('الْقَيْسِ؟'), 'تنظيف علامة الاستفهام');

const html = E.renderBookHTML(book, 'heritage');
ok(html.includes('class="cover"') && html.includes('class="frame"'), 'غلاف بإطار');
ok(html.includes('الفهرس') && html.includes('href="#ch1"') && html.includes('href="#ch2"'), 'فهرس بروابط');
ok(html.includes('<h2 class="ch" id="ch1">'), 'عنوان فصل ملوّن');
ok(html.includes('class="verse"') && html.includes('❁'), 'شعر موسّط بفاصل ❁');
ok(html.includes('class="end">❁ ❁ ❁'), 'خاتمة مزخرفة');
ok(html.includes('p class="first"') || html.includes('<p class="first">'), 'فقرة أولى مميزة');

// أحاديث مرقّمة مع إسناد
const rawH = `باب ما جاء في خلق رسول الله صلى الله عليه وسلم
1 - حدثنا أبو رجاء قتيبة بن سعيد، عن مالك بن أنس، عن أنس بن مالك قال: كان رسول الله صلى الله عليه وسلم ليس بالطويل البائن ولا بالقصير.
2 - حدثنا حميد بن مسعدة قال: كان رسول الله صلى الله عليه وسلم ربعة، ليس بالطويل ولا بالقصير، حسن الجسم.`;
const bh = E.parseText(rawH, { title: 'الشمائل المحمدية' });
ok(bh.chapters.length === 1, 'باب واحد');
const h1 = bh.chapters[0].blocks[0];
ok(h1.type === 'hadith' && h1.num === 1, 'حديث مرقّم ١');
ok(h1.isnad.includes('قتيبة'), 'إسناد مفصول');
ok(h1.text.startsWith('كان رسول الله'), 'متن مفصول');
const htmlH = E.renderBookHTML(bh, 'desert');
ok(htmlH.includes('﴿١﴾') && htmlH.includes('class="isnad"'), 'رقم ذهبي وإسناد باهت في HTML');

// OpenITI
const rawO = `### | ( المقامة القريضية )
# حدثنا عيسى بن هشام قال : طرحتني النوى مطارحها
~~حتى إذا وطئت جرجان الأقصى . PageV01P007
# أما تروني أتغشى طمرا %~% ممتطيا في الضر أمرا مرا`;
const bo = E.parseText(rawO, { title: 'المقامات' });
ok(bo.chapters[0].title.includes('المقامة القريضية'), 'عنوان OpenITI');
ok(bo.chapters[0].blocks.some(b => b.type === 'verse'), 'شعر OpenITI بفاصل %~%');
ok(!JSON.stringify(bo).includes('PageV'), 'حذف علامات الصفحات');

console.log(fail ? ('\n' + fail + ' FAILURES') : '\nALL PASS');
process.exit(fail ? 1 : 0);
