package com.mashaweer.notifylook

import android.app.Notification
import android.content.Context
import android.os.Build
import android.view.View
import android.widget.RemoteViews

/**
 * The inside of a notification: petrol with a soft light, the event small and what happened big,
 * and the pay of a new order on its own plate. The frame around it belongs to Android.
 */
object NotifyLook {
  /** "أوردر جديد · 30 جنيه": the pay goes on its plate. */
  private val PAY = Regex("^(.*?) · ([0-9]+(?:\\.[0-9]+)? جنيه)$")

  /** The notification as given when it can't be redrawn: a plain one is better than none. */
  fun apply(context: Context, built: Notification, title: String?, body: String?, status: String?): Notification {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return built
    // The right-to-left mark the server puts first is kept out of the matching.
    val heading = title.orEmpty().removePrefix("\u200F")
    val text = body.orEmpty().removePrefix("\u200F")
    if (heading.isEmpty() || text.isEmpty()) return built
    return try {
      val newOrder = status == "requested" && "متأخر" !in heading
      val pay = if (newOrder) PAY.matchEntire(heading) else null
      val event = pay?.groupValues?.get(1) ?: heading
      val main = if (newOrder) text.removePrefix("من ") else text
      val fee = pay?.groupValues?.get(2)
      val icon = when {
        "متأخر" in heading -> R.drawable.notify_clock
        status == "accepted" || status == "picked_up" || status == "delivered" -> R.drawable.notify_moped
        newOrder -> R.drawable.notify_shop
        else -> context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
          .takeIf { it != 0 } ?: context.applicationInfo.icon
      }

      fun view(layout: Int) = RemoteViews(context.packageName, layout).apply {
        setImageViewResource(R.id.notify_icon, icon)
        setTextViewText(R.id.notify_event, "\u200F$event")
        setTextViewText(R.id.notify_main, "\u200F$main")
        if (fee == null) {
          setViewVisibility(R.id.notify_plate, View.GONE)
        } else {
          setTextViewText(R.id.notify_fee, "\u200F$fee")
        }
      }

      val big = view(R.layout.notify_big).apply {
        setTextViewText(R.id.notify_hint, if (newOrder) "افتح التطبيق واقبل" else "افتح التفاصيل")
      }
      Notification.Builder.recoverBuilder(context, built)
        .setStyle(Notification.DecoratedCustomViewStyle())
        .setCustomContentView(view(R.layout.notify_small))
        .setCustomBigContentView(big)
        .build()
    } catch (_: Exception) {
      built
    }
  }
}
