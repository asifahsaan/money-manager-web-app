package com.asifahsaan.moneymanager.capture;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONObject;

import java.util.regex.Pattern;

/**
 * Listens to notifications (only after the user grants Notification access)
 * and queues the ones that mention a rupee amount, e.g. Google Wallet,
 * JazzCash, Easypaisa or bank alerts. Every other notification is ignored
 * and never stored. Deciding what is a real payment happens in the web app
 * (src/lib/payment-capture/parse.ts), where it can be tested.
 */
public class PaymentNotificationService extends NotificationListenerService {

    /** "Rs 1,250", "Rs.500", "PKR 1,250.00", "1,250 PKR", "500 Rs" */
    private static final Pattern MONEY = Pattern.compile(
            "(?i)(\\b(rs\\.?|pkr)\\s?\\d)|(\\d[\\d,]*(\\.\\d+)?\\s?(rs|pkr)\\b)");

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            handle(sbn);
        } catch (RuntimeException ignored) {
            // A malformed notification from another app must never crash ours
        }
    }

    private void handle(StatusBarNotification sbn) {
        if (sbn == null || !CaptureStore.isEnabled(this)) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;

        Notification n = sbn.getNotification();
        if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        Bundle extras = n.extras;
        if (extras == null) return;
        String title = str(extras.getCharSequence(Notification.EXTRA_TITLE));
        CharSequence big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        String text = big != null ? big.toString() : str(extras.getCharSequence(Notification.EXTRA_TEXT));

        if (!MONEY.matcher(title + " " + text).find()) return;

        String id = pkg + "|" + sbn.getPostTime() + "|" + sbn.getId();
        JSONObject item = CaptureStore.add(this, id, pkg, appLabel(pkg), title, text, sbn.getPostTime());
        if (item != null) PaymentNotificationsPlugin.onCaptured(item);
    }

    private String appLabel(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(info).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return pkg;
        }
    }

    private static String str(CharSequence cs) {
        return cs == null ? "" : cs.toString();
    }
}
