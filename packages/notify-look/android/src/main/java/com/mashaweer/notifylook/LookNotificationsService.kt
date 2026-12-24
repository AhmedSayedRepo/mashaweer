package com.mashaweer.notifylook

import android.content.Context
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.service.interfaces.PresentationDelegate

/**
 * Expo's notifications, drawn our way. Expo still builds each one, so what a press does, its sound
 * and its channel stay as they were; only the inside of the frame changes.
 */
class LookNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate = LookPresentationDelegate(context)
}

private class LookPresentationDelegate(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?
  ): android.app.Notification {
    val built = super.createNotification(notification, notificationBehavior)
    val content = notification.notificationRequest.content
    val status = content.body?.optString("status")
    return NotifyLook.apply(context, built, content.title, content.text, status, notification.notificationRequest.identifier)
  }
}
