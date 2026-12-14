package com.hullat.alkitab;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.googlecode.tesseract.android.ResultIterator;
import com.googlecode.tesseract.android.TessBaseAPI;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Locale;

public class MainActivity extends Activity {
    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingTextCb, pendingOcrCb, pendingImageCb, pendingBookCb, ttsCb;
    private File pendingSaveFile; private String pendingSaveName, pendingSaveCb;
    private boolean pendingSaveDelete; // ملف مولّد مؤقت يُحذف بعد نسخه، لا أصل المستورد
    private String pendingFolderCb; // تغيير مجلد الحفظ من الإعدادات (1.27)
    private WebView pdfSaveWeb; // يبقى حيًا حتى يكتمل توليد PDF وحفظه (1.26)
    private volatile boolean ocrCancelled = false;
    /* 1.67: تنازل قراءة الصور عند فتح كتاب أثناء التحويل الخلفي */
    private volatile long ocrPauseUntil = 0;
    private boolean immersiveBars = false; // أشرطة النظام مخفية في القراءة الصافية
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setDefaultTextEncodingName("UTF-8");
        // لا تكبير صفحة WebView المشوّه؛ التكبير بخط القارئ نفسه (قرصة بإصبعين)
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("ar"));
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) {}
                    @Override public void onDone(String id) { fireTtsCb(); }
                    @Override public void onError(String id) { fireTtsCb(); }
                });
            }
        });
    }

    /* وضع غامر للقراءة الصافية (1.18): نقرة إخفاء أشرطة التطبيق
       تخفي معها شريطي النظام العلوي والسفلي، ونقرة الإظهار تعيدهما.
       تمرير من الحافة يعيدهما مؤقتًا (TRANSIENT) ثم يختفيان وحدهما،
       وهو عمودي من الحافة فلا يتعارض مع تقليب الصفحات يمينًا/يسارًا.
       لا نلغي ملاءمة المحتوى لأشرطة النظام، فتتوسع الصفحة عند
       الإخفاء ولا يحجب الشريط رقمها أو محتواها عند عودته. */
    private void applyImmersive() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            if (c == null) return;
            int bars = WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars();
            if (immersiveBars) {
                c.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(bars);
            } else {
                c.show(bars);
            }
        } else {
            View decor = w.getDecorView();
            if (immersiveBars) {
                decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            } else {
                decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
        }
    }

    /* عودة التركيز (بعد منتقي ملفات/مشاركة) تعيد إخفاء الأشرطة
       إن كانت القراءة الصافية ما زالت مطلوبة */
    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && immersiveBars) applyImmersive();
    }

    private void fireTtsCb() {
        String cb = ttsCb; ttsCb = null;
        if (cb != null) callback(cb, true, "");
    }

    private void callback(String id, boolean ok, String payload) {
        ui.post(() -> web.evaluateJavascript(
            "HullatCallback(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(payload) + ")", null));
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("HullatBack()", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK || data == null) {
            if (pendingTextCb != null) { callback(pendingTextCb, false, "أُلغي الاختيار"); pendingTextCb = null; }
            if (pendingOcrCb != null) { callback(pendingOcrCb, false, "أُلغي الاختيار"); pendingOcrCb = null; }
            if (pendingImageCb != null) { callback(pendingImageCb, false, "أُلغي الاختيار"); pendingImageCb = null; }
            if (pendingBookCb != null) { callback(pendingBookCb, false, "أُلغي الاختيار"); pendingBookCb = null; }
            if (pendingFolderCb != null) { callback(pendingFolderCb, false, "أُلغي تغيير المجلد"); pendingFolderCb = null; }
            if (pendingSaveCb != null) { callback(pendingSaveCb, false, "أُلغي الحفظ"); pendingSaveCb = null;
                if (pendingSaveDelete && pendingSaveFile != null) pendingSaveFile.delete();
                pendingSaveFile = null; pendingSaveDelete = false; }
            return;
        }
        if (req == 41 && pendingTextCb != null) {
            String cb = pendingTextCb; pendingTextCb = null;
            Uri uri = data.getData();
            new Thread(() -> {
                try {
                    String text = readUriText(uri, 4 * 1024 * 1024);
                    String name = uri.getLastPathSegment();
                    JSONObject o = new JSONObject();
                    o.put("name", name == null ? "ملف نصي" : name);
                    o.put("text", text);
                    callback(cb, true, o.toString());
                } catch (Exception e) {
                    callback(cb, false, "تعذّرت قراءة الملف: " + e.getMessage());
                }
            }).start();
        }
        if (req == 43 && pendingImageCb != null) {
            String cb = pendingImageCb; pendingImageCb = null;
            Uri uri = data.getData();
            new Thread(() -> {
                try {
                    Bitmap bmp = decodeDownsampled(uri, 1200);
                    if (bmp == null) { callback(cb, false, "تعذّرت قراءة الصورة"); return; }
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 80, out);
                    bmp.recycle();
                    callback(cb, true, "data:image/jpeg;base64," +
                        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                } catch (Exception e) {
                    callback(cb, false, "تعذّرت قراءة الصورة: " + e.getMessage());
                }
            }).start();
        }
        if (req == 42 && pendingOcrCb != null) {
            String cb = pendingOcrCb; pendingOcrCb = null;
            ArrayList<Uri> uris = new ArrayList<>();
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++)
                    uris.add(data.getClipData().getItemAt(i).getUri());
            } else if (data.getData() != null) uris.add(data.getData());
            runOcr(uris, cb);
        }
        if (req == 44 && pendingBookCb != null) {
            String cb = pendingBookCb; pendingBookCb = null;
            importBook(data.getData(), cb);
        }
        if (req == 45 && pendingSaveCb != null) {
            /* اختار مجلد الحفظ أول مرة: يُحفظ المجلد وإذنه في
               التطبيق، ويُحفظ الكتاب فيه تلقائيًا، وكل كتاب بعده
               يذهب إلى المجلد نفسه دون سؤال (1.26) */
            String cb = pendingSaveCb; pendingSaveCb = null;
            File src = pendingSaveFile; pendingSaveFile = null;
            String name = pendingSaveName; pendingSaveName = null;
            boolean deleteAfter = pendingSaveDelete; pendingSaveDelete = false;
            Uri tree = data.getData();
            rememberSaveFolder(tree, data.getFlags());
            savePdfIntoTree(tree, src, name, cb, deleteAfter, false);
        }

    /* مجلد حفظ PDF المختار أول مرة يُحفظ في التطبيق مع إذنه،
       وكل كتاب بعده يُحفظ تلقائيًا في المجلد نفسه دون سؤال،
       مع إعلان الحفظ. إن تعذّر الوصول للمجلد المحفوظ (حُذف أو
       سُحبت الإذن) يُنسى ويظهر اختيار المجلد من جديد (1.26). */
        if (req == 46 && pendingFolderCb != null) {
            String cb = pendingFolderCb; pendingFolderCb = null;
            String folderName = rememberSaveFolder(data.getData(), data.getFlags());
            callback(cb, true, folderName);
        }
    }

    /* تذكّر مجلد الحفظ (1.27): الإذن الدائم يُؤخذ صراحة قراءةً
       وكتابةً لا مقنّعًا بأعلام النتيجة وحدها — فبعض منتقيات
       النظام ترجع أعلامًا ناقصة فيُحفظ إذن قراءة فقط، فينجح أول
       حفظ بالإذن العابر ثم يفشل كل حفظ بعده ويظهر المنتقي كل
       مرة كما حدث ميدانيًا في 1.26. يُتحقق من الإذن الدائم
       المحفوظ فعلًا، ويُحفظ معرّف المجلد واسمه بـcommit فوري
       يبقى بعد إغلاق التطبيق. */
    private String rememberSaveFolder(Uri tree, int resultFlags) {
        int rw = Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try {
            getContentResolver().takePersistableUriPermission(tree, rw);
        } catch (Exception e) {
            try {
                getContentResolver().takePersistableUriPermission(tree,
                    resultFlags & rw);
            } catch (Exception ignored) {}
        }
        String name = displayName(DocumentsContract.buildDocumentUriUsingTree(
            tree, DocumentsContract.getTreeDocumentId(tree)));
        getSharedPreferences("hullat", MODE_PRIVATE).edit()
            .putString("hullat.pdfSaveTree", tree.toString())
            .putString("hullat.pdfSaveFolderName", name).commit();
        return name;
    }

    /* هل ما زال إذن الكتابة الدائم على المجلد المحفوظ قائمًا؟ */
    private boolean hasPersistedWrite(Uri tree) {
        try {
            for (UriPermission perm :
                    getContentResolver().getPersistedUriPermissions()) {
                if (perm.isWritePermission()
                        && perm.getUri().equals(tree)) return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    private void launchSaveFolderPicker(File src, String name, String cb,
                                        boolean deleteAfter) {
        pendingSaveFile = src; pendingSaveName = name;
        pendingSaveCb = cb; pendingSaveDelete = deleteAfter;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        ui.post(() -> startActivityForResult(i, 45));
    }

    private void deleteSameNameChild(Uri tree, String name) {
        try {
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
                tree, DocumentsContract.getTreeDocumentId(tree));
            try (Cursor c = getContentResolver().query(children,
                    new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null, null, null)) {
                if (c == null) return;
                while (c.moveToNext()) {
                    if (name.equals(c.getString(1))) {
                        Uri old = DocumentsContract.buildDocumentUriUsingTree(
                            tree, c.getString(0));
                        DocumentsContract.deleteDocument(
                            getContentResolver(), old);
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private void savePdfIntoTree(Uri tree, File src, String name, String cb,
                                 boolean deleteAfter, boolean fromSaved) {
        new Thread(() -> {
            try {
                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(tree,
                    DocumentsContract.getTreeDocumentId(tree));
                /* ملف سابق بنفس الاسم يُستبدل: بعض مزوّدي المستندات
                   يفشل إنشاء ملف باسم موجود، فيبدو المجلد متعذّرًا
                   ويظهر المنتقي عند كل حفظ ثانٍ للكتاب نفسه (1.27) */
                deleteSameNameChild(tree, name);
                Uri fileUri = DocumentsContract.createDocument(
                    getContentResolver(), docUri, "application/pdf", name);
                if (fileUri == null)
                    throw new Exception("تعذّر إنشاء الملف في المجلد");
                try (InputStream in = new FileInputStream(src);
                     OutputStream out = getContentResolver()
                         .openOutputStream(fileUri, "wt")) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                String actual = displayName(fileUri);
                callback(cb, true, "حُفظ الكتاب في مجلدك المختار: " +
                    (actual == null || actual.isEmpty() ? name : actual));
                if (deleteAfter) src.delete();
            } catch (Exception e) {
                if (fromSaved && e instanceof SecurityException) {
                    /* فقد إذن الوصول فعلًا (حُذف المجلد أو سُحب
                       الإذن): وحده هذا يُنسى المجلد ويظهر المنتقي.
                       أي خطأ آخر يُبلَّغ ويبقى المجلد محفوظًا، فلا
                       يظهر اختيار المجلد في كل حفظ (1.27) */
                    getSharedPreferences("hullat", MODE_PRIVATE).edit()
                        .remove("hullat.pdfSaveTree")
                        .remove("hullat.pdfSaveFolderName").commit();
                    launchSaveFolderPicker(src, name, cb, deleteAfter);
                } else {
                    if (deleteAfter) src.delete();
                    callback(cb, false, "تعذّر الحفظ: " + e.getMessage());
                }
            }
        }).start();
    }

    /* ---------- استيراد كتاب من الهاتف (PDF / نصي / HTML) ---------- */
    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (i >= 0 && c.getString(i) != null) return c.getString(i);
            }
        } catch (Exception ignored) {}
        String seg = uri.getLastPathSegment();
        return seg == null ? "كتاب مستورد" : seg;
    }

    private File booksDir() {
        File dir = new File(getFilesDir(), "books");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private File pdfFile(String id) {
        return new File(booksDir(), id.replaceAll("[^A-Za-z0-9_-]", "_") + ".pdf");
    }

    private void importBook(Uri uri, String cb) {
        new Thread(() -> {
            try {
                String name = displayName(uri);
                String mime = getContentResolver().getType(uri);
                String lower = name.toLowerCase(Locale.ROOT);
                boolean isPdf = "application/pdf".equals(mime) || lower.endsWith(".pdf");
                boolean isHtml = "text/html".equals(mime) || lower.endsWith(".html") || lower.endsWith(".htm");
                JSONObject o = new JSONObject();
                o.put("name", name);
                if (isPdf) {
                    String id = "pdf" + Long.toString(System.currentTimeMillis(), 36);
                    File dest = pdfFile(id);
                    long size = 0;
                    try (InputStream in = getContentResolver().openInputStream(uri);
                         OutputStream out = new FileOutputStream(dest)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); size += n; }
                    }
                    int pages;
                    try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(dest, ParcelFileDescriptor.MODE_READ_ONLY);
                         PdfRenderer renderer = new PdfRenderer(fd)) {
                        pages = renderer.getPageCount();
                    } catch (Exception e) {
                        dest.delete();
                        callback(cb, false, "تعذّر فتح هذا الـ PDF؛ ربما هو تالف أو محمي بكلمة سر");
                        return;
                    }
                    o.put("kind", "pdf"); o.put("id", id);
                    o.put("pages", pages); o.put("size", size);
                } else {
                    o.put("kind", isHtml ? "html" : "text");
                    o.put("text", readUriText(uri, 8 * 1024 * 1024));
                }
                callback(cb, true, o.toString());
            } catch (Exception e) {
                callback(cb, false, "تعذّر استيراد الكتاب: " + e.getMessage());
            }
        }).start();
    }

    private Bitmap renderPdfPage(File file, int page, int width) throws Exception {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer renderer = new PdfRenderer(fd)) {
            int idx = Math.max(0, Math.min(page, renderer.getPageCount() - 1));
            try (PdfRenderer.Page p = renderer.openPage(idx)) {
                int h = Math.max(1, (int) ((long) width * p.getHeight() / Math.max(1, p.getWidth())));
                Bitmap bmp = Bitmap.createBitmap(width, h, Bitmap.Config.ARGB_8888);
                bmp.eraseColor(Color.WHITE);
                p.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                return bmp;
            }
        }
    }

    /* قصّ هوامش الصفحة البيضاء الزائدة حتى تملأ الشاشة بلا فراغ علوي/سفلي:
       كشف حدود الحبر (رمادي <200) في الصفوف والأعمدة، مع وسادة أمان 1.5٪
       من العرض حول المحتوى فلا يُقصّ أي حرف. صفحة فارغة أو هامش صغير تُترك. */
    private Bitmap trimWhiteMargins(Bitmap src) {
        try {
            int w = src.getWidth(), h = src.getHeight();
            int[] px = new int[w * h];
            src.getPixels(px, 0, w, 0, 0, w, h);
            int top = h, bottom = -1, left = w, right = -1;
            for (int y = 0; y < h; y++) {
                int rowInk = 0;
                for (int x = 0; x < w; x++) {
                    int c = px[y * w + x];
                    int g = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000;
                    if (g < 200) {
                        rowInk++;
                        if (x < left) left = x;
                        if (x > right) right = x;
                    }
                }
                /* صف فيه حبر حقيقي لا غبار مسح متفرق */
                if (rowInk >= Math.max(3, w / 500)) {
                    if (y < top) top = y;
                    bottom = y;
                }
            }
            if (bottom < 0 || right < 0) return src;
            int pad = Math.max(8, (int) (w * 0.015));
            left = Math.max(0, left - pad); right = Math.min(w - 1, right + pad);
            top = Math.max(0, top - pad); bottom = Math.min(h - 1, bottom + pad);
            int cw = right - left + 1, ch = bottom - top + 1;
            if (cw >= w * 0.97 && ch >= h * 0.97) return src;
            Bitmap cropped = Bitmap.createBitmap(src, left, top, cw, ch);
            src.recycle();
            return cropped;
        } catch (Exception e) {
            return src;
        }
    }

    private String readUriText(Uri uri, int cap) throws Exception {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > cap) throw new Exception("الملف أكبر من الحد المسموح");
            }
            return out.toString("UTF-8");
        }
    }

    private TessBaseAPI initTess() throws Exception {
        File tessDir = new File(getFilesDir(), "tessdata");
        if (!tessDir.exists()) tessDir.mkdirs();
        File dataFile = new File(tessDir, "ara.traineddata");
        if (!dataFile.exists()) {
            try (InputStream in = getAssets().open("tessdata/ara.traineddata");
                 OutputStream out = new FileOutputStream(dataFile)) {
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
        }
        TessBaseAPI api = new TessBaseAPI();
        if (!api.init(getFilesDir().getAbsolutePath(), "ara")) return null;
        /* قياس على صفحات حقيقية (مقامات مصوّرة قديمة ومنضّدة حديثة):
           PSM_SINGLE_BLOCK أفضل من AUTO لصفحة كتاب عربي كاملة */
        api.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK);
        return api;
    }

    /* معالجة قبلية لصور الكاميرا والصفحات، مقاسة على صور حقيقية ومحاكاة كاميرا
       (ميلان 3° وإضاءة متفاوتة): رمادي بمدّ تباين + إزالة ميلان بإسقاط الصفوف
       + حدّة (unsharp). القياس: صفحة حديثة بمحاكاة كاميرا استدعاء 76٪←99٪،
       وصفحة قديمة مستقيمة كلمات محفوظة 161←170 بلا ضرر. */
    /* استبعاد خط التذييل ورقم الصفحة من القراءة (قياس 1.15 على صفحة
       بأسلوب «رسالة من غريق»: قصّ ما تحت الخط رفع الكلمات الصحيحة
       90/93←91/93 وأزال سطر الهراء الأخير كله، بينما وسادة بيضاء
       حول الصفحة لم تغيّر شيئًا). الكشف محافظ: خط أفقي متصل طويل
       (>28٪ من العرض) في النصف السفلي وتحته حبر شحيح (<2٪: رقم
       الصفحة وحده) — فلا يُقصّ متن ولا حاشية؛ قِيس فلم يجد خطًا
       في صفحات المقامات المصوّرة ولا الشمائل فلم يقصّ منهما شيئًا. */
    private Bitmap cropFooterRule(Bitmap src) {
        try {
            int w = src.getWidth(), h = src.getHeight();
            int[] px = new int[w * h];
            src.getPixels(px, 0, w, 0, 0, w, h);
            for (int y = (int) (h * 0.55); y < h; y++) {
                int run = 0, gap = 0, maxRun = 0, dark = 0;
                for (int x = 0; x < w; x++) {
                    int c = px[y * w + x];
                    int g = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000;
                    if (g < 160) {
                        dark++; run += gap + 1; gap = 0;
                        if (run > maxRun) maxRun = run;
                    } else if (++gap > 6) { run = 0; gap = 0; }
                }
                if (maxRun > w * 0.28 && dark < w * 0.75) {
                    long below = 0, area = 0;
                    for (int yy = y + 3; yy < h; yy += 2)
                        for (int x = 0; x < w; x += 2) {
                            area++;
                            int c = px[yy * w + x];
                            int g = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000;
                            if (g < 160) below++;
                        }
                    if (area == 0 || (double) below / area < 0.02) {
                        Bitmap cropped = Bitmap.createBitmap(src, 0, 0, w, Math.max(1, y - 4));
                        return cropped;
                    }
                }
            }
            return src;
        } catch (Exception e) {
            return src;
        }
    }

    private Bitmap preprocessForOcr(Bitmap src) {
        try {
            int w = src.getWidth(), h = src.getHeight();
            int[] px = new int[w * h];
            src.getPixels(px, 0, w, 0, 0, w, h);
            int[] hist = new int[256];
            int[] gray = new int[w * h];
            for (int i = 0; i < px.length; i++) {
                int c = px[i];
                int g = (int) (0.299f * Color.red(c) + 0.587f * Color.green(c) + 0.114f * Color.blue(c));
                gray[i] = g; hist[g]++;
            }
            int total = px.length, lo = 0, hi = 255, acc = 0;
            for (int i = 0; i < 256; i++) { acc += hist[i]; if (acc > total / 200) { lo = i; break; } }
            acc = 0;
            for (int i = 255; i >= 0; i--) { acc += hist[i]; if (acc > total / 200) { hi = i; break; } }
            if (hi <= lo) { lo = 0; hi = 255; }
            for (int i = 0; i < gray.length; i++) {
                int g = (gray[i] - lo) * 255 / (hi - lo);
                gray[i] = Math.max(0, Math.min(255, g));
            }
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            int[] out = new int[w * h];
            for (int i = 0; i < gray.length; i++) out[i] = Color.rgb(gray[i], gray[i], gray[i]);
            bmp.setPixels(out, 0, w, 0, 0, w, h);
            double angle = deskewAngle(gray, w, h);
            if (Math.abs(angle) >= 0.5) {
                Matrix m = new Matrix();
                m.postRotate((float) angle, w / 2f, h / 2f);
                Bitmap rot = Bitmap.createBitmap(bmp, 0, 0, w, h, m, true);
                // قصّ الحواف الداكنة التي يتركها التدوير
                int mx = (int) (w * 0.02), my = (int) (h * 0.02);
                Bitmap cropped = Bitmap.createBitmap(rot, mx, my,
                    rot.getWidth() - 2 * mx, rot.getHeight() - 2 * my);
                bmp.recycle(); rot.recycle();
                bmp = cropped;
                w = bmp.getWidth(); h = bmp.getHeight();
                px = new int[w * h]; bmp.getPixels(px, 0, w, 0, 0, w, h);
                gray = new int[w * h];
                for (int i = 0; i < px.length; i++) gray[i] = Color.red(px[i]);
            }
            /* قياس 1.64 على 8 صفحات معروفة النص (مقامات مشكّلة وشمائل
               وصفحة حقوق نشر كالتي في لقطة Hilal وصفحة حديثة، 599 كلمة،
               خط الأنابيب كاملًا تنظيفًا وتصحيحًا): تصغير الصفحة إلى ثلثي
               عرضها (~1333) قبل القراءة مع تنعيم sigma=0.5 رفع F1 الكلمات
               75.7 ← 78.1 والصحيحة 417 ← 447، وصفحة الحقوق بقيت كاملة،
               وهو أخف على هاتف ضعيف أيضًا. الحدة وحدها رفعت المجموع
               أكثر لكنها أفسدت صفحة الحقوق المتفرقة فلم تُعتمد، وPSM غير 6
               والحشو الأبيض وOtsu والتكبير كلها دون الأساس أو أفسدت صفحة.
               التنعيم أصله قياس 1.13: يخفف أثر التشكيل والضجيج فلا يخترع
               المحرك كلمات مشوّهة مقطوعة الأحرف. */
            if (w > 1400) {
                int nw = 1333, nh = Math.max(1, h * nw / w);
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, nw, nh, true);
                if (scaled != bmp) bmp.recycle();
                bmp = scaled; w = nw; h = nh;
                px = new int[w * h]; bmp.getPixels(px, 0, w, 0, 0, w, h);
                gray = new int[w * h];
                for (int i = 0; i < px.length; i++) gray[i] = Color.red(px[i]);
            }
            double[] k = new double[5];
            double ksum = 0;
            for (int i = -2; i <= 2; i++) { k[i + 2] = Math.exp(-(i * i) / (2 * 0.5 * 0.5)); ksum += k[i + 2]; }
            for (int i = 0; i < 5; i++) k[i] /= ksum;
            float[] tmp = new float[w * h];
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    double acc2 = 0;
                    for (int i = -2; i <= 2; i++)
                        acc2 += k[i + 2] * gray[y * w + Math.max(0, Math.min(w - 1, x + i))];
                    tmp[y * w + x] = (float) acc2;
                }
            int[] sharp = new int[w * h];
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) {
                    double acc2 = 0;
                    for (int i = -2; i <= 2; i++)
                        acc2 += k[i + 2] * tmp[Math.max(0, Math.min(h - 1, y + i)) * w + x];
                    int v = Math.max(0, Math.min(255, (int) Math.round(acc2)));
                    sharp[y * w + x] = Color.rgb(v, v, v);
                }
            Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            result.setPixels(sharp, 0, w, 0, 0, w, h);
            bmp.recycle();
            return result;
        } catch (Exception e) {
            return src;
        }
    }

    /* زاوية الميلان بتعظيم تباين إسقاط صفوف الحبر على نسخة مصغّرة */
    private double deskewAngle(int[] gray, int w, int h) {
        int step = Math.max(1, Math.min(w, h) / 400);
        int sw = w / step, sh = h / step;
        boolean[] ink = new boolean[sw * sh];
        for (int y = 0; y < sh; y++)
            for (int x = 0; x < sw; x++)
                ink[y * sw + x] = gray[(y * step) * w + x * step] < 140;
        double bestScore = -1, bestAngle = 0;
        for (double ang = -5; ang <= 5.001; ang += 0.5) {
            double rad = Math.toRadians(ang), sin = Math.sin(rad), cos = Math.cos(rad);
            int[] rows = new int[sh + sw];
            for (int y = 0; y < sh; y++) {
                for (int x = 0; x < sw; x++) {
                    if (!ink[y * sw + x]) continue;
                    int ry = (int) Math.round((x - sw / 2.0) * sin + (y - sh / 2.0) * cos) + (sh + sw) / 2;
                    if (ry >= 0 && ry < rows.length) rows[ry]++;
                }
            }
            double mean = 0; for (int r : rows) mean += r; mean /= rows.length;
            double var = 0; for (int r : rows) var += (r - mean) * (r - mean);
            if (var > bestScore) { bestScore = var; bestAngle = ang; }
        }
        return -bestAngle;
    }

    /* استخراج نص الصفحة منظّمًا: كتل وفقرات وأسطر بترتيبها من ResultIterator،
       كلمات عربية بثقة ≥10 (قياس 1.7 على صفحات حقيقية: عتبة 30 كانت تحذف
       26-29٪ من الكلمات العربية في الخط القديم و12٪ في الحديث، فتظهر الأسطر
       مقطوعة؛ عتبة 10 رفعت الاستدعاء 63-66٪←74-75٪ قديمًا و88٪←100٪ حديثًا)،
       عناوين بسطر أكبر خطًا، وقائمة كلمات منخفضة الثقة (<80) تبقى في النص
       معلَّمة لمراجعة المستخدم وتصحيحها معجميًا في الواجهة لا محذوفة بصمت.
       المحذوف فقط هراء بلا حرف عربي أو بثقة دون 10.
       الناتج JSON: {"text": "...", "low": ["كلمة", ...]} */
    private String ocrBitmap(TessBaseAPI api, Bitmap srcBmp) {
        Bitmap noFooter = cropFooterRule(srcBmp);
        Bitmap bmp = preprocessForOcr(noFooter);
        api.setImage(bmp);
        String raw = api.getUTF8Text();
        ResultIterator it = null;
        try {
            it = api.getResultIterator();
            if (it == null) return ocrJson(raw == null ? "" : raw.trim(), new JSONArray());
            int word = TessBaseAPI.PageIteratorLevel.RIL_WORD;
            int line = TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE;
            int para = TessBaseAPI.PageIteratorLevel.RIL_PARA;
            int block = TessBaseAPI.PageIteratorLevel.RIL_BLOCK;
            ArrayList<String[]> lines = new ArrayList<>(); // نص، ارتفاع، عدد كلمات، فقرة جديدة؟
            ArrayList<Integer> heights = new ArrayList<>();
            JSONArray low = new JSONArray();
            StringBuilder cur = new StringBuilder();
            int curWords = 0, curHeight = 0;
            boolean paraBreak = false;
            it.begin();
            boolean more = true;
            while (more) {
                String w = it.getUTF8Text(word);
                float conf = it.confidence(word);
                if (w != null && conf >= 10f && hasArabicLetter(w)) {
                    String t = w.trim();
                    if (cur.length() > 0) cur.append(' ');
                    cur.append(t);
                    curWords++;
                    int[] box = it.getBoundingBox(word);
                    if (box != null && box.length >= 4)
                        curHeight = Math.max(curHeight, box[3] - box[1]);
                    /* قياس 1.47 على 11 صفحة حقيقية معروفة النص (مقامات مشكّلة
                       وشمائل حديثة وصفحة «رسالة من غريق»): توسيع قائمة
                       منخفضة الثقة إلى <80 مع مرشّحة قاموس بتكرار ≥1 رفع
                       F1 الكلمات 47.8 ← 50.2 بصفر إفساد لكلمة صحيحة،
                       بينما <90 أفسد كلمة و<101 أفسد سبعًا فلم يُعتمدا */
                    if (conf < 80f) low.put(t);
                }
                boolean endLine = it.isAtFinalElement(line, word);
                boolean endPara = it.isAtFinalElement(para, word);
                boolean endBlock = it.isAtFinalElement(block, word);
                if (endLine || endPara || endBlock) {
                    if (curWords > 0) {
                        lines.add(new String[]{cur.toString(), String.valueOf(curHeight),
                            String.valueOf(curWords), paraBreak ? "1" : "0"});
                        if (curWords >= 3 && curHeight > 0) heights.add(curHeight);
                    }
                    cur = new StringBuilder(); curWords = 0; curHeight = 0;
                    paraBreak = endPara || endBlock;
                }
                more = it.next(word);
            }
            if (curWords > 0) lines.add(new String[]{cur.toString(),
                String.valueOf(curHeight), String.valueOf(curWords), paraBreak ? "1" : "0"});
            int median = 0;
            if (!heights.isEmpty()) {
                Collections.sort(heights);
                median = heights.get(heights.size() / 2);
            }
            StringBuilder sb = new StringBuilder();
            for (String[] ln : lines) {
                int height = Integer.parseInt(ln[1]), words = Integer.parseInt(ln[2]);
                boolean heading = median > 0 && height > median * 1.35 && words <= 8;
                if (sb.length() > 0) sb.append("1".equals(ln[3]) || heading ? "\n\n" : "\n");
                if (heading) sb.append("## ");
                sb.append(ln[0]);
            }
            String cleaned = sb.toString().replaceAll("[ \\t]+", " ")
                .replaceAll("\n{3,}", "\n\n").trim();
            if (cleaned.isEmpty() && raw != null) cleaned = raw.trim();
            return ocrJson(cleaned, low);
        } catch (Exception e) {
            return ocrJson(raw == null ? "" : raw.trim(), new JSONArray());
        } finally {
            if (it != null) it.delete();
            if (bmp != srcBmp) bmp.recycle();
            if (noFooter != srcBmp && noFooter != bmp) noFooter.recycle();
        }
    }

    private String ocrJson(String text, JSONArray low) {
        try {
            JSONObject o = new JSONObject();
            o.put("text", text); o.put("low", low);
            return o.toString();
        } catch (Exception e) { return text; }
    }

    /* دمج صفحات OCR (JSON لكل صفحة) في ناتج واحد متراكم كامل،
       بفاصل صفحة واضح بين الصفحات (يتجاهله محرك التنضيد فلا يدخل الكتاب) */
    private String mergeOcrPages(ArrayList<String> pages) {
        StringBuilder all = new StringBuilder();
        JSONArray low = new JSONArray();
        int pageNo = 0, lastAppended = 0;
        for (String p : pages) {
            pageNo++;
            try {
                JSONObject o = new JSONObject(p);
                String t = o.optString("text", "").trim();
                if (!t.isEmpty()) {
                    if (all.length() > 0)
                        all.append("\n\n—— نهاية الصفحة ").append(lastAppended).append(" ——\n\n");
                    all.append(t);
                    lastAppended = pageNo;
                }
                JSONArray l = o.optJSONArray("low");
                if (l != null) for (int i = 0; i < l.length(); i++) low.put(l.optString(i));
            } catch (Exception e) {
                if (!p.trim().isEmpty()) {
                    if (all.length() > 0) all.append("\n\n");
                    all.append(p.trim());
                }
            }
        }
        return ocrJson(all.toString(), low);
    }

    private boolean hasArabicLetter(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c >= 'ء' && c <= 'ي') || (c >= 'ٮ' && c <= 'ۓ')) return true;
        }
        return false;
    }

    private void runOcr(ArrayList<Uri> uris, String cb) {
        new Thread(() -> {
            try {
                TessBaseAPI api = initTess();
                if (api == null) {
                    callback(cb, false, "تعذّر تشغيل محرك القراءة");
                    return;
                }
                ArrayList<String> pages = new ArrayList<>();
                for (int i = 0; i < uris.size(); i++) {
                    final int page = i + 1;
                    ui.post(() -> Toast.makeText(this,
                        "جارٍ قراءة الصفحة " + page + " من " + uris.size(), Toast.LENGTH_SHORT).show());
                    Bitmap bmp = decodeDownsampled(uris.get(i), 2400);
                    if (bmp == null) continue;
                    pages.add(ocrBitmap(api, bmp));
                    bmp.recycle();
                }
                api.recycle();
                String merged = mergeOcrPages(pages);
                try {
                    if (new JSONObject(merged).optString("text").isEmpty())
                        callback(cb, false, "لم يُقرأ نص من الصور؛ جرّب صورًا أوضح");
                    else callback(cb, true, merged);
                } catch (Exception e) { callback(cb, true, merged); }
            } catch (Exception e) {
                callback(cb, false, "تعذّرت قراءة الصور: " + e.getMessage());
            }
        }).start();
    }

    /* قراءة صفحات PDF مستورد كاملة وتحويلها نصًا للتنضيد (OCR داخل الهاتف).
       كل صفحة تُحفظ فور قراءتها في filesDir/ocr/<id>/ فالاستئناف ممكن بعد
       إلغاء أو إغلاق التطبيق، والتقدم يصل الواجهة حدثًا لا تنبيهًا عابرًا. */
    private File ocrDir(String id) {
        /* إصدار ذاكرة القراءة: صفحات قُرئت بإعدادات ما قبل 1.5/1.7 (بلا معالجة
           قبلية وعتبة ثقة 30 تحذف ربع الكلمات) كانت تُقدَّم من الذاكرة كما هي
           لنسخ النص وتحويل الكتاب، فيخرج النص ناقصًا مكسّرًا (شكوى Hilal في
           1.11: نصف صفحة 31 من «رسالة من غريق» مفقود). مجلد جديد بإصدار
           الإعدادات الحالية (معالجة 1.5 + عتبة 10 + ترتيب كتل) يعيد قراءة
           الصفحات مرة واحدة بالإعدادات المقاسة ولا يمسّ القديم. */
        File dir = new File(new File(getFilesDir(), "ocr-v7"),
            id.replaceAll("[^A-Za-z0-9_-]", "_"));
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private int ocrDoneCount(String id) {
        String[] names = ocrDir(id).list();
        int n = 0;
        if (names != null) for (String name : names) if (name.endsWith(".txt")) n++;
        return n;
    }

    private void ocrProgress(String id, int done, int pages) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id); o.put("done", done); o.put("pages", pages);
            final String payload = o.toString();
            ui.post(() -> web.evaluateJavascript(
                "HullatOcrProgress(" + JSONObject.quote(payload) + ")", null));
        } catch (Exception ignored) {}
    }

    /* 1.63: تصحيحات Hilal لصفحات كتاب مصوّر (ملف pdfcorr-<id> في
       blobs كما تحفظه الواجهة): صفحة صحّحها بنفسه تدخل التحويل
       منضّدًا بنصه النظيف لا بقراءة الآلة من صورتها، ولا تُقرأ
       صورتها من جديد. حذف التصحيح في الواجهة يعيدها لقراءة الآلة. */
    private java.util.HashMap<Integer, String> pdfCorrections(String id) {
        java.util.HashMap<Integer, String> map = new java.util.HashMap<>();
        try {
            File f = new File(new File(getFilesDir(), "blobs"),
                "pdfcorr-" + id + ".txt");
            if (!f.exists()) return map;
            String raw;
            try (InputStream in = new FileInputStream(f)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                raw = out.toString("UTF-8");
            }
            JSONObject o = new JSONObject(raw);
            java.util.Iterator<String> keys = o.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                String v = o.optString(k, "").trim();
                if (!v.isEmpty()) map.put(Integer.parseInt(k), v);
            }
        } catch (Exception ignored) {}
        return map;
    }

    /* كم صفحة جاهزة للتحويل: مقروءة من صورتها أو مصحّحة بنص Hilal */
    private int pdfReadyCount(String id, int pages,
            java.util.HashMap<Integer, String> corr) {
        int n = 0;
        File dir = ocrDir(id);
        for (int i = 0; i < pages; i++) {
            if (corr.containsKey(i) ||
                new File(dir, String.format(Locale.ROOT, "page-%05d.txt", i)).exists())
                n++;
        }
        return n;
    }

    /* عنوان فصل من نص صفحة مقروء من صورتها أو مصحّح: ## أو باب/فصل */
    private String pdfHeadingOf(String text) {
        if (text == null) return null;
        String[] lines = text.split("\n");
        for (int i = 0; i < lines.length && i < 6; i++) {
            String t = lines[i].trim();
            if (t.isEmpty()) continue;
            if (t.startsWith("## ")) return t.substring(3).trim();
            if (t.length() <= 80 && t.matches(
                "^(باب|فصل|المقدمة|مقدمة|الخاتمة|خاتمة|مبحث|مطلب|مسألة|تنبيه|فائدة|المقامة|كتاب)(\\s|:).*"))
                return t.replaceAll("[:：]\\s*$", "");
        }
        return null;
    }

    private String readTextFile(File f) {
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) { return ""; }
    }

    /* فهرس الكتاب المستورد (1.63): عناوين فصول من فهرس PDF الداخلي
       إن حمله الملف، أو مما قُرئ من صور صفحاته OCR أو صحّحه Hilal.
       الكتاب المصوّر صورٌ بلا نص، فما لم يُقرأ بعد لا عنوان له
       والواجهة تعرض فهرس الصفحات للقفز لأي صفحة. */
    private String pdfOutlineJson(String id) {
        JSONArray entries = new JSONArray();
        try {
            java.util.HashMap<Integer, String> corr = pdfCorrections(id);
            java.util.HashSet<String> seen = new java.util.HashSet<>();
            /* عناوين من تصحيحات Hilal أولًا فهي الأوثق */
            ArrayList<Integer> corrPages = new ArrayList<>(corr.keySet());
            Collections.sort(corrPages);
            for (int p : corrPages) {
                String h = pdfHeadingOf(corr.get(p));
                if (h != null && seen.add(p + "|" + h)) {
                    JSONObject e = new JSONObject();
                    e.put("title", h); e.put("page", p); e.put("src", "تصحيحك");
                    entries.put(e);
                }
            }
            /* عناوين مما قُرئ من صور الصفحات سلفًا (ذاكرة التحويل) */
            File dir = ocrDir(id);
            File[] files = dir.listFiles();
            int readPages = 0;
            if (files != null) {
                ArrayList<File> sorted = new ArrayList<>();
                for (File f : files) if (f.getName().endsWith(".txt")) sorted.add(f);
                Collections.sort(sorted, (a, b) -> a.getName().compareTo(b.getName()));
                for (File f : sorted) {
                    readPages++;
                    int page;
                    try {
                        page = Integer.parseInt(
                            f.getName().replaceAll("[^0-9]", ""));
                    } catch (Exception e) { continue; }
                    if (corr.containsKey(page)) continue;
                    String text = readTextFile(f);
                    try { text = new JSONObject(text).optString("text", text); }
                    catch (Exception ignored) {}
                    String h = pdfHeadingOf(text);
                    if (h != null && seen.add(page + "|" + h)) {
                        JSONObject e = new JSONObject();
                        e.put("title", h); e.put("page", page);
                        e.put("src", "قراءة الصور");
                        entries.put(e);
                    }
                }
            }
            /* فهرس PDF الداخلي إن حمله الملف (أفضل جهد بلا مكتبة) */
            for (JSONObject e : pdfInternalOutline(id)) {
                String key = e.optInt("page") + "|" + e.optString("title");
                if (seen.add(key)) entries.put(e);
            }
            JSONObject o = new JSONObject();
            o.put("entries", entries); o.put("readPages", readPages);
            return o.toString();
        } catch (Exception e) {
            return "{\"entries\":[],\"readPages\":0}";
        }
    }

    /* قراءة فهرس PDF الداخلي (/Outlines) مباشرة من بنية الملف:
       عناصر بعنوان ووجهة لصفحة. ملفات كثيرة — والمصوّرة خاصة —
       لا فهرس داخلي فيها، فيرجع فارغًا بلا ادعاء. حد الحجم يحمي
       هاتفًا ضعيفًا من تحميل كتاب ضخم في الذاكرة لأجل فهرس. */
    private ArrayList<JSONObject> pdfInternalOutline(String id) {
        ArrayList<JSONObject> out = new ArrayList<>();
        try {
            File file = pdfFile(id);
            if (!file.exists() || file.length() > 40L * 1024 * 1024) return out;
            byte[] bytes;
            try (InputStream in = new FileInputStream(file)) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                bytes = buf.toByteArray();
            }
            String s = new String(bytes, "ISO-8859-1");
            if (!s.contains("/Outlines")) return out;
            /* ترتيب كائنات الصفحات في الملف = ترتيب الصفحات غالبًا */
            ArrayList<Integer> pageObjs = new ArrayList<>();
            java.util.regex.Matcher pm = java.util.regex.Pattern.compile(
                "(\\d+)\\s+\\d+\\s+obj(.*?)endobj",
                java.util.regex.Pattern.DOTALL).matcher(s);
            ArrayList<String[]> objects = new ArrayList<>();
            while (pm.find()) {
                objects.add(new String[]{pm.group(1), pm.group(2)});
                if (java.util.regex.Pattern.compile("/Type\\s*/Page(?![s\\w])")
                        .matcher(pm.group(2)).find())
                    pageObjs.add(Integer.parseInt(pm.group(1)));
            }
            for (String[] obj : objects) {
                String body = obj[1];
                int ti = body.indexOf("/Title");
                if (ti < 0) continue;
                java.util.regex.Matcher dm = java.util.regex.Pattern.compile(
                    "/(?:Dest|D)\\s*\\[\\s*(\\d+)\\s+\\d+\\s+R").matcher(body);
                if (!dm.find()) continue;
                int page = pageObjs.indexOf(Integer.parseInt(dm.group(1)));
                if (page < 0) continue;
                String title = pdfTitleValue(body.substring(ti + 6).trim());
                if (title == null || title.trim().isEmpty()) continue;
                JSONObject e = new JSONObject();
                e.put("title", title.trim()); e.put("page", page);
                e.put("src", "فهرس الملف");
                out.add(e);
                if (out.size() >= 500) break;
            }
        } catch (Exception ignored) {}
        return out;
    }

    /* قيمة عنوان PDF: سلسلة حرفية (...) أو سداسية <FEFF...> */
    private String pdfTitleValue(String rest) {
        try {
            if (rest.startsWith("<")) {
                int end = rest.indexOf('>');
                if (end < 0) return null;
                String hex = rest.substring(1, end).replaceAll("\\s", "");
                byte[] b = new byte[hex.length() / 2];
                for (int i = 0; i < b.length; i++)
                    b[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
                if (b.length >= 2 && (b[0] & 0xFF) == 0xFE && (b[1] & 0xFF) == 0xFF)
                    return new String(b, 2, b.length - 2, "UTF-16BE");
                return new String(b, "UTF-8");
            }
            if (rest.startsWith("(")) {
                StringBuilder sb = new StringBuilder();
                int depth = 1;
                for (int i = 1; i < rest.length() && depth > 0; i++) {
                    char c = rest.charAt(i);
                    if (c == '\\' && i + 1 < rest.length()) {
                        char nx = rest.charAt(++i);
                        if (nx >= '0' && nx <= '7') {
                            int v = nx - '0', cnt = 1;
                            while (cnt < 3 && i + 1 < rest.length() &&
                                   rest.charAt(i + 1) >= '0' && rest.charAt(i + 1) <= '7') {
                                v = v * 8 + (rest.charAt(++i) - '0'); cnt++;
                            }
                            sb.append((char) v);
                        } else sb.append(nx);
                    } else if (c == '(') { depth++; sb.append(c); }
                    else if (c == ')') { if (--depth > 0) sb.append(c); }
                    else sb.append(c);
                }
                byte[] b = sb.toString().getBytes("ISO-8859-1");
                if (b.length >= 2 && (b[0] & 0xFF) == 0xFE && (b[1] & 0xFF) == 0xFF)
                    return new String(b, 2, b.length - 2, "UTF-16BE");
                return sb.toString();
            }
        } catch (Exception ignored) {}
        return null;
    }

    private void runPdfOcr(String id, String cb) {
        ocrCancelled = false;
        new Thread(() -> {
            /* 1.67: قراءة الصور عمل خلفي لا يخنق الواجهة — أولوية
               خلفية وتنازل قصير بين الصفحات، ففتح الكتب واستعمال
               التطبيق أثناء التحويل يبقى سلسًا على هاتف ضعيف */
            try {
                android.os.Process.setThreadPriority(
                    android.os.Process.THREAD_PRIORITY_BACKGROUND);
            } catch (Exception ignored) {}
            try {
                File file = pdfFile(id);
                if (!file.exists()) { callback(cb, false, "ملف الكتاب غير موجود في التطبيق"); return; }
                int pages;
                try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                     PdfRenderer renderer = new PdfRenderer(fd)) {
                    pages = renderer.getPageCount();
                }
                File dir = ocrDir(id);
                java.util.HashMap<Integer, String> corr = pdfCorrections(id);
                ocrProgress(id, pdfReadyCount(id, pages, corr), pages);
                TessBaseAPI api = null;
                for (int i = 0; i < pages; i++) {
                    File pageFile = new File(dir, String.format(Locale.ROOT, "page-%05d.txt", i));
                    if (pageFile.exists() || corr.containsKey(i))
                        continue; // مقروءة سلفًا أو مصحّحة بنص Hilal: استئناف
                    /* تنازل للواجهة: انتظار إن فُتح كتاب للتو،
                       ونبضة قصيرة بين الصفحات فلا تخنق القراءةُ
                       فتحَ الكتب ولا تقليبها */
                    while (!ocrCancelled &&
                            System.currentTimeMillis() < ocrPauseUntil) {
                        try { Thread.sleep(100); }
                        catch (InterruptedException ignored) {}
                    }
                    try { Thread.sleep(120); }
                    catch (InterruptedException ignored) {}
                    if (ocrCancelled) {
                        if (api != null) api.recycle();
                        callback(cb, false, "أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف");
                        return;
                    }
                    if (api == null) {
                        api = initTess();
                        if (api == null) { callback(cb, false, "تعذّر تشغيل محرك القراءة"); return; }
                    }
                    Bitmap bmp = renderPdfPage(file, i, 2000);
                    String text = ocrBitmap(api, bmp);
                    bmp.recycle();
                    try (OutputStream out = new FileOutputStream(pageFile)) {
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    ocrProgress(id, pdfReadyCount(id, pages, corr), pages);
                }
                if (api != null) api.recycle();
                /* 1.58: إلغاء وصل أثناء آخر صفحة أو بعدها يُحترم؛ قبلها
                   كان يُفحص قبل الصفحات غير المقروءة وحدها فلا يحدث شيء
                   بعد اكتمال القراءة ويكمل التحويل رغم الإلغاء */
                if (ocrCancelled) {
                    callback(cb, false, "أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف");
                    return;
                }
                ArrayList<String> pageTexts = new ArrayList<>();
                for (int i = 0; i < pages; i++) {
                    /* صفحة صحّحها Hilal تدخل بنصه النظيف وحده، بلا
                       كلمات منخفضة الثقة فلا يمسّها المصحّح المعجمي */
                    if (corr.containsKey(i)) { pageTexts.add(corr.get(i)); continue; }
                    File pageFile = new File(dir, String.format(Locale.ROOT, "page-%05d.txt", i));
                    if (!pageFile.exists()) continue;
                    String text;
                    try (InputStream in = new FileInputStream(pageFile)) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        text = out.toString("UTF-8").trim();
                    }
                    pageTexts.add(text);
                }
                String merged = mergeOcrPages(pageTexts);
                if (ocrCancelled) {
                    callback(cb, false, "أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف");
                    return;
                }
                try {
                    if (new JSONObject(merged).optString("text").isEmpty())
                        callback(cb, false, "لم يُقرأ نص من صفحات هذا الكتاب");
                    else callback(cb, true, merged);
                } catch (Exception e) { callback(cb, true, merged); }
            } catch (Exception e) {
                callback(cb, false, "تعذّرت قراءة صفحات الكتاب: " + e.getMessage());
            }
        }).start();
    }

    private Bitmap decodeDownsampled(Uri uri, int maxDim) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, bounds);
        }
        int sample = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / sample > maxDim) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            return BitmapFactory.decodeStream(in, null, opts);
        }
    }

    public class Bridge {
        @JavascriptInterface public String storeGet(String key) {
            return getSharedPreferences("hullat", MODE_PRIVATE).getString(key, null);
        }

        @JavascriptInterface public void storeSet(String key, String value) {
            getSharedPreferences("hullat", MODE_PRIVATE).edit().putString(key, value).apply();
        }

        @JavascriptInterface public void storeRemove(String key) {
            getSharedPreferences("hullat", MODE_PRIVATE).edit().remove(key).apply();
        }

        /* 1.59: النصوص الكبيرة ملفات مستقلة (HTML كل كتاب وتصحيحه
           ومسودات الكاتب) لا في سجل التفضيلات الواحد الذي كان يُقرأ
           ويُكتب كله عند كل حفظ فعلّقت المكتبة. كتابة ذرّية بمؤقت
           ثم إعادة تسمية فلا يفسد ملف عند انقطاع. */
        private File blobFile(String name) {
            if (name == null || !name.matches("[A-Za-z0-9._-]{1,80}"))
                return null;
            return new File(new File(getFilesDir(), "blobs"), name + ".txt");
        }

        @JavascriptInterface public boolean blobPut(String name, String value) {
            File f = blobFile(name);
            if (f == null || value == null) return false;
            try {
                f.getParentFile().mkdirs();
                File tmp = new File(f.getParentFile(), f.getName() + ".tmp");
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(value.getBytes("UTF-8"));
                }
                if (f.exists() && !f.delete()) return false;
                return tmp.renameTo(f);
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface public String blobGet(String name) {
            File f = blobFile(name);
            if (f == null || !f.exists()) return null;
            try (InputStream in = new FileInputStream(f)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return out.toString("UTF-8");
            } catch (Exception e) { return null; }
        }

        @JavascriptInterface public void blobDelete(String name) {
            File f = blobFile(name);
            if (f != null && f.exists()) f.delete();
        }

        /* إخفاء/إظهار شريطي النظام مع أشرطة التطبيق في القارئ */
        @JavascriptInterface public void setImmersive(boolean hide) {
            ui.post(() -> { immersiveBars = hide; applyImmersive(); });
        }

        @JavascriptInterface public String readAsset(String path) {
            try (InputStream in = getAssets().open("www/" + path)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return out.toString("UTF-8");
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface public void fetchUrl(String url, String cb) {
            new Thread(() -> {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(20000); c.setReadTimeout(60000);
                    c.setRequestProperty("User-Agent", "HullatAlkitab/1.0 (Arabic heritage book typesetter)");
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384]; int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        if (out.size() > 12 * 1024 * 1024) throw new Exception("النص أكبر من الحد المسموح");
                    }
                    if (code >= 400) callback(cb, false, "خطأ من الخادم: " + code);
                    else callback(cb, true, out.toString("UTF-8"));
                } catch (Exception e) {
                    callback(cb, false, "تعذّر الاتصال: " + e.getMessage());
                }
            }).start();
        }

        @JavascriptInterface public void pickTextFile(String cb) {
            pendingTextCb = cb;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("text/*"); i.addCategory(Intent.CATEGORY_OPENABLE);
            ui.post(() -> startActivityForResult(i, 41));
        }

        /* استيراد كتاب: PDF أو نصي أو HTML بمنتقي ملفات النظام فقط */
        @JavascriptInterface public void pickBookFile(String cb) {
            pendingBookCb = cb;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_MIME_TYPES,
                new String[]{"application/pdf", "text/plain", "text/html"});
            i.addCategory(Intent.CATEGORY_OPENABLE);
            ui.post(() -> startActivityForResult(i, 44));
        }

        /* صورة صفحة من PDF مستورد */
        @JavascriptInterface public void pdfPage(String id, int page, int width, String cb) {
            new Thread(() -> {
                try {
                    File file = pdfFile(id);
                    if (!file.exists()) { callback(cb, false, "ملف الكتاب غير موجود في التطبيق"); return; }
                    int pages;
                    try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                         PdfRenderer renderer = new PdfRenderer(fd)) {
                        pages = renderer.getPageCount();
                    }
                    int idx = Math.max(0, Math.min(page, pages - 1));
                    Bitmap bmp = trimWhiteMargins(
                        renderPdfPage(file, idx, Math.max(400, Math.min(width, 2200))));
                    int bw = bmp.getWidth(), bh = bmp.getHeight();
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 82, out);
                    bmp.recycle();
                    JSONObject o = new JSONObject();
                    o.put("page", idx); o.put("pages", pages);
                    /* أبعاد الصفحة بعد قصّ الهوامش: بها تملأ الواجهة ارتفاع
                       الشاشة كاملًا وتسحب الفائض عرضًا دون قصّ حرف */
                    o.put("w", bw); o.put("h", bh);
                    o.put("img", "data:image/jpeg;base64," +
                        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    callback(cb, true, o.toString());
                } catch (Exception e) {
                    callback(cb, false, "تعذّر عرض الصفحة: " + e.getMessage());
                }
            }).start();
        }

        /* نسخ نص صفحة واحدة من كتاب مصوّر: قراءة OCR داخل الهاتف،
           وتُحفظ في ذاكرة التحويل فتُختصر عند تحويل الكتاب كله */
        @JavascriptInterface public void pdfPageText(String id, int page, String cb) {
            new Thread(() -> {
                try {
                    File file = pdfFile(id);
                    if (!file.exists()) { callback(cb, false, "ملف الكتاب غير موجود في التطبيق"); return; }
                    int pages;
                    try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                         PdfRenderer renderer = new PdfRenderer(fd)) {
                        pages = renderer.getPageCount();
                    }
                    int idx = Math.max(0, Math.min(page, pages - 1));
                    File dir = ocrDir(id);
                    if (!dir.exists()) dir.mkdirs();
                    File pageFile = new File(dir, String.format(Locale.ROOT, "page-%05d.txt", idx));
                    if (pageFile.exists()) {
                        String cached;
                        try (InputStream in = new FileInputStream(pageFile)) {
                            ByteArrayOutputStream out = new ByteArrayOutputStream();
                            byte[] buf = new byte[16384]; int n;
                            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                            cached = out.toString("UTF-8").trim();
                        }
                        if (!cached.isEmpty()) { callback(cb, true, cached); return; }
                    }
                    TessBaseAPI api = initTess();
                    if (api == null) { callback(cb, false, "تعذّر تشغيل محرك القراءة"); return; }
                    Bitmap bmp = renderPdfPage(file, idx, 2000);
                    String text = ocrBitmap(api, bmp);
                    bmp.recycle();
                    api.recycle();
                    try (OutputStream out = new FileOutputStream(pageFile)) {
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    callback(cb, true, text);
                } catch (Exception e) {
                    callback(cb, false, "تعذّرت قراءة نص الصفحة: " + e.getMessage());
                }
            }).start();
        }

        /* نسخ نص إلى حافظة الهاتف */
        @JavascriptInterface public void copyText(String text, String cb) {
            ui.post(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("حُلّة الكتاب", text == null ? "" : text));
                    callback(cb, true, "نُسخ");
                } catch (Exception e) {
                    callback(cb, false, "تعذّر النسخ");
                }
            });
        }

        @JavascriptInterface public void pdfOcr(String id, String cb) { runPdfOcr(id, cb); }

        @JavascriptInterface public void pdfOcrCancel() { ocrCancelled = true; }

        /* 1.67 بعيب Hilal: فتح أي كتاب أثناء تحويل في الخلفية
           يعلّق التطبيق — القراءة تتنازل ثوانيَ حتى يفتح الكتاب */
        @JavascriptInterface public void pdfOcrPause(int ms) {
            ocrPauseUntil = System.currentTimeMillis() + Math.max(0, ms);
        }

        /* كم صفحة قُرئت سلفًا من هذا الكتاب (للاستئناف) */
        @JavascriptInterface public void pdfOcrState(String id, String cb) {
            new Thread(() -> {
                try {
                    File file = pdfFile(id);
                    int pages = 0;
                    if (file.exists()) {
                        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                             PdfRenderer renderer = new PdfRenderer(fd)) {
                            pages = renderer.getPageCount();
                        }
                    }
                    JSONObject o = new JSONObject();
                    o.put("done", pdfReadyCount(id, pages, pdfCorrections(id)));
                    o.put("pages", pages);
                    callback(cb, true, o.toString());
                } catch (Exception e) {
                    callback(cb, false, "تعذّر فحص حالة التحويل");
                }
            }).start();
        }

        /* فهرس الكتاب المستورد: عناوين فصول من فهرس الملف أو قراءة
           صور صفحاته أو تصحيحات Hilal (1.63) */
        @JavascriptInterface public void pdfOutline(String id, String cb) {
            new Thread(() -> callback(cb, true, pdfOutlineJson(id))).start();
        }

        /* بعد إضافة الكتاب المنضّد للمكتبة: احذف نصوص الصفحات المؤقتة */
        @JavascriptInterface public void pdfOcrDone(String id) {
            new Thread(() -> {
                File[] files = ocrDir(id).listFiles();
                if (files != null) for (File f : files) f.delete();
                ocrDir(id).delete();
            }).start();
        }

        /* مشاركة ملف PDF المستورد نفسه */
        @JavascriptInterface public void sharePdf(String id, String title, String cb) {
            new Thread(() -> {
                try {
                    File src = pdfFile(id);
                    if (!src.exists()) { callback(cb, false, "ملف الكتاب غير موجود في التطبيق"); return; }
                    File dir = new File(getCacheDir(), "shared");
                    if (!dir.exists()) dir.mkdirs();
                    String name = (title == null || title.trim().isEmpty() ? "كتاب" : title.trim())
                        .replaceAll("[/\\\\]", "_") + ".pdf";
                    File dest = new File(dir, name);
                    try (InputStream in = new FileInputStream(src);
                         OutputStream out = new FileOutputStream(dest)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    Uri uri = Uri.parse("content://com.hullat.alkitab.share/" + Uri.encode(dest.getName()));
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("application/pdf");
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    ui.post(() -> startActivity(Intent.createChooser(i, "مشاركة الكتاب")));
                    callback(cb, true, "اختر وسيلة المشاركة");
                } catch (Exception e) {
                    callback(cb, false, "تعذّرت المشاركة: " + e.getMessage());
                }
            }).start();
        }

        @JavascriptInterface public void pdfDelete(String id) {
            new Thread(() -> {
                pdfFile(id).delete();
                File[] files = ocrDir(id).listFiles();
                if (files != null) for (File f : files) f.delete();
                ocrDir(id).delete();
            }).start();
        }

        @JavascriptInterface public void openUrl(String url, String cb) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                ui.post(() -> startActivity(i));
                callback(cb, true, "");
            } catch (Exception e) {
                callback(cb, false, "لا متصفح لفتح الرابط");
            }
        }

        /* منتقي صور النظام يفتح الاستوديو (معرض الصور) مباشرة لا مدير
           الملفات (أمر Hilal في 1.9): Photo Picker في أندرويد 13 فأحدث،
           وACTION_PICK على صور MediaStore فيما دونها. بلا أي إذن:
           النظام يمنح قراءة الصور المختارة فقط. */
        private Intent photoPickerIntent(boolean multiple) {
            Intent i;
            if (Build.VERSION.SDK_INT >= 33) {
                i = new Intent(MediaStore.ACTION_PICK_IMAGES);
                i.setType("image/*");
                if (multiple)
                    i.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 100);
            } else {
                i = new Intent(Intent.ACTION_PICK,
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                i.setType("image/*");
                if (multiple)
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            return i;
        }

        @JavascriptInterface public void pickImage(String cb) {
            pendingImageCb = cb;
            Intent i = photoPickerIntent(false);
            ui.post(() -> startActivityForResult(i, 43));
        }

        @JavascriptInterface public void pickImagesOcr(String cb) {
            pendingOcrCb = cb;
            Intent i = photoPickerIntent(true);
            ui.post(() -> startActivityForResult(i, 42));
        }

        private File writeShared(String name, String base64) throws Exception {
            File dir = new File(getCacheDir(), "shared");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, name.replaceAll("[/\\\\]", "_"));
            try (OutputStream out = new FileOutputStream(f)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
            }
            return f;
        }

        @JavascriptInterface public void shareFile(String name, String mime, String base64, String cb) {
            new Thread(() -> {
                try {
                    File f = writeShared(name, base64);
                    Uri uri = Uri.parse("content://com.hullat.alkitab.share/" + Uri.encode(f.getName()));
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    ui.post(() -> startActivity(Intent.createChooser(i, "مشاركة الكتاب")));
                    callback(cb, true, "اختر وسيلة المشاركة");
                } catch (Exception e) {
                    callback(cb, false, "تعذّرت المشاركة: " + e.getMessage());
                }
            }).start();
        }

        @JavascriptInterface public void saveToDownloads(String name, String mime, String base64, String cb) {
            new Thread(() -> {
                try {
                    File dir = getExternalFilesDir(null);
                    File f = new File(dir, name.replaceAll("[/\\\\]", "_"));
                    try (OutputStream out = new FileOutputStream(f)) {
                        out.write(Base64.decode(base64, Base64.DEFAULT));
                    }
                    callback(cb, true, "حُفظ في مجلد التطبيق: " + f.getName());
                } catch (Exception e) {
                    callback(cb, false, "تعذّر الحفظ: " + e.getMessage());
                }
            }).start();
        }


        /* حفظ الكتاب في الهاتف بصيغة PDF من أي مكان (مكتبتي 1.26،
           و«اكتب كتابك» والقارئ وحّدا عليه 1.50 فلا قائمة طباعة
           تطلب المجلد كل مرة):
           المستورد تُحفظ نسخته الأصلية ملفًا كما هي، وغيره يُولَّد
           PDF من نسخته المنضّدة بمحرك طباعة WebView نفسه (A5 كالتنضيد
           صفحاتٍ بلا فراغات). أول مرة يظهر اختيار مجلد الحفظ،
           فيُحفظ المجلد في التطبيق ويُحفظ الكتاب فيه تلقائيًا
           باسمه، وكل كتاب بعده يذهب إلى المجلد نفسه دون سؤال
           مع إعلان الحفظ؛ وإن تعذّر الوصول للمجلد المحفوظ ظهر
           اختيار المجلد من جديد. للكتب كلها. */
        private String pdfFileName(String title) {
            String name = (title == null ? "" : title.trim())
                .replaceAll("[/\\\u0000-\u001f]", "_");
            if (name.isEmpty()) name = "كتاب";
            if (!name.toLowerCase(Locale.ROOT).endsWith(".pdf")) name += ".pdf";
            return name;
        }

        private void savePdfFileToPhone(File src, String name, String cb,
                                        boolean deleteAfter) {
            String saved = getSharedPreferences("hullat", MODE_PRIVATE)
                .getString("hullat.pdfSaveTree", null);
            if (saved != null && hasPersistedWrite(Uri.parse(saved))) {
                /* مجلد محفوظ بإذن كتابة دائم: حفظ تلقائي بلا منتقي */
                savePdfIntoTree(Uri.parse(saved), src, name, cb,
                                deleteAfter, true);
                return;
            }
            /* لا مجلد بعد، أو مجلد من 1.26 بلا إذن كتابة دائم:
               اختيار واحد الآن يُحفظ بإذنه الصريح فيثبت بعده */
            launchSaveFolderPicker(src, name, cb, deleteAfter);
        }

        @JavascriptInterface public void saveImportedPdf(String id, String title,
                                                        String cb) {
            File src = pdfFile(id);
            if (!src.exists()) {
                callback(cb, false, "ملف الكتاب غير موجود في التطبيق");
                return;
            }
            savePdfFileToPhone(src, pdfFileName(title), cb, false);
        }

        /* مجلد حفظ الكتب الحالي في الإعدادات وتغييره (1.27) */
        @JavascriptInterface public String getSaveFolderName() {
            String saved = getSharedPreferences("hullat", MODE_PRIVATE)
                .getString("hullat.pdfSaveTree", null);
            if (saved == null) return "";
            String name = getSharedPreferences("hullat", MODE_PRIVATE)
                .getString("hullat.pdfSaveFolderName", "");
            return name == null ? "" : name;
        }

        @JavascriptInterface public void changeSaveFolder(String cb) {
            pendingFolderCb = cb;
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            ui.post(() -> startActivityForResult(i, 46));
        }

        @JavascriptInterface public void saveHtmlPdf(final String html,
                                                    final String title,
                                                    final String cb) {
            ui.post(() -> {
                WebView pv = new WebView(MainActivity.this);
                pdfSaveWeb = pv;
                /* إرفاق غير مرئي بالنافذة: محرك طباعة WebView قد
                   لا يردّ على تخطيط صفحة غير مرفقة في بعض الهواتف،
                   فيسقط الحفظ لقائمة الطباعة التي تسأل المجلد كل
                   مرة (1.27) */
                pv.setVisibility(View.INVISIBLE);
                addContentView(pv, new android.view.ViewGroup.LayoutParams(1, 1));
                /* سكربت ملاءمة صفحات الكاتب لورقة PDF يعمل قبل الحفظ (1.22) */
                pv.getSettings().setJavaScriptEnabled(true);
                pv.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView view, String url) {
                        /* مهلة قصيرة لتستقر ملاءمة الصفحات والصور */
                        ui.postDelayed(() -> writeHtmlPdf(view, title, cb), 400);
                    }
                });
                pv.loadDataWithBaseURL("file:///android_asset/www/", html,
                    "text/html", "UTF-8", null);
            });
        }

        private void writeHtmlPdf(WebView view, String title, String cb) {
            final String name = pdfFileName(title);
            final java.util.concurrent.atomic.AtomicBoolean settled =
                new java.util.concurrent.atomic.AtomicBoolean(false);
            try {
                File dir = new File(getCacheDir(), "savepdf");
                if (!dir.exists()) dir.mkdirs();
                final File tmp = new File(dir, name);
                final PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A5)
                    .setResolution(new PrintAttributes.Resolution(
                        "pdf", "pdf", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
                final ParcelFileDescriptor pfd = ParcelFileDescriptor.open(tmp,
                    ParcelFileDescriptor.MODE_CREATE
                    | ParcelFileDescriptor.MODE_TRUNCATE
                    | ParcelFileDescriptor.MODE_WRITE_ONLY);
                /* إن لم يردّ محرك الطباعة أو رفض الغلاف، ترجع
                   قائمة الطباعة كالمعتاد فلا يتعطل الحفظ */
                Runnable fallback = () -> {
                    if (!settled.compareAndSet(false, true)) return;
                    try { pfd.close(); } catch (Exception ignored) {}
                    tmp.delete();
                    PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                    pm.print(title, view.createPrintDocumentAdapter(title), attrs);
                    pdfSaveWeb = null;
                    callback(cb, true,
                        "اختر «حفظ كـ PDF» من قائمة الطباعة واحفظه في مجلدك");
                };
                ui.postDelayed(fallback, 90000);
                PrintDocumentAdapter adapter =
                    view.createPrintDocumentAdapter(title);
                adapter.onLayout(attrs, attrs, new CancellationSignal(),
                    new android.print.LayoutCallback() {
                        @Override public void onLayoutFinished(
                                PrintDocumentInfo info, boolean changed) {
                            if (settled.get()) {
                                try { pfd.close(); } catch (Exception ignored) {}
                                tmp.delete();
                                return;
                            }
                            adapter.onWrite(
                                new PageRange[]{PageRange.ALL_PAGES}, pfd,
                                new CancellationSignal(),
                                new android.print.WriteCallback() {
                                    @Override public void onWriteFinished(
                                            PageRange[] pages) {
                                        try { pfd.close(); }
                                        catch (Exception ignored) {}
                                        if (!settled.compareAndSet(false, true)) {
                                            tmp.delete();
                                            return;
                                        }
                                        pdfSaveWeb = null;
                                        savePdfFileToPhone(tmp, name, cb, true);
                                    }
                                    @Override public void onWriteFailed(
                                            CharSequence error) {
                                        try { pfd.close(); }
                                        catch (Exception ignored) {}
                                        if (!settled.compareAndSet(false, true)) {
                                            tmp.delete();
                                            return;
                                        }
                                        pdfSaveWeb = null; tmp.delete();
                                        callback(cb, false,
                                            "تعذّر توليد PDF: " + error);
                                    }
                                });
                        }
                        @Override public void onLayoutFailed(CharSequence error) {
                            try { pfd.close(); } catch (Exception ignored) {}
                            if (!settled.compareAndSet(false, true)) {
                                tmp.delete();
                                return;
                            }
                            pdfSaveWeb = null; tmp.delete();
                            callback(cb, false, "تعذّر توليد PDF: " + error);
                        }
                    }, null);
            } catch (Throwable e) {
                /* رفض النظام غلاف الردود أو تعذّر التوليد: قائمة
                   الطباعة تحفظ كالمعتاد */
                if (settled.compareAndSet(false, true)) {
                    try {
                        PrintManager pm =
                            (PrintManager) getSystemService(PRINT_SERVICE);
                        PrintAttributes attrs = new PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A5)
                            .setResolution(new PrintAttributes.Resolution(
                                "pdf", "pdf", 300, 300))
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .build();
                        pm.print(title,
                            view.createPrintDocumentAdapter(title), attrs);
                        pdfSaveWeb = null;
                        callback(cb, true,
                            "اختر «حفظ كـ PDF» من قائمة الطباعة واحفظه في مجلدك");
                    } catch (Throwable e2) {
                        pdfSaveWeb = null;
                        callback(cb, false, "تعذّر توليد PDF: " + e2.getMessage());
                    }
                }
            }
        }

        @JavascriptInterface public void ttsSpeak(String text, String cb) {
            if (!ttsReady) { callback(cb, false, "لا صوت عربي في هذا الجهاز"); return; }
            ttsCb = cb;
            String t = text.length() > 3500 ? text.substring(0, 3500) : text;
            int r = tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "hullat");
            if (r == TextToSpeech.ERROR) fireTtsCb();
        }

        @JavascriptInterface public void ttsStop() {
            ttsCb = null;
            if (tts != null) tts.stop();
        }
    }
}
