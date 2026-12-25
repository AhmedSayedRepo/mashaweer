package com.mashaweer.notifylook

import android.app.ActivityManager
import android.content.Intent
import expo.modules.notifications.service.ExpoFirebaseMessagingService

/**
 * Makes the app the one that draws the server's pushes.
 *
 * Expo's server sends a push with a title and a body as a "notification message", which Firebase
 * draws by itself while the app is not on the screen: none of the app's code runs, so there is no
 * look of ours and no order alert. Taking the notification fields out before Firebase reads them
 * turns it into a data message, which reaches onMessageReceived whatever the app is doing.
 *
 * Not while the app is open: then Firebase hands the message over by itself, and
 * expo-notifications does not tell JavaScript about a data message, so nothing would show.
 */
open class LookMessagingService : ExpoFirebaseMessagingService() {
  override fun handleIntent(intent: Intent) {
    try {
      if (!open()) asData(intent)
    } catch (_: Exception) {
      // Better a plain notification than none.
    }
    super.handleIntent(intent)
  }

  private fun open(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)
    return state.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  private fun asData(intent: Intent) {
    val extras = intent.extras ?: return
    fun field(name: String) = extras.getString("gcm.n.$name") ?: extras.getString("gcm.notification.$name")
    val title = field("title")
    val body = field("body")
    if (title == null && body == null) return
    // The names expo-notifications reads from a data message.
    fun keep(key: String, value: String?) {
      if (value != null && !extras.containsKey(key)) intent.putExtra(key, value)
    }
    keep("title", title)
    keep("message", body)
    keep("channelId", field("android_channel_id"))
    keep("tag", field("tag"))
    keep("color", field("color"))
    extras.keySet()
      .filter { it.startsWith("gcm.n.") || it.startsWith("gcm.notification.") }
      .forEach(intent::removeExtra)
  }
}
