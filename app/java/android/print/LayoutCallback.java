package android.print;

/* ردود محرك طباعة WebView بناؤها غير عام (package-private)، فلا
   يمكن وراثتها من حزمة التطبيق لكتابة PDF ملفًا مباشرة (1.26).
   هذا الغلاف في حزمة android.print نفسها يبلغها. إن رفضه نظام
   الهاتف وقت التشغيل يرجع التطبيق لقائمة الطباعة كالمعتاد، فلا
   يتعطل الحفظ أبدًا. */
public abstract class LayoutCallback
        extends PrintDocumentAdapter.LayoutResultCallback {
    public LayoutCallback() { super(); }
    @Override public abstract void onLayoutFinished(
        PrintDocumentInfo info, boolean changed);
    @Override public abstract void onLayoutFailed(CharSequence error);
}
