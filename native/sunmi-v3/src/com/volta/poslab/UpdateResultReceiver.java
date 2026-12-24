package com.volta.poslab;

import android.content.*;
import org.json.JSONObject;

public final class UpdateResultReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (!PosUpdater.result(context, intent)) return;
        PendingResult pending = goAsync();
        new Thread(() -> {
            try { PosUpdater.sendReport(context, new JSONObject()); }
            catch (Exception ignored) { } finally { pending.finish(); }
        }, "VoltaUpdateResult").start();
    }
}
