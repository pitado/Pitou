package br.com.pitou.app

import android.app.Activity
import android.app.DownloadManager
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.widget.Toast
import java.io.File
import java.net.URLDecoder

/**
 * Downloads do site (planilha do Histórico, modelo de cardápio). O WebView não baixa nada sozinho:
 * links do Pitou vão para o Gerenciador de downloads com o login (cookie); "data:" é salvo direto.
 */
object Downloads {

    fun handle(activity: Activity, url: String, userAgent: String?, contentDisposition: String?, mimeType: String?) {
        try {
            if (url.startsWith("data:")) saveDataUrl(activity, url, contentDisposition)
            else enqueue(activity, url, userAgent, contentDisposition, mimeType)
        } catch (_: Exception) {
            Toast.makeText(activity, R.string.download_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun enqueue(activity: Activity, url: String, userAgent: String?, contentDisposition: String?, mimeType: String?) {
        val name = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val request = DownloadManager.Request(Uri.parse(url)).apply {
            CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
            userAgent?.let { addRequestHeader("User-Agent", it) }
            setMimeType(mimeType)
            setTitle(name)
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            if (Build.VERSION.SDK_INT >= 29) setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            else setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, name)
        }
        activity.getSystemService(DownloadManager::class.java).enqueue(request)
        Toast.makeText(activity, activity.getString(R.string.download_started, name), Toast.LENGTH_SHORT).show()
    }

    private fun saveDataUrl(activity: Activity, url: String, contentDisposition: String?) {
        val comma = url.indexOf(',')
        val header = url.substring(5, comma)                       // ex.: text/csv;charset=utf-8;base64
        val mime = header.substringBefore(';').ifEmpty { "application/octet-stream" }
        val raw = url.substring(comma + 1)
        val bytes = if (header.endsWith(";base64")) Base64.decode(raw, Base64.DEFAULT)
            else URLDecoder.decode(raw.replace("+", "%2B"), "UTF-8").toByteArray()
        val name = Regex("filename=\"?([^\";]+)").find(contentDisposition.orEmpty())?.groupValues?.get(1)
            ?: ("pitou." + (if (mime.contains("csv")) "csv" else "txt"))

        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, mime)
            }
            val uri = activity.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: error("sem destino")
            activity.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
        } else {
            val dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: activity.filesDir
            File(dir, name).writeBytes(bytes)
        }
        Toast.makeText(activity, activity.getString(R.string.download_saved, name), Toast.LENGTH_LONG).show()
    }
}
