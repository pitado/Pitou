package br.com.pitou.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Celular reiniciou ou o app foi atualizado: volta a receber pedidos se o alerta estava ligado. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        if (!OrderAlertService.isEnabled(context)) return
        try { OrderAlertService.enable(context, context.getSharedPreferences("pitou", Context.MODE_PRIVATE).getString("alerts_site", null) ?: BuildConfig.SITE_URL) }
        catch (_: Exception) { /* o Android pode recusar; volta ao abrir o app */ }
    }
}
