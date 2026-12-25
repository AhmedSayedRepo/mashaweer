package com.mashaweer.orderalert

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Reads the alert from the intent that opens the app, before the screen is drawn. */
class OrderAlertPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) =
        OrderAlert.created(activity, savedInstanceState == null)

      override fun onNewIntent(intent: Intent?): Boolean {
        OrderAlert.opened(intent)
        return false
      }
    })
}
