package com.mashaweer.orderalert

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What JavaScript sees of the alert (modules/order-alert/index.ts). */
class OrderAlertModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("MashaweerOrderAlert")

    Events("onAlert")

    OnNewIntent { intent ->
      intent.getStringExtra(OrderAlert.EXTRA)?.let { sendEvent("onAlert", mapOf("orderId" to it)) }
    }

    Function("setEnabled") { on: Boolean -> OrderAlert.setEnabled(context, on) }

    Function("takePending") {
      val orderId = OrderAlert.pending
      OrderAlert.pending = null
      orderId
    }

    Function("show") { orderId: String, title: String, body: String ->
      OrderAlert.show(context, orderId, title, body)
      Unit
    }

    Function("dismiss") { orderId: String -> OrderAlert.dismiss(context, orderId) }

    Function("pickupDone") { orderId: String, accepted: Double -> OrderAlert.pickupDone(context, orderId, accepted.toLong()) }

    Function("startRinging") { OrderAlert.startRinging(context) }

    Function("stopRinging") { OrderAlert.stopRinging() }

    AsyncFunction("unlock") {
      appContext.currentActivity?.let { OrderAlert.unlock(it) }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hideOverLockScreen") {
      appContext.currentActivity?.let { OrderAlert.overLock(it, false) }
      Unit
    }.runOnQueue(Queues.MAIN)

    Function("permissions") {
      mapOf("fullScreen" to OrderAlert.canFullScreen(context), "overlay" to OrderAlert.canOverlay(context))
    }

    Function("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT)
    }

    Function("openOverlaySettings") { openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION) }
  }

  private fun openSettings(action: String) {
    val intent = Intent(action, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(intent)
    } catch (_: Exception) {
      // A phone without that screen: the app's own page in the settings.
      context.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
  }
}
