package com.mashaweer.orderalert

import android.app.Activity
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.mashaweer.notifylook.NotifyLook
import java.lang.ref.WeakReference

/** The alert itself: its notification, its ring and showing over the lock screen. */
object OrderAlert {
  const val EXTRA = "mashaweerOrderAlert"
  // A channel keeps the sound it was made with, so a new sound takes a new channel.
  private const val CHANNEL = "order_alert_2"
  private const val OLD_CHANNEL = "order_alert"
  private const val PREFS = "mashaweer-order-alert"
  private const val RING_MS = 45_000L
  private const val OVER_LOCK_MS = 90_000L
  private val VIBRATION = longArrayOf(0, 600, 300, 600, 900)

  private val main = Handler(Looper.getMainLooper())
  private var activity = WeakReference<Activity>(null)
  private val shown = LinkedHashSet<String>()
  private var player: MediaPlayer? = null

  @Volatile var pending: String? = null

  private val silence = Runnable { stopRinging() }
  private var ringingContext: Context? = null
  private val behindLock = Runnable { activity.get()?.let { overLock(it, false) } }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun enabled(context: Context) = prefs(context).getBoolean("enabled", true)

  fun setEnabled(context: Context, on: Boolean) {
    prefs(context).edit().putBoolean("enabled", on).apply()
  }

  /** Assignments whose pickup is behind the courier, oldest first; "order:when", as the push says it. */
  private fun finished(context: Context) = prefs(context).getString("done", "").orEmpty().split(',').filter { it.isNotEmpty() }

  fun pickupDone(context: Context, orderId: String, accepted: Long) {
    val key = "$orderId:$accepted"
    val all = finished(context)
    if (key in all) return
    prefs(context).edit().putString("done", (all + key).takeLast(50).joinToString(",")).apply()
  }

  fun isPickupDone(context: Context, orderId: String, accepted: Long) = "$orderId:$accepted" in finished(context)

  fun canFullScreen(context: Context): Boolean =
    Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()

  fun canOverlay(context: Context) = Settings.canDrawOverlays(context)

  private fun id(orderId: String) = orderId.hashCode()

  private fun sound(context: Context) = Uri.parse("android.resource://${context.packageName}/${R.raw.order_alert}")

  private val ringtone = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  private fun channel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = NotificationChannel(CHANNEL, "أوردر جديد (رنة)", NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(sound(context), ringtone)
      vibrationPattern = VIBRATION
      enableVibration(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.deleteNotificationChannel(OLD_CHANNEL)
    manager.createNotificationChannel(channel)
  }

  private fun openIntent(context: Context, orderId: String): Intent? =
    context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      setPackage(null)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra(EXTRA, orderId)
    }

