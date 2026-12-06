package br.com.pitou.app

import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * Exposta à página como `window.PitouAndroid`. A tela do entregador usa para ligar o envio de
 * localização feito pelo próprio app, que continua com a tela bloqueada.
 */
class PitouBridge(private val activity: MainActivity) {

    @JavascriptInterface
    fun version(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun startTracking(token: String): Boolean {
        if (!TOKEN.matches(token)) return false
        activity.runOnUiThread { activity.startTracking(token) }
        return true
    }

    @JavascriptInterface
    fun stopTracking() {
        activity.runOnUiThread { activity.stopTracking() }
    }

    /** Alerta de pedidos novos com o app fechado (som forte e aviso no topo, estilo app de delivery). */
    @JavascriptInterface
    fun startOrderAlerts() { activity.runOnUiThread { activity.startOrderAlerts() } }

    @JavascriptInterface
    fun stopOrderAlerts() { activity.runOnUiThread { OrderAlertService.disable(activity) } }

    @JavascriptInterface
    fun orderAlertsOn(): Boolean = OrderAlertService.isEnabled(activity)

    /** Lê a área de transferência (só quando a pessoa toca em colar). */
    @JavascriptInterface
    fun readClipboard(): String {
        val latch = java.util.concurrent.CountDownLatch(1)
        var text = ""
        activity.runOnUiThread { text = try { activity.readClipboard() } catch (_: Exception) { "" }; latch.countDown() }
        latch.await(2, java.util.concurrent.TimeUnit.SECONDS)
        return text
    }

    /** Estado do rastreio, em JSON: { running, token, sentAt, accuracy, error }. */
    @JavascriptInterface
    fun trackingStatus(): String {
        val s = LocationService.state
        return JSONObject()
            .put("running", s.running)
            .put("token", s.token ?: JSONObject.NULL)
            .put("sentAt", s.sentAt)
            .put("accuracy", s.accuracy ?: JSONObject.NULL)
            .put("latitude", s.latitude ?: JSONObject.NULL)
            .put("longitude", s.longitude ?: JSONObject.NULL)
            .put("error", s.error ?: JSONObject.NULL)
            .toString()
    }

    private companion object {
        val TOKEN = Regex("^[a-f0-9]{64}$")
    }
}
