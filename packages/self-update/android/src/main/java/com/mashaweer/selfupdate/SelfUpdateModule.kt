package com.mashaweer.selfupdate

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Downloads a newer APK of this app and hands it to Android's installer
 * (packages/mobile/src/apk-update.ts). Android itself refuses a file signed with another key.
 */
class SelfUpdateModule : Module() {
  // Its own thread: a download on the shared one would hold up every other module.
  private val work = Executors.newSingleThreadExecutor()

  private val context: Context
    get() = requireNotNull(appContext.reactContext?.applicationContext)

  override fun definition() = ModuleDefinition {
    Name("MashaweerSelfUpdate")

    OnCreate {
      appContext.reactContext?.applicationContext?.let { forgetOld(it) }
    }

    Function("state") {
      val supported = declares(context, Manifest.permission.REQUEST_INSTALL_PACKAGES)
      mapOf("supported" to supported, "allowed" to (supported && mayInstall(context)))
    }

    Function("openSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startActivity(
          Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }

    AsyncFunction("download") { url: String, build: Int, promise: Promise ->
      work.execute {
        try {
          download(context, url, build)
          promise.resolve(null as Any?)
        } catch (e: Exception) {
          promise.reject("ERR_DOWNLOAD", e.message, e)
        }
      }
    }

    AsyncFunction("install") { interactive: Boolean, title: String, text: String, promise: Promise ->
      work.execute {
        try {
          install(context, interactive, title, text, promise)
        } catch (e: Exception) {
          promise.reject("ERR_INSTALL", e.message, e)
        }
      }
    }
  }

  private fun download(context: Context, url: String, build: Int) {
    val file = apk(context)
    if (file.exists() && isUpdate(context, file, build.toLong())) return
    // Its own name: the app can restart into an update while an earlier download is still writing.
    val part = File.createTempFile("self-update", ".part", context.cacheDir)
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
      connection.connectTimeout = 15_000
      connection.readTimeout = 30_000
      check(connection.responseCode == 200) { "HTTP ${connection.responseCode}" }
      connection.inputStream.use { input -> part.outputStream().use { input.copyTo(it) } }
    } finally {
      connection.disconnect()
    }
    try {
      check(isUpdate(context, part, build.toLong())) { "not a newer version of this app" }
      file.delete()
      check(part.renameTo(file)) { "could not keep the file" }
    } finally {
      part.delete()
    }
  }

  private fun install(context: Context, interactive: Boolean, title: String, text: String, promise: Promise) {
    val file = apk(context)
    check(file.exists()) { "nothing was downloaded" }
    val installer = context.packageManager.packageInstaller
    // An earlier try that was never answered.
    installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    // Android 12 and later: an app that may install, updating itself, is not asked about every time.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    installer.openSession(id).use { session ->
      session.openWrite("app.apk", 0, file.length()).use { out ->
        file.inputStream().use { it.copyTo(out) }
        session.fsync(out)
      }
      val answer = Intent(context, InstallReceiver::class.java).putExtra(InstallReceiver.INTERACTIVE, interactive)
      // Android writes its answer into the intent, so it has to stay open to change.
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
      Reopen.set(context, if (interactive) title else null, text)
      InstallReceiver.waiting[id] = promise
      session.commit(PendingIntent.getBroadcast(context, id, answer, flags).intentSender)
    }
  }

  companion object {
    fun apk(context: Context) = File(context.cacheDir, "self-update.apk")

    fun code(info: PackageInfo): Long =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode
      else @Suppress("DEPRECATION") info.versionCode.toLong()

    private fun installed(context: Context) = code(context.packageManager.getPackageInfo(context.packageName, 0))

    private fun isUpdate(context: Context, file: File, build: Long): Boolean {
      val info = context.packageManager.getPackageArchiveInfo(file.path, 0) ?: return false
      return info.packageName == context.packageName && code(info) == build && build > installed(context)
    }

    /** The file of an update that was already installed. */
    fun forgetOld(context: Context) {
      val file = apk(context)
      if (!file.exists()) return
      val info = context.packageManager.getPackageArchiveInfo(file.path, 0)
      if (info == null || code(info) <= installed(context)) file.delete()
    }

    private fun declares(context: Context, permission: String) = context.packageManager
      .getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
      .requestedPermissions?.contains(permission) == true

    private fun mayInstall(context: Context) =
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()
  }
}
