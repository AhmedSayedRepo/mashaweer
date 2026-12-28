package com.mashaweer.selfupdate

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import expo.modules.kotlin.Promise
import java.util.concurrent.ConcurrentHashMap

/** What the installer says about an install this app asked for. */
class InstallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
    val promise = waiting.remove(id)
    when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        @Suppress("DEPRECATION")
        val question = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
        if (intent.getBooleanExtra(INTERACTIVE, false) && question != null) {
          context.startActivity(question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          promise?.resolve("asked")
        } else {
          runCatching { context.packageManager.packageInstaller.abandonSession(id) }
          promise?.resolve("needs_user")
        }
      }
      PackageInstaller.STATUS_SUCCESS -> promise?.resolve("done")
      else -> {
        Reopen.set(context, null, "")
        promise?.resolve("failed")
      }
    }
  }

  companion object {
    const val INTERACTIVE = "interactive"
    val waiting = ConcurrentHashMap<Int, Promise>()
  }
}

/** The words of the "open me again" notification, kept across the replacement of the app. */
object Reopen {
  private const val PREFS = "mashaweer-self-update"

  fun set(context: Context, title: String?, text: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("title", title).putString("text", text).commit()
  }

  fun take(context: Context): Pair<String, String>? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val title = prefs.getString("title", null) ?: return null
    val text = prefs.getString("text", "") ?: ""
    prefs.edit().clear().apply()
    return title to text
  }
}

/**
 * Android closes an app it replaces, and lets nothing open it again by itself. After an update the person
 * pressed for, a notification does it in one tap.
 */
class ReplacedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    SelfUpdateModule.forgetOld(context)
    val (title, text) = Reopen.take(context) ?: return
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, title, NotificationManager.IMPORTANCE_HIGH))
      android.app.Notification.Builder(context, CHANNEL)
    } else {
      @Suppress("DEPRECATION")
      android.app.Notification.Builder(context)
    }
    val icon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    // Without the notification permission this shows nothing, and the person opens the app as usual.
    runCatching {
      manager.notify(
        ID,
        builder.setSmallIcon(if (icon != 0) icon else context.applicationInfo.icon)
          .setContentTitle(title)
          .setContentText(text)
          .setContentIntent(tap)
          .setAutoCancel(true)
          .build()
      )
    }
  }

  private companion object {
    const val CHANNEL = "self-update"
    const val ID = 7301
  }
}
