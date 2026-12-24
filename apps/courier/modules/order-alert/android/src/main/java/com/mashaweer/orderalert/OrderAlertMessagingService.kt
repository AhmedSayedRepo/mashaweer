package com.mashaweer.orderalert

import android.app.ActivityManager
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import org.json.JSONObject

/**
 * A push about an order waiting for a courier becomes a ringing, full-screen alert when the app is
 * not on the screen. Every other push, and every push while the app is open, goes to Expo as before.
 */
class OrderAlertMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val data = remoteMessage.data
    val orderId = waitingOrder(data["body"])
    if (orderId != null && !onScreen() && OrderAlert.enabled(this)) {
      val shown = try {
        OrderAlert.show(this, orderId, data["title"].orEmpty(), data["message"].orEmpty())
      } catch (_: Exception) {
        false
      }
      if (shown) return
    }
    super.onMessageReceived(remoteMessage)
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
