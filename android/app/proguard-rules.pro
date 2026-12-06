# A ponte com o site é chamada por JavaScript: os métodos marcados não podem ser renomeados.
-keepclassmembers class br.com.pitou.app.PitouBridge {
    @android.webkit.JavascriptInterface <methods>;
}
