package com.mashaweer.crashlog

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File

/**
 * Keeps the reason of a crash until the next launch, when JavaScript sends it to the log
 * (packages/mobile/src/log.ts). It only writes to the app's private files.
 */
class CrashLogModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("MashaweerCrashLog")

    OnCreate {
      context?.let { CrashStore.install(it) }
    }

    Function("setContext") { json: String ->
      CrashStore.lastContext = json
    }

    AsyncFunction("takeCrash") {
      context?.let { CrashStore.take(it) }
    }

    AsyncFunction("lastExit") {
      context?.let { lastExit(it) }
    }
  }

  private fun lastExit(context: Context): Map<String, Any?>? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return null
    val exit = manager.getHistoricalProcessExitReasons(context.packageName, 0, 1).firstOrNull() ?: return null
    return mapOf(
      // JavaScript numbers: a Long does not cross the bridge as one.
      "at" to exit.timestamp.toDouble(),
      "reason" to exit.reason,
      "description" to exit.description,
      "foreground" to (exit.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE),
      // Only a freeze has a readable trace; a native crash's is binary.
      "trace" to if (exit.reason == ApplicationExitInfo.REASON_ANR) mainThread(exit) else null
    )
  }

  /** The main thread's part of a freeze report, which says what the app was stuck on. */
  private fun mainThread(exit: ApplicationExitInfo): String? = try {
    exit.traceInputStream?.bufferedReader()?.useLines { lines ->
      lines.dropWhile { !it.startsWith("\"main\"") }.takeWhile { it.isNotBlank() }.take(80).joinToString("\n").ifEmpty { null }
    }
  } catch (_: Exception) {
    null
  }
}

private object CrashStore {
  private const val FILE = "mashaweer-crash.json"
  private const val MAX_STACK = 8000

  @Volatile var lastContext: String = ""
  private var installed = false

  @Synchronized
  fun install(context: Context) {
    // The module is created again when the app reloads; the handler must be added once.
    if (installed) return
    installed = true
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        save(context, thread, error)
      } catch (_: Throwable) {
        // Never get in the way of the crash itself.
      }
      previous?.uncaughtException(thread, error)
    }
  }

  private fun save(context: Context, thread: Thread, error: Throwable) {
    val json = JSONObject()
      .put("at", System.currentTimeMillis())
      .put("thread", thread.name)
      .put("message", error.toString().take(1000))
      .put("stack", error.stackTraceToString().take(MAX_STACK))
      .put("context", lastContext)
    File(context.filesDir, FILE).writeText(json.toString())
  }

  /** The saved crash, once. */
  fun take(context: Context): String? {
    val file = File(context.filesDir, FILE)
    if (!file.exists()) return null
    val text = file.readText()
    file.delete()
    return text
  }
}
