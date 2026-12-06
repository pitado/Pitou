package br.com.pitou.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.webkit.CookieManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat
import java.util.Locale

/**
 * "Recebendo pedidos": com o alerta ligado no painel, o app confere a cada 15 s se chegou pedido
 * do cardápio digital ou se um cliente avisou que está pronto, mesmo com o app fechado ou a tela
 * bloqueada. Pedido novo toca um som forte, repetido, e mostra um aviso no topo da tela, como os
 * apps de delivery. Para de tocar ao abrir o aviso, ao tocar em "Silenciar" ou depois de 1 minuto.
 */
class OrderAlertService : Service() {

    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler
    private var player: MediaPlayer? = null
    private var ringingUntil = 0L
    private var site = ""
    private var loginWarned = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        thread = HandlerThread("pitou-pedidos").apply { start() }
        handler = Handler(thread.looper)
        createChannels(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_SILENCE -> { stopRinging(); return START_STICKY }
            ACTION_STOP -> { disable(this); return START_NOT_STICKY }
        }
        site = intent?.getStringExtra(EXTRA_SITE) ?: prefs(this).getString(PREF_SITE, null) ?: BuildConfig.SITE_URL
        try {
            val n = statusNotification()
            if (Build.VERSION.SDK_INT >= 34) startForeground(STATUS_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(STATUS_ID, n)
        } catch (_: Exception) { stopSelf(); return START_NOT_STICKY }
        running = true
        handler.removeCallbacks(poll)
        handler.post(poll)
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        handler.removeCallbacksAndMessages(null)
        stopRinging()
        thread.quitSafely()
        super.onDestroy()
    }

    private val poll = object : Runnable {
        override fun run() {
            check()
            handler.postDelayed(this, POLL_MS)
        }
    }

    private fun check() {
        val (status, json) = get("${site.trimEnd('/')}/api/painel/alerts")
        val nm = getSystemService(NotificationManager::class.java)
        if (status == 401) {
            if (!loginWarned) {
                loginWarned = true
                nm.notify(LOGIN_ID, Notification.Builder(this, CHANNEL_INFO)
                    .setSmallIcon(R.drawable.ic_stat_pitou).setColor(LIME)
                    .setContentTitle(getString(R.string.alerts_login_title))
                    .setContentText(getString(R.string.alerts_login_text))
                    .setContentIntent(openPanel(0)).setAutoCancel(true).build())
            }
            return
        }
        if (status !in 200..299 || json == null) return
        loginWarned = false
        nm.cancel(LOGIN_ID)

        val p = prefs(this)
        val seen = p.getStringSet(PREF_SEEN, emptySet())!!.toMutableSet()
        val first = !p.getBoolean(PREF_PRIMED, false)
        val current = mutableSetOf<String>()
        var rang = false

        val menu = json.optJSONArray("menuOrders")
        if (menu != null) for (i in 0 until menu.length()) {
            val o = menu.optJSONObject(i) ?: continue
            val key = "menu:" + o.optString("id")
            current += key
            if (key in seen || first) continue
            val items = o.optInt("items")
            val text = listOfNotNull(
                o.optString("customer_name").takeIf { it.isNotBlank() },
                if (o.has("total") && !o.isNull("total")) money(o.optDouble("total")) else null,
                if (items > 0) "$items ${if (items == 1) "item" else "itens"}" else null,
            ).joinToString(" · ")
            nm.notify(key.hashCode(), orderNotification(getString(R.string.alert_new_order), text, CHANNEL_ORDERS, key.hashCode()))
            rang = true
        }
        val ready = json.optJSONArray("ready")
        if (ready != null) for (i in 0 until ready.length()) {
            val o = ready.optJSONObject(i) ?: continue
            val key = "ready:" + o.optString("id")
            current += key
            if (key in seen || first) continue
            val num = o.optInt("number").takeIf { it > 0 }?.let { "#$it · " } ?: ""
            nm.notify(key.hashCode(), orderNotification(getString(R.string.alert_customer_ready),
                num + o.optString("customer_name") + " " + getString(R.string.alert_customer_ready_text), CHANNEL_INFO, key.hashCode()))
        }
        // Guarda só o que ainda está pendente, para não crescer sem fim.
        p.edit().putStringSet(PREF_SEEN, current).putBoolean(PREF_PRIMED, true).apply()
        if (rang) startRinging()
    }

    // ---------- Som ----------

    private fun startRinging() {
        ringingUntil = System.currentTimeMillis() + RING_MS
        if (player != null) return
        handler.postDelayed(ring, 1800) // o próprio aviso já toca a primeira vez
    }

