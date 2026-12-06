package br.com.pitou.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Serviço em primeiro plano que envia a posição do entregador ao Pitou a cada 8 s enquanto houver
 * entrega em rota. Por ser do app (e não da página), continua com a tela bloqueada e com o Waze
 * ou o Maps na frente. Para sozinho quando não há mais entrega em rota.
 *
 * Usa as mesmas chamadas da página do entregador: GET e POST em /api/courier/{token}.
 */
class LocationService : Service(), LocationListener {

    class State {
        @Volatile var running = false
        @Volatile var token: String? = null
        @Volatile var sentAt = 0L
        @Volatile var accuracy: Int? = null
        @Volatile var latitude: Double? = null
        @Volatile var longitude: Double? = null
        @Volatile var error: String? = null
    }

    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler
    private var locationManager: LocationManager? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private var site = ""
    private var token = ""
    private var orderId: String? = null
    private var lastLocation: Location? = null
    private var lastSentAt = 0L
    private var emptyChecks = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("pitou-gps").apply { start() }
        handler = Handler(thread.looper)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            val fromNotification = intent.getBooleanExtra(EXTRA_FROM_NOTIFICATION, false)
            handler.post { finish(notifyServer = fromNotification) }
            return START_NOT_STICKY
        }
        val newToken = intent?.getStringExtra(EXTRA_TOKEN)
        val newSite = intent?.getStringExtra(EXTRA_SITE)
        if (newToken.isNullOrEmpty() || newSite.isNullOrEmpty()) { stopSelf(); return START_NOT_STICKY }

        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            else startForeground(NOTIFICATION_ID, notification())
        } catch (e: Exception) {
            // Sem permissão de localização ou o Android não deixou iniciar agora.
            state.error = "Não foi possível ligar o GPS do app."
            stopSelf()
            return START_NOT_STICKY
        }

        handler.post {
            val sameRun = state.running && token == newToken
            site = newSite.trimEnd('/')
            token = newToken
            state.running = true
            state.token = newToken
            state.error = null
            if (!sameRun) {
                orderId = null
                emptyChecks = 0
                lastSentAt = 0L
                startLocationUpdates()
                acquireWakeLock()
                handler.removeCallbacksAndMessages(null)
                handler.post(refreshOrders)
                handler.postDelayed(tick, SEND_EVERY_MS)
            }
        }
        return START_REDELIVER_INTENT
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // O entregador fechou o app pela lista de recentes: a entrega continua sendo rastreada.
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        stopLocationUpdates()
        releaseWakeLock()
        handler.removeCallbacksAndMessages(null)
        thread.quitSafely()
        state.running = false
        super.onDestroy()
    }

    // ---------- GPS ----------

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        if (!hasPermission()) { state.error = "Sem permissão de localização."; finish(false); return }
        stopLocationUpdates()
        val lm = getSystemService(LocationManager::class.java) ?: return
        locationManager = lm
        for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            if (!lm.allProviders.contains(provider)) continue
            try { lm.requestLocationUpdates(provider, 3000L, 0f, this, thread.looper) } catch (_: Exception) {}
            try { lm.getLastKnownLocation(provider)?.let { onLocationChanged(it) } } catch (_: Exception) {}
        }
    }

    private fun stopLocationUpdates() {
        try { locationManager?.removeUpdates(this) } catch (_: Exception) {}
        locationManager = null
    }

    private fun hasPermission() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    override fun onLocationChanged(location: Location) {
        val prev = lastLocation
        // Fica com a leitura mais precisa, a não ser que a anterior já esteja velha.
        val prevStale = prev == null || location.time - prev.time > 15_000
        if (prevStale || location.accuracy <= prev!!.accuracy * 1.5f || location.provider == LocationManager.GPS_PROVIDER) {
            lastLocation = location
            state.accuracy = location.accuracy.toInt()
            state.latitude = location.latitude
            state.longitude = location.longitude
            maybeSend()
        }
    }

    @Deprecated("Exigido em Android antigo")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}

    // ---------- Envio ----------

    private val tick = object : Runnable {
        override fun run() {
            maybeSend()
            handler.postDelayed(this, SEND_EVERY_MS)
        }
    }

    private val refreshOrders = object : Runnable {
        override fun run() {
            loadOrders()
            if (state.running) handler.postDelayed(this, ORDERS_EVERY_MS)
        }
    }

    private fun maybeSend() {
        val loc = lastLocation ?: return
        val order = orderId ?: return
        if (System.currentTimeMillis() - lastSentAt < SEND_EVERY_MS - 500) return
        lastSentAt = System.currentTimeMillis()
        val body = JSONObject()
            .put("action", "location")
            .put("order_id", order)
            .put("latitude", loc.latitude)
            .put("longitude", loc.longitude)
            .put("accuracy_m", loc.accuracy.toDouble().coerceIn(0.0, 10000.0))
        val (status, json) = request("POST", body)
        when {
            status in 200..299 -> { state.sentAt = System.currentTimeMillis(); state.error = null }
            status == 401 -> { state.error = json?.optString("error"); finish(false) }
            status == 409 || status == 403 -> loadOrders() // a entrega mudou; descobre a atual
            status == 0 -> state.error = "Sem internet. A localização volta a ser enviada quando o sinal voltar."
            else -> state.error = json?.optString("error")?.takeIf { it.isNotEmpty() } ?: "Não foi possível enviar a localização."
        }
    }

    private fun loadOrders() {
        val (status, json) = request("GET", null)
        if (status == 401) { state.error = json?.optString("error"); finish(false); return }
        if (status !in 200..299 || json == null) return
        val orders = json.optJSONArray("orders")
        var found: String? = null
        if (orders != null) for (i in 0 until orders.length()) {
            val o = orders.optJSONObject(i) ?: continue
            val s = o.optString("status")
            if (s == "on_route" || s == "arrived") { found = o.optString("id"); break }
        }
        if (found == null) {
            emptyChecks++
            orderId = null
            if (emptyChecks >= 2) finish(false) // nenhuma entrega em rota: desliga o GPS
        } else {
            emptyChecks = 0
            val changed = found != orderId
            orderId = found
            if (changed) { lastSentAt = 0L; maybeSend() }
        }
    }

    private fun finish(notifyServer: Boolean) {
        if (notifyServer && orderId != null) request("POST", JSONObject().put("action", "stop").put("order_id", orderId))
        state.running = false
        state.token = null
        stopLocationUpdates()
        releaseWakeLock()
        handler.removeCallbacksAndMessages(null)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    /** Chamada HTTP simples, sem bibliotecas. Retorna (status, json); status 0 = sem conexão. */
    private fun request(method: String, body: JSONObject?): Pair<Int, JSONObject?> {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL("$site/api/courier/$token").openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 15_000
                readTimeout = 15_000
                useCaches = false
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "PitouAndroid/${BuildConfig.VERSION_NAME}")
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    outputStream.use { it.write(body.toString().toByteArray()) }
                }
            }
            val code = conn.responseCode
            val stream = if (code >= 400) conn.errorStream else conn.inputStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            code to (try { JSONObject(text) } catch (_: Exception) { null })
        } catch (_: Exception) {
            0 to null
        } finally {
            conn?.disconnect()
        }
    }

    // ---------- Energia e notificação ----------

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(PowerManager::class.java) ?: return
        // Mantém o processador acordado para enviar a posição com a tela desligada.
        // Limite de segurança: 4 h, renovado a cada nova entrega.
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Pitou:entrega").apply {
            setReferenceCounted(false)
            acquire(4 * 60 * 60 * 1000L)
        }
    }

    private fun releaseWakeLock() {
        try { wakeLock?.takeIf { it.isHeld }?.release() } catch (_: Exception) {}
        wakeLock = null
    }

    private fun notification(): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL_ID, getString(R.string.channel_tracking), NotificationManager.IMPORTANCE_LOW).apply {
                description = getString(R.string.channel_tracking_desc)
                setShowBadge(false)
            })
        }
        val open = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val stop = PendingIntent.getService(
            this, 1,
            Intent(this, LocationService::class.java).setAction(ACTION_STOP).putExtra(EXTRA_FROM_NOTIFICATION, true),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_pitou)
            .setColor(0xFFC3EA5C.toInt())
            .setContentTitle(getString(R.string.tracking_title))
            .setContentText(getString(R.string.tracking_text))
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, getString(R.string.tracking_stop), stop).build())
            .apply { if (Build.VERSION.SDK_INT >= 31) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE) }
            .build()
    }

    companion object {
        val state = State()

        private const val CHANNEL_ID = "entrega"
        private const val NOTIFICATION_ID = 7
        private const val SEND_EVERY_MS = 8_000L
        private const val ORDERS_EVERY_MS = 30_000L
        private const val ACTION_STOP = "br.com.pitou.app.STOP"
        private const val EXTRA_TOKEN = "token"
        private const val EXTRA_SITE = "site"
        private const val EXTRA_FROM_NOTIFICATION = "from_notification"

        fun start(context: Context, site: String, token: String) {
            val intent = Intent(context, LocationService::class.java).putExtra(EXTRA_SITE, site).putExtra(EXTRA_TOKEN, token)
            context.startForegroundService(intent)
        }

        fun stop(context: Context) {
            if (!state.running) return
            context.startService(Intent(context, LocationService::class.java).setAction(ACTION_STOP))
        }
    }
}
