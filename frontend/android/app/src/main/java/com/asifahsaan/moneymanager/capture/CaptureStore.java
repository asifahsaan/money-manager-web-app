package com.asifahsaan.moneymanager.capture;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * On-device queue of payment notifications waiting for the user to review.
 * Nothing here leaves the phone; the web app reads the queue, the user saves
 * or dismisses each item, and the app removes it.
 */
final class CaptureStore {
    private static final String PREFS = "mm_payment_capture";
    private static final String KEY_ITEMS = "items";
    private static final String KEY_ENABLED = "enabled";
    private static final int MAX_ITEMS = 200;
    /** The same notification is often re-posted when it updates; ignore repeats this close together. */
    private static final long REPEAT_WINDOW_MS = 10 * 60 * 1000;

    private CaptureStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean isEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_ENABLED, true);
    }

    static void setEnabled(Context ctx, boolean enabled) {
        prefs(ctx).edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

    static synchronized JSONArray list(Context ctx) {
        try {
            return new JSONArray(prefs(ctx).getString(KEY_ITEMS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Returns the stored item, or null when it repeats one already queued. */
    static synchronized JSONObject add(Context ctx, String id, String pkg, String app,
                                       String title, String text, long postedAt) {
        JSONArray items = list(ctx);
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            boolean sameContent = pkg.equals(it.optString("pkg"))
                    && title.equals(it.optString("title"))
                    && text.equals(it.optString("text"));
            if (sameContent && Math.abs(postedAt - it.optLong("postedAt")) < REPEAT_WINDOW_MS) {
                return null;
            }
        }

        JSONObject item = new JSONObject();
        try {
            item.put("id", id);
            item.put("pkg", pkg);
            item.put("app", app);
            item.put("title", title);
            item.put("text", text);
            item.put("postedAt", postedAt);
        } catch (JSONException e) {
            return null;
        }

        JSONArray next = new JSONArray();
        // Keep the newest MAX_ITEMS: drop the oldest when full
        int start = Math.max(0, items.length() - (MAX_ITEMS - 1));
        for (int i = start; i < items.length(); i++) {
            next.put(items.opt(i));
        }
        next.put(item);
        save(ctx, next);
        return item;
    }

    static synchronized void remove(Context ctx, Set<String> ids) {
        JSONArray items = list(ctx);
        JSONArray next = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            if (it != null && !ids.contains(it.optString("id"))) next.put(it);
        }
        save(ctx, next);
    }

    static synchronized void clear(Context ctx) {
        save(ctx, new JSONArray());
    }

    private static void save(Context ctx, JSONArray items) {
        prefs(ctx).edit().putString(KEY_ITEMS, items.toString()).apply();
    }

    static Set<String> toSet(org.json.JSONArray arr) {
        Set<String> out = new HashSet<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            String s = arr.optString(i, null);
            if (s != null) out.add(s);
        }
        return out;
    }
}
