package br.com.pitou.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.res.ColorStateList
import android.net.ConnectivityManager
import android.net.Network
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.ProgressBar
import android.widget.Toast
import android.window.OnBackInvokedDispatcher

/**
 * O app é o site do Pitou (pitou.com.br) numa tela cheia, mais o que o navegador não consegue:
 * enviar a localização do entregador com a tela bloqueada ou com outro app (Waze, Maps) na frente.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var progress: ProgressBar
    private lateinit var root: FrameLayout
    /** Tela de abertura (mesma do sistema) até a primeira página ficar pronta, para não aparecer o site carregando. */
    private var splash: View? = null
    /** Endereço que não abriu por falta de internet; recarrega sozinho quando a conexão volta. */
    private var failedUrl: String? = null
    private var cameraUri: Uri? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val site: Uri = Uri.parse(BuildConfig.SITE_URL)

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var geoCallback: Pair<String, GeolocationPermissions.Callback>? = null
    /** Rastreio pedido pela página enquanto a permissão de localização ainda estava sendo pedida. */
    private var pendingTrackingToken: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#080A10")) }
        webView = WebView(this).apply { setBackgroundColor(Color.parseColor("#080A10")) }
        root.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        // Barrinha verde no topo enquanto a página carrega.
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progressTintList = ColorStateList.valueOf(Color.parseColor("#C3EA5C"))
            progressBackgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            visibility = View.GONE
        }
        root.addView(progress, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (3 * resources.displayMetrics.density).toInt(), Gravity.TOP))
        val dp = resources.displayMetrics.density
        splash = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#080A10"))
            isClickable = true
            addView(ImageView(context).apply { setImageResource(R.drawable.ic_launcher_foreground) },
                FrameLayout.LayoutParams((200 * dp).toInt(), (200 * dp).toInt(), Gravity.CENTER))
        }
        root.addView(splash, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.postDelayed({ hideSplash() }, 8000)
        setContentView(root)
        applySystemBarInsets(root)

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)

        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            // App não dá zoom de pinça como site.
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = false
            // O site reconhece o app por este sufixo (e pela ponte window.PitouAndroid).
            userAgentString = "$userAgentString PitouAndroid/${BuildConfig.VERSION_NAME}"
        }
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isHapticFeedbackEnabled = true
        webView.addJavascriptInterface(PitouBridge(this), "PitouAndroid")
        webView.webViewClient = PitouWebClient()
        webView.webChromeClient = PitouChromeClient()
        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            Downloads.handle(this, url, userAgent, contentDisposition, mimeType)
        }
        watchNetwork()

        registerBack()

        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl(startUrl(intent))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val link = intent.data
        if (link != null && isPitou(link)) webView.loadUrl(if (isSitePage(link)) appUrl(if (hasSession()) "/painel" else "/entrar") else link.toString())
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        // Com o app na frente, o painel já mostra o pedido: para o som repetido.
        OrderAlertService.appInFront = true
        OrderAlertService.silence(this)
        if (OrderAlertService.isEnabled(this) && !OrderAlertService.running) {
            try { OrderAlertService.enable(this, site.toString()) } catch (_: Exception) {}
        }
    }

    override fun onPause() {
        // Mantém o login salvo mesmo se o Android fechar o app.
        CookieManager.getInstance().flush()
        OrderAlertService.appInFront = false
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        networkCallback?.let { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) }
        webView.destroy()
        super.onDestroy()
    }

    /** Link aberto de fora (WhatsApp, SMS) ou, ao tocar no ícone, a última área usada no app. */
    private fun startUrl(intent: Intent?): String {
        val link = intent?.data
        if (link != null && isPitou(link) && !isSitePage(link)) return link.toString()
        val last = prefs().getString(PREF_LAST_URL, null)
        if (last != null && isPitou(Uri.parse(last))) return last
        // Já entrou antes (login salvo): vai direto ao painel. Primeiro acesso: tela de entrar.
        return appUrl(if (hasSession()) "/painel" else "/entrar")
    }

    private fun appUrl(path: String) = site.buildUpon().path(path).clearQuery().fragment(null).build().toString()

    private fun hasSession(): Boolean =
        CookieManager.getInstance().getCookie(site.toString())?.contains("pitou_session=") == true

    /** Páginas do site de divulgação (início, demonstração, guias) não existem no app. */
    private fun isSitePage(uri: Uri): Boolean {
        val path = (uri.path ?: "/").trimEnd('/')
        return path.isEmpty() || path == "/demo" || path == "/guias" || path.startsWith("/guias/")
    }

    private fun hideSplash() {
        val v = splash ?: return
        splash = null
        v.isClickable = false
        v.animate().alpha(0f).setDuration(220).start()
        // Remove de qualquer jeito (com animações desligadas o fim da animação pode não ser avisado).
        root.postDelayed({ v.visibility = View.GONE; root.removeView(v) }, 260)
    }

    private fun rememberArea(url: String) {
        val uri = Uri.parse(url)
        if (!isPitou(uri)) return
        val path = uri.path ?: return
        if (path.startsWith("/entregador/") || path == "/painel" || path.startsWith("/painel/")) {
            prefs().edit().putString(PREF_LAST_URL, url).apply()
        } else if (path == "/entrar") {
            // Saiu da conta: na próxima abertura, começa pela tela de entrar.
            prefs().edit().remove(PREF_LAST_URL).apply()
        }
    }

    private fun prefs() = getSharedPreferences("pitou", MODE_PRIVATE)

    fun isPitou(uri: Uri): Boolean {
        val host = uri.host ?: return false
        // O próprio endereço configurado (no teste do emulador é http://localhost:3000).
        if (uri.scheme == site.scheme && host == site.host && uri.port == site.port) return true
        return uri.scheme == "https" && (host == "pitou.com.br" || host == "www.pitou.com.br")
    }

    // ---------- Rastreio (chamado pela ponte JavaScript) ----------

    fun startTracking(token: String) {
        if (!hasLocationPermission()) {
            pendingTrackingToken = token
            requestPermissions(locationPermissions(), REQ_LOCATION_FOR_TRACKING)
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            // Sem a notificação o rastreio funciona igual; só não aparece o aviso fixo.
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFICATIONS)
        }
        LocationService.start(this, site.toString(), token)
    }

    fun stopTracking() = LocationService.stop(this)

    fun startOrderAlerts() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFICATIONS)
        }
        OrderAlertService.enable(this, site.toString())
    }

    private fun hasLocationPermission() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun locationPermissions() =
        arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        when (requestCode) {
            REQ_LOCATION_FOR_TRACKING -> {
                val token = pendingTrackingToken
                pendingTrackingToken = null
                if (hasLocationPermission() && token != null) startTracking(token)
                else Toast.makeText(this, R.string.location_denied, Toast.LENGTH_LONG).show()
            }
            REQ_LOCATION_FOR_PAGE -> {
                val (origin, callback) = geoCallback ?: return
                geoCallback = null
                callback.invoke(origin, hasLocationPermission(), false)
            }
        }
    }

    // ---------- Seleção de arquivos (foto do cardápio, logo) ----------

    @Deprecated("API antiga, mas a única sem bibliotecas extras")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_FILE) return
        val result = WebChromeClient.FileChooserParams.parseResult(resultCode, data)
        val multiple = data?.clipData
        val photo = cameraUri
        cameraUri = null
        val uris = when {
            resultCode != RESULT_OK -> { photo?.let { contentResolver.delete(it, null, null) }; null }
            multiple != null -> Array(multiple.itemCount) { multiple.getItemAt(it).uri }
            result != null -> { photo?.let { contentResolver.delete(it, null, null) }; result }
            photo != null -> arrayOf(photo) // foto tirada com a câmera
            else -> null
        }
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    // ---------- Voltar ----------

    private fun registerBack() {
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { goBackOrLeave() }
        }
    }

    // Android 13+ usa o OnBackInvokedCallback registrado acima; isto cobre só os anteriores.
    @SuppressLint("GestureBackNavigation")
    @Deprecated("Usado só antes do Android 13")
    override fun onBackPressed() = goBackOrLeave()

    /** Como num app: voltar primeiro fecha a janela aberta na tela (novo pedido, "Mais"), depois volta a página. */
    private fun goBackOrLeave() {
        webView.evaluateJavascript(CLOSE_OPEN_WINDOW_JS) { handled ->
            if (handled == "true") return@evaluateJavascript
            if (webView.canGoBack()) webView.goBack() else moveTaskToBack(true)
        }
    }

    // ---------- Bordas da tela (Android 15+ desenha atrás das barras) ----------

    private fun applySystemBarInsets(root: View) {
        root.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
    }

    private fun openOutside(uri: Uri) {
        val intent = if (uri.scheme == "intent") {
            try { Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply { addCategory(Intent.CATEGORY_BROWSABLE); component = null; selector = null } }
            catch (_: Exception) { return }
        } else Intent(Intent.ACTION_VIEW, uri)
        try { startActivity(intent) }
        catch (_: ActivityNotFoundException) { Toast.makeText(this, R.string.no_app_for_link, Toast.LENGTH_SHORT).show() }
    }

    private inner class PitouWebClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (isPitou(uri) && request.isForMainFrame && isSitePage(uri)) {
                view.loadUrl(appUrl(if (hasSession()) "/painel" else "/entrar"))
                return true
            }
            if (isPitou(uri)) return false
            // WhatsApp, telefone, Waze, Google Maps, Mercado Pago e qualquer outro site abrem fora do app.
            openOutside(uri)
            return true
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (url.startsWith("http") && url != failedUrl) failedUrl = null
            // A cor da página pode mudar depois que os dados carregam (tema da marca do estabelecimento).
            for (delay in longArrayOf(0, 1500, 4000)) view.postDelayed({ matchSystemBars() }, delay)
            rememberArea(url)
            CookieManager.getInstance().flush()
            // Espera o React montar a versão do app antes de tirar a tela de abertura.
            if (url.startsWith("http")) view.postDelayed({ hideSplash() }, 450)
            else hideSplash()
        }

        /** Se o motor do WebView cair, abre a tela de novo em vez de fechar o app. */
        override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
            android.util.Log.e("Pitou", "WebView caiu (crash=${detail.didCrash()}), recriando a tela")
            root.removeView(view)
            view.destroy()
            recreate()
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) {
                failedUrl = request.url.toString()
                view.loadDataWithBaseURL(null, offlinePage(request.url.toString()), "text/html", "utf-8", null)
            }
        }
    }

    /** Barra de status e de navegação na mesma cor do topo da página, com ícones claros ou escuros. */
    private fun matchSystemBars() {
        val js = "(function(){var e=document.elementFromPoint(innerWidth/2,6)||document.body;" +
            "while(e){var c=getComputedStyle(e).backgroundColor;if(c&&!/rgba\\(.*,\\s*0\\)/.test(c)&&c!=='transparent')return c;e=e.parentElement}" +
            "return getComputedStyle(document.body).backgroundColor})()"
        webView.evaluateJavascript(js) { raw ->
            val m = Regex("rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)").find(raw ?: return@evaluateJavascript) ?: return@evaluateJavascript
            val (r, g, b) = m.destructured.toList().map { it.toInt() }
            val color = Color.rgb(r, g, b)
            val light = (0.299 * r + 0.587 * g + 0.114 * b) > 160
            root.setBackgroundColor(color)
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < 35) { window.statusBarColor = color; window.navigationBarColor = color }
            if (Build.VERSION.SDK_INT >= 30) {
                val mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                window.insetsController?.setSystemBarsAppearance(if (light) mask else 0, mask)
            } else {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = if (light) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
            }
        }
    }

    private fun cameraIntent(): Intent? {
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, "pitou-${System.currentTimeMillis()}.jpg")
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
        }
        val uri = try { contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) } catch (_: Exception) { null } ?: return null
        cameraUri = uri
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
    }

    /** Sem internet: quando a conexão volta, recarrega a página que falhou. */
    private fun watchNetwork() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread { failedUrl?.let { failedUrl = null; webView.loadUrl(it) } }
            }
        }
        try { cm.registerDefaultNetworkCallback(cb); networkCallback = cb } catch (_: Exception) {}
    }

    /** Texto da área de transferência, para o botão "Colar do WhatsApp" (o WebView não deixa a página ler). */
    fun readClipboard(): String {
        val cm = getSystemService(android.content.ClipboardManager::class.java) ?: return ""
        val clip = cm.primaryClip ?: return ""
        if (clip.itemCount == 0) return ""
        return clip.getItemAt(0).coerceToText(this)?.toString().orEmpty()
    }

    private fun offlinePage(retryUrl: String): String {
        val safe = retryUrl.replace("\\", "").replace("\"", "%22").replace("<", "%3C").replace("'", "%27")
        return """<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#080A10;color:#F4F6FB;font-family:sans-serif;text-align:center}
            div{padding:32px}h1{font-size:22px;margin:0 0 8px}p{color:#A9B0C0;margin:0 0 24px}
            a{display:inline-block;background:#C3EA5C;color:#080A10;padding:14px 22px;border-radius:999px;font-weight:700;text-decoration:none}</style></head>
            <body><div><h1>${getString(R.string.offline_title)}</h1><p>${getString(R.string.offline_text)}</p>
            <a href="$safe">${getString(R.string.offline_retry)}</a></div></body></html>"""
    }

    private inner class PitouChromeClient : WebChromeClient() {
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            if (!isPitou(Uri.parse(origin))) { callback.invoke(origin, false, false); return }
            if (hasLocationPermission()) { callback.invoke(origin, true, false); return }
            geoCallback = origin to callback
            requestPermissions(locationPermissions(), REQ_LOCATION_FOR_PAGE)
        }

        override fun onProgressChanged(view: WebView, newProgress: Int) {
            progress.progress = newProgress
            progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
        }

        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            val picker = params.createIntent().apply {
                if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }
            // Quando a página aceita imagem (foto do cardápio, logo), oferece também tirar a foto na hora.
            val acceptsImage = params.acceptTypes.any { it.isBlank() || it.startsWith("image/") }
            val camera = if (acceptsImage && Build.VERSION.SDK_INT >= 29) cameraIntent() else null
            val intent = if (camera == null) picker else Intent.createChooser(picker, null).apply {
                putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
            }
            return try {
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQ_FILE)
                true
            } catch (_: ActivityNotFoundException) {
                fileCallback = null
                false
            }
        }
    }

    companion object {
        private const val PREF_LAST_URL = "last_url"
        private const val CLOSE_OPEN_WINDOW_JS = """(function(){
            var d = document.querySelectorAll('dialog[open]');
            if (d.length) { d[d.length - 1].close(); return true; }
            var sheet = document.querySelector('.pt-sheet-wrap');
            if (sheet) { sheet.click(); return true; }
            if (document.querySelector('[role=dialog]')) {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
              return true;
            }
            return false;
        })()"""
        private const val REQ_LOCATION_FOR_TRACKING = 10
        private const val REQ_LOCATION_FOR_PAGE = 11
        private const val REQ_NOTIFICATIONS = 12
        private const val REQ_FILE = 20
    }
}
