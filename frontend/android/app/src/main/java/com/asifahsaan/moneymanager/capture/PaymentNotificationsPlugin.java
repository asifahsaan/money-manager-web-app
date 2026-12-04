package com.asifahsaan.moneymanager.capture;

import android.content.Intent;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Bridge between the capture queue and the web app (src/lib/payment-capture/native.ts). */
@CapacitorPlugin(name = "PaymentNotifications")
public class PaymentNotificationsPlugin extends Plugin {

    private static volatile PaymentNotificationsPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Called by the listener service; pushes the item to the app if it is open. */
    static void onCaptured(JSONObject item) {
        PaymentNotificationsPlugin p = instance;
        if (p == null) return;
        try {
            p.notifyListeners("captured", JSObject.fromJSONObject(item));
        } catch (JSONException ignored) {
            // The app picks it up from the queue next time it reads it
        }
    }

    /** Whether the user has granted Notification access to this app. */
    @PluginMethod
    public void getStatus(PluginCall call) {
        boolean granted = NotificationManagerCompat
                .getEnabledListenerPackages(getContext())
                .contains(getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("granted", granted);
        r.put("enabled", CaptureStore.isEnabled(getContext()));
        call.resolve(r);
    }

    /** Opens Android's Notification access screen, where the user turns access on or off. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    /** Pauses or resumes capturing without revoking access. */
    @PluginMethod
    public void setEnabled(PluginCall call) {
        CaptureStore.setEnabled(getContext(), Boolean.TRUE.equals(call.getBoolean("enabled", true)));
        call.resolve();
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSONArray items = CaptureStore.list(getContext());
        JSObject r = new JSObject();
        try {
            r.put("items", new JSArray(items.toString()));
        } catch (JSONException e) {
            r.put("items", new JSArray());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        CaptureStore.remove(getContext(), CaptureStore.toSet(call.getArray("ids")));
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        CaptureStore.clear(getContext());
        call.resolve();
    }
}
