package PACKAGE_NAME

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle

class HealthDisclosureActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    AlertDialog.Builder(this)
      .setTitle("Athlune and Health Connect")
      .setMessage(
        "Athlune reads only the measurements you choose for the linked local profile. " +
        "Movement and exercise data show your activity history. Sleep and heart data give context " +
        "to your recovery logs. Weight, estimated active energy and hydration appear as separate measurements.\n\n" +
        "Athlune stores recent imported data on this device and does not send it to a server. " +
        "Anyone who can unlock the device and switch to the linked profile can view its cache. " +
        "In Connected Health, you can pause imports, clear the cache or disconnect. " +
        "Review or withdraw permissions in Android Health Connect settings. " +
        "Clearing Athlune records does not remove the original Android records."
      )
      .setPositiveButton("Close") { _, _ -> finish() }
      .setOnCancelListener { finish() }
      .show()
  }
}