  /** False when nothing of this order's alert is up, so the caller can leave it to the ordinary way. */
  fun show(context: Context, orderId: String, title: String, body: String): Boolean {
    val app = context.applicationContext
    val manager = NotificationManagerCompat.from(app)
    if (!manager.areNotificationsEnabled()) return false
    synchronized(shown) {
      // A later reminder, after the alert was put away or timed out, is an ordinary notification.
      if (!shown.add(orderId)) return isUp(app, orderId)
      if (shown.size > 100) shown.remove(shown.first())
    }
    // Only an alert posted here, just now, may bring the app over the lock screen.
    prefs(app).edit().putString("last", orderId).putLong("lastAt", System.currentTimeMillis()).apply()
    channel(app)
    val intent = openIntent(app, orderId) ?: return false
    val open = PendingIntent.getActivity(app, id(orderId), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val icon = app.resources.getIdentifier("notification_icon", "drawable", app.packageName)
    // Right-to-left mark: a shop with a Latin name must not turn the line around.
    val name = "\u200F$title"
    val text = "\u200F$body"
    val plain = NotificationCompat.Builder(app, CHANNEL)
      .setSmallIcon(if (icon != 0) icon else app.applicationInfo.icon)
      .setColor(Color.parseColor("#0A5677"))
      .setContentTitle(name)
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setSound(sound(app))
      .setVibrate(VIBRATION)
      .setAutoCancel(true)
      .setTimeoutAfter(RING_MS)
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
      .build()
    val notification = NotifyLook.apply(app, plain, title, body, "requested", orderId)
    // Rings again and again, like a call, until it is answered or times out.
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    main.post {
      // An app already in memory must be allowed over the lock screen before Android brings it up.
      if (canFullScreen(app)) activity.get()?.let { overLock(it, true) }
      try {
        manager.notify(id(orderId), notification)
        // With the screen on, Android only shows a banner. Allowed over other apps, the app opens itself.
        if (canOverlay(app) && app.getSystemService(PowerManager::class.java).isInteractive) app.startActivity(intent)
      } catch (_: Exception) {
        // The permission was taken away between the check and here.
      }
    }
    return true
  }

  private fun isUp(context: Context, orderId: String) =
    context.getSystemService(NotificationManager::class.java).activeNotifications.any { it.id == id(orderId) }

  fun dismiss(context: Context, orderId: String) {
    synchronized(shown) { shown.add(orderId) }
    NotificationManagerCompat.from(context).cancel(id(orderId))
  }

  fun startRinging(context: Context) {
    main.post {
      stopNow()
      val app = context.applicationContext
      ringingContext = app
      try {
        player = MediaPlayer().apply {
          setAudioAttributes(ringtone)
          setDataSource(app, sound(app))
          isLooping = true
          prepare()
          // The phone on silent or vibrate stays quiet, as with any ring.
          start()
        }
      } catch (_: Exception) {
        player = null
      }
      val audio = app.getSystemService(android.media.AudioManager::class.java)
      if (audio.ringerMode != android.media.AudioManager.RINGER_MODE_SILENT) vibrator(app)?.let {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) it.vibrate(VibrationEffect.createWaveform(VIBRATION, 0))
        else @Suppress("DEPRECATION") it.vibrate(VIBRATION, 0)
      }
      main.postDelayed(silence, RING_MS)
    }
  }

  fun stopRinging() {
    main.post { stopNow() }
  }

  private fun stopNow() {
    main.removeCallbacks(silence)
    player?.let {
      try {
        it.stop()
      } catch (_: Exception) {
      }
      it.release()
    }
    player = null
    ringingContext?.let { vibrator(it)?.cancel() }
    ringingContext = null
  }

  private fun vibrator(context: Context): Vibrator? = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator

  /** The app's screen, as it is created. Opened by an alert, it may show over the lock screen. */
  fun created(created: Activity, fresh: Boolean) {
    activity = WeakReference(created)
    if (fresh) opened(created.intent)
  }

  fun opened(intent: Intent?) {
    // Reopened from the recent apps, Android hands the old intent again.
    if (intent == null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val orderId = intent.getStringExtra(EXTRA) ?: return
    pending = orderId
    activity.get()?.let { if (posted(it, orderId)) overLock(it, true) }
  }

  private fun posted(context: Context, orderId: String): Boolean {
    val saved = prefs(context)
    return saved.getString("last", null) == orderId && System.currentTimeMillis() - saved.getLong("lastAt", 0) < OVER_LOCK_MS
  }

  /** Always on the main thread. Never left on: the rest of the app stays behind the lock. */
  fun overLock(target: Activity, on: Boolean) {
    main.removeCallbacks(behindLock)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      target.setShowWhenLocked(on)
      target.setTurnScreenOn(on)
    } else {
      @Suppress("DEPRECATION")
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (on) target.window.addFlags(flags) else target.window.clearFlags(flags)
    }
    if (on) main.postDelayed(behindLock, OVER_LOCK_MS)
  }

  /** Asks for the lock to be opened, so that the order just accepted can be seen. */
  fun unlock(target: Activity) {
    val keyguard = target.getSystemService(KeyguardManager::class.java)
    if (!keyguard.isKeyguardLocked || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return overLock(target, false)
    keyguard.requestDismissKeyguard(target, object : KeyguardManager.KeyguardDismissCallback() {
      override fun onDismissSucceeded() = overLock(target, false)
      override fun onDismissCancelled() = overLock(target, false)
      override fun onDismissError() = overLock(target, false)
    })
  }
}
