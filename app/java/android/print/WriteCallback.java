package android.print;

/* انظر LayoutCallback: غلاف في حزمة android.print لبلوغ رد
   كتابة PDF غير العام، مع رجوع التطبيق لقائمة الطباعة إن رُفض. */
public abstract class WriteCallback
        extends PrintDocumentAdapter.WriteResultCallback {
    public WriteCallback() { super(); }
    @Override public abstract void onWriteFinished(PageRange[] pages);
    @Override public abstract void onWriteFailed(CharSequence error);
}
