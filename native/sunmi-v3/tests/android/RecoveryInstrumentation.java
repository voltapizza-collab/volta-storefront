package com.volta.poslab;

import android.app.Instrumentation;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import static com.volta.poslab.UpdateRecovery.Session.*;
import static com.volta.poslab.UpdateRecovery.Outcome.*;

/** Self-targeted offline test APK. Never package this class in Volta POS. */
public class RecoveryInstrumentation extends Instrumentation {
    private int checks;
    private void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
        checks++;
    }
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        Bundle result = new Bundle();
        try {
            SharedPreferences p = getTargetContext().getSharedPreferences("journal", Context.MODE_PRIVATE);
            if ("restart".equals(args.getString("phase"))) {
                UpdateJournal resumed = new UpdateJournal(p);
                check(resumed.attempts() == 1 && resumed.retryAt() == 61000, "lost retry on process death");
                check(!resumed.canStart("a",60999,ABSENT), "early retry");
                check(!resumed.canStart("a",61000,PRESENT), "duplicate start");
                check(!resumed.canStart("a",61000,UNKNOWN), "no session information");
                check(resumed.canStart("a",61000,ABSENT), "valid first retry");
                resumed.begin(102,61000);
                check(!resumed.result(101,0,62000) && resumed.installing(), "late old success");
                check(!resumed.result(101,3,62000) && resumed.installing(), "late old cancellation");
                check(resumed.result(102,8,63000) && resumed.retryAt()==243000, "second retry");
                check(!resumed.canStart("a",242999,ABSENT) && resumed.canStart("a",243000,ABSENT), "second retry boundary");
                resumed.begin(103,243000);
                check(resumed.result(103,8,244000) && resumed.blocked("a"), "attempt cap");
                check(!resumed.canStart("a",9999999,ABSENT) && resumed.retryAt()==0, "no fourth attempt");
                p.edit().putString("error","authorization_expired").commit();
                check("installer_status_8".equals(resumed.firstError()) && p.getLong("firstInstallAt",0)==1000, "lost first error");
                resumed.select("b",35);
                check(resumed.canStart("b",244100,ABSENT) && resumed.firstError().isEmpty(), "new package");
                for (int status : new int[]{-1,1,2,3,4,5,6,7,9,123}) {
                    String sha="pkg"+status;
                    resumed.select(sha,36); resumed.begin(200,1000);
                    check(resumed.result(200,status,2000) && resumed.blocked(sha) && resumed.retryAt()==0, "unsafe retry "+status);
                    check(!resumed.result(200,3,3000) && resumed.firstError().equals("installer_status_"+status), "overwritten result");
                }
                resumed.select("slow",37); resumed.begin(301,100);
                resumed.review("installation_timeout",600100);
                check(!resumed.result(301,3,600200) && resumed.blocked("slow"), "ambiguous abort");
                check(resumed.result(301,0,600500) && !resumed.blocked("slow") && resumed.attempts()==0, "late success");
                check(!resumed.result(301,8,601000), "failure after successful replacement");
            } else {
                p.edit().clear().commit();
                check(UpdateRecovery.inspect(32,33,189370,PRESENT)==WAIT, "003 slow session");
                check(UpdateRecovery.inspect(32,33,189370,UNKNOWN)==WAIT, "unknown session");
                check(UpdateRecovery.inspect(32,33,189370,ABSENT)==REVIEW, "lost result");
                check(UpdateRecovery.inspect(32,33,599999,PRESENT)==WAIT, "premature escalation");
                check(UpdateRecovery.inspect(32,33,600000,PRESENT)==REVIEW, "bounded maintenance");
                check(UpdateRecovery.inspect(33,33,600010,ABSENT)==INSTALLED, "lost callback");
                check(UpdateRecovery.unsafePackage("update_hash_mismatch") && UpdateRecovery.unsafePackage("update_signer_mismatch"), "integrity");
                UpdateJournal j = new UpdateJournal(p);
                j.select("a",34);
                check(j.canStart("a",0,ABSENT), "first attempt");
                j.begin(100,50);
                j.beforeCommitExpired(0,80);
                check(j.attempts()==0 && j.canStart("a",90,ABSENT), "expired permit before commit");
                j.begin(101,100);
                check(!j.canStart("a",999999,ABSENT), "parallel commit");
                check(j.result(101,8,1000) && j.retryAt()==61000 && !j.blocked("a"), "first timeout");
            }
            result.putString("result","PASS "+checks);
            finish(-1,result);
        } catch(Throwable t) {
            result.putString("error", t.toString());
            finish(0,result);
        }
    }
}
