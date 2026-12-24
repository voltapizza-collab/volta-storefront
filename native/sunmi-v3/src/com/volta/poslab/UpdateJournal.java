package com.volta.poslab;

import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;

/** Persist the attempt before commit. The installer callback, app replacement
 * receiver and periodic check share this lock, including across activity recreation. */
final class UpdateJournal {
    static final Object LOCK = new Object();
    private final SharedPreferences p;
    UpdateJournal(SharedPreferences prefs) { p = prefs; }

    int attempts() { return p.getInt("installAttempts", 0); }
    long retryAt() { return p.getLong("installRetryAt", 0); }
    String firstError() { return p.getString("firstInstallError", ""); }
    boolean blocked(String sha) { return !sha.isEmpty() && sha.equals(p.getString("blockedSha", "")); }
    boolean installing() { return "installing".equals(p.getString("state", "")); }
    int session() { return p.getInt("sessionId", -1); }

    private static void write(SharedPreferences.Editor edit) {
        if (!edit.commit()) throw new IllegalStateException("update_state_not_saved");
    }
    private static SharedPreferences.Editor clearAttempts(SharedPreferences.Editor edit) {
        return edit.remove("sessionId").remove("installAttempts").remove("installRetryAt")
            .remove("firstInstallError").remove("firstInstallAt");
    }
    void select(String sha, long version) {
        if (!sha.equals(p.getString("targetSha", ""))) {
            write(clearAttempts(p.edit()).putString("targetSha", sha).putLong("targetVersion", version));
        }
    }
    boolean canStart(String sha, long now, UpdateRecovery.Session sessions) {
        return sha.equals(p.getString("targetSha", "")) && !installing() &&
            UpdateRecovery.canStart(attempts(), retryAt(), now, blocked(sha), sessions);
    }
    void begin(int id, long now) {
        write(p.edit().putInt("sessionId", id).putInt("installAttempts", attempts() + 1)
            .remove("installRetryAt").putString("state", "installing").putString("error", "").putLong("stateAt", now));
    }
    void beforeCommitExpired(long previousRetry, long now) {
        // Android has not received commit. Do not spend one of the two retries.
        write(p.edit().remove("sessionId").putInt("installAttempts", attempts() - 1)
            .putLong("installRetryAt", previousRetry).putString("state", "waiting_safe")
            .putString("error", "maintenance_expired").putLong("stateAt", now));
    }
    private void failure(String state, String error, long now, long retry, boolean keepSession) {
        SharedPreferences.Editor edit = p.edit().putString("state", state).putString("error", error)
            .putLong("stateAt", now).putLong("installRetryAt", retry);
        if (!keepSession) edit.remove("sessionId");
        if (firstError().isEmpty()) edit.putString("firstInstallError", error).putLong("firstInstallAt", now);
        if (retry == 0) edit.putString("blockedSha", p.getString("targetSha", ""));
        write(edit);
    }
    void review(String error, long now) {
        // Keep the ID to accept a late success, never to authorize another commit.
        failure("failed", error, now, 0, true);
    }
    void installed(long now) {
        String state = "healthy".equals(p.getString("state", "")) ? "healthy" : "installed";
        write(clearAttempts(p.edit()).remove("blockedSha").remove("approvedSha").remove("approvedStore")
            .remove("scheduledAt").remove("authorizedUntil").remove("decision").putString("state", state)
            .putString("error", "").putLong("stateAt", now));
    }
    boolean result(int id, int status, long now) {
        if (id < 0 || id != session()) return false;
        if (status == PackageInstaller.STATUS_SUCCESS) {
            installed(now);
        } else {
            if (!installing()) return false;
            boolean confirmation = status == PackageInstaller.STATUS_PENDING_USER_ACTION;
            failure(confirmation ? "confirmation_required" : "failed", "installer_status_" + status, now,
                UpdateRecovery.retryAt(status, attempts(), now), false);
        }
        return true;
    }
}
