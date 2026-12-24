package com.volta.poslab;

/** Pure decisions. Only Android's terminal STATUS_FAILURE_TIMEOUT (8) can
 * schedule another install. A local timer is never proof of failure. */
public final class UpdateRecovery {
    private UpdateRecovery() {}
    public static final long INSPECT_AFTER = 180_000L;
    public static final long REVIEW_AFTER = 600_000L;
    public static final int MAX_ATTEMPTS = 3;
    public enum Session { PRESENT, ABSENT, UNKNOWN }
    public enum Outcome { INSTALLED, WAIT, REVIEW }
    public static Outcome inspect(long installed, long target, long elapsed, Session session) {
        if (target > 0 && installed >= target) return Outcome.INSTALLED;
        if (elapsed < 0 || elapsed >= REVIEW_AFTER) return Outcome.REVIEW;
        if (elapsed < INSPECT_AFTER || session != Session.ABSENT) return Outcome.WAIT;
        return Outcome.REVIEW;
    }
    public static long retryAt(int androidStatus, int attempts, long now) {
        if (androidStatus != 8 || attempts < 1 || attempts >= MAX_ATTEMPTS) return 0;
        return now + (attempts == 1 ? 60_000L : 180_000L);
    }
    public static boolean canStart(int attempts, long retryAt, long now, boolean blocked, Session sessions) {
        return !blocked && sessions == Session.ABSENT && attempts >= 0 && attempts < MAX_ATTEMPTS &&
            (attempts == 0 || (retryAt > 0 && retryAt <= now));
    }
    public static boolean unsafePackage(String code) {
        return "update_hash_mismatch".equals(code) || "update_signer_mismatch".equals(code)
            || "update_package_mismatch".equals(code) || "invalid_target_size".equals(code);
    }
}