    private val ring = object : Runnable {
        override fun run() {
            if (System.currentTimeMillis() > ringingUntil || appInFront) { stopRinging(); return }
            try {
                val mp = player ?: MediaPlayer().also { mp ->
                    mp.setAudioAttributes(AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    mp.setDataSource(this@OrderAlertService, soundUri(this@OrderAlertService))
                    mp.prepare()
                    player = mp
                }
                mp.seekTo(0)
                mp.start()
            } catch (_: Exception) {}
            handler.postDelayed(this, 2600)
        }
    }

    private fun stopRinging() {
        handler.removeCallbacks(ring)
        ringingUntil = 0
        try { player?.release() } catch (_: Exception) {}
        player = null
    }

    // ---------- Notificações ----------

    private fun statusNotification(): Notification {
        val stop = PendingIntent.getService(this, 2, Intent(this, OrderAlertService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL_STATUS)
            .setSmallIcon(R.drawable.ic_stat_pitou).setColor(LIME)
            .setContentTitle(getString(R.string.alerts_status_title))
            .setContentText(getString(R.string.alerts_status_text))
            .setOngoing(true)
            .setContentIntent(openPanel(1))
            .addAction(Notification.Action.Builder(null, getString(R.string.alerts_turn_off), stop).build())
            .apply { if (Build.VERSION.SDK_INT >= 31) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE) }
            .build()
    }

    private fun orderNotification(title: String, text: String, channel: String, id: Int): Notification {
        val silence = PendingIntent.getService(this, 3, Intent(this, OrderAlertService::class.java).setAction(ACTION_SILENCE), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_stat_pitou).setColor(LIME)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setContentIntent(openPanel(id))
            .setDeleteIntent(silence)
            .setAutoCancel(true)
            .setShowWhen(true)
            .addAction(Notification.Action.Builder(null, getString(R.string.alert_open), openPanel(id + 1)).build())
            .apply { if (channel == CHANNEL_ORDERS) addAction(Notification.Action.Builder(null, getString(R.string.alert_silence), silence).build()) }
            .build()
    }

    private fun openPanel(request: Int): PendingIntent = PendingIntent.getActivity(
        this, 100 + (request and 0xffff),
        Intent(this, MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("${site.trimEnd('/')}/painel"))
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun get(url: String): Pair<Int, JSONObject?> {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000; readTimeout = 15_000; useCaches = false
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "PitouAndroid/${BuildConfig.VERSION_NAME}")
                CookieManager.getInstance().getCookie(url)?.let { setRequestProperty("Cookie", it) }
            }
            val code = conn.responseCode
            val text = (if (code >= 400) conn.errorStream else conn.inputStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            code to (try { JSONObject(text) } catch (_: Exception) { null })
        } catch (_: Exception) { 0 to null } finally { conn?.disconnect() }
    }

    private fun money(v: Double) = NumberFormat.getCurrencyInstance(Locale("pt", "BR")).format(v)

    companion object {
        @Volatile var running = false
        /** O painel está aberto na tela: não precisa insistir com o som. */
        @Volatile var appInFront = false

        private const val CHANNEL_ORDERS = "pedidos_novos"
        private const val CHANNEL_INFO = "avisos"
        private const val CHANNEL_STATUS = "recebendo_pedidos"
        private const val STATUS_ID = 8
        private const val LOGIN_ID = 9
        private const val POLL_MS = 15_000L
        private const val RING_MS = 60_000L
        private const val LIME = 0xFFC3EA5C.toInt()
        private const val ACTION_STOP = "br.com.pitou.app.ALERTS_STOP"
        private const val ACTION_SILENCE = "br.com.pitou.app.ALERTS_SILENCE"
        private const val EXTRA_SITE = "site"
        private const val PREF_ON = "alerts_on"
        private const val PREF_SITE = "alerts_site"
        private const val PREF_SEEN = "alerts_seen"
        private const val PREF_PRIMED = "alerts_primed"

        private fun prefs(c: Context) = c.getSharedPreferences("pitou", Context.MODE_PRIVATE)
        fun soundUri(c: Context): Uri = Uri.parse("android.resource://${c.packageName}/${R.raw.pitou_pedido}")
        fun isEnabled(c: Context) = prefs(c).getBoolean(PREF_ON, false)

        fun enable(c: Context, site: String) {
            val p = prefs(c)
            if (!p.getBoolean(PREF_ON, false)) p.edit().putBoolean(PREF_PRIMED, false).apply() // não toca pelos pedidos que já estavam lá
            p.edit().putBoolean(PREF_ON, true).putString(PREF_SITE, site).apply()
            c.startForegroundService(Intent(c, OrderAlertService::class.java).putExtra(EXTRA_SITE, site))
        }

        fun disable(c: Context) {
            prefs(c).edit().putBoolean(PREF_ON, false).apply()
            c.stopService(Intent(c, OrderAlertService::class.java))
        }

        fun silence(c: Context) {
            if (running) c.startService(Intent(c, OrderAlertService::class.java).setAction(ACTION_SILENCE))
        }

        fun createChannels(c: Context) {
            val nm = c.getSystemService(NotificationManager::class.java)
            if (nm.getNotificationChannel(CHANNEL_ORDERS) == null) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL_ORDERS, c.getString(R.string.channel_orders), NotificationManager.IMPORTANCE_HIGH).apply {
                    description = c.getString(R.string.channel_orders_desc)
                    setSound(soundUri(c), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 400, 200, 400, 200, 700)
                    enableLights(true)
                    lightColor = LIME
                    lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                })
            }
            if (nm.getNotificationChannel(CHANNEL_INFO) == null) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL_INFO, c.getString(R.string.channel_info), NotificationManager.IMPORTANCE_DEFAULT))
            }
            if (nm.getNotificationChannel(CHANNEL_STATUS) == null) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL_STATUS, c.getString(R.string.channel_status), NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
            }
        }
    }
}
