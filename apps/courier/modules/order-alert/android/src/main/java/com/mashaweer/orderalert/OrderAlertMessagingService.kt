package com.mashaweer.orderalert

import android.app.ActivityManager
import com.google.firebase.messaging.RemoteMessage
import com.mashaweer.notifylook.LookMessagingService
import org.json.JSONObject

/**
 * A push about an order waiting for a courier becomes a ringing, full-screen alert when the app is
 * not on the screen. One that gives the courier an order they have since picked up is dropped. Every
 * other push, and every push while the app is open, goes to Expo as before.
 */
class OrderAlertMessagingService : LookMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    if (lateAssignment(data["body"])) return
    val orderId = waitingOrder(data["body"])
    if (orderId != null && !onScreen() && OrderAlert.enabled(this)) {
      val shown = try {
        OrderAlert.show(this, orderId, data["title"] ?: remoteMessage.notification?.title.orEmpty(), data["message"] ?: remoteMessage.notification?.body.orEmpty())
      } catch (_: Exception) {
        false
      }
      if (shown) return
    }
    super.onMessageReceived(remoteMessage)
  }

  /** An order the admin gave this courier, whose pickup is already behind them. */
  private fun lateAssignment(json: String?): Boolean = try {
    val body = JSONObject(json ?: "{}")
    body.optString("event") == "assigned" && OrderAlert.isPickupDone(this, body.optString("order_id"), body.optLong("accepted"))
  } catch (_: Exception) {
    false
  }

  /** The order's id when the push's data says it still waits for a courier. */
  private fun waitingOrder(json: String?): String? = try {
    val body = JSONObject(json ?: "{}")
    if (body.optString("status") == "requested") body.optString("order_id").ifEmpty { null } else null
  } catch (_: Exception) {
    null
  }

  /** A foreground service alone (the shift's location) does not count. */
  private fun onScreen(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)
    return state.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }
}
