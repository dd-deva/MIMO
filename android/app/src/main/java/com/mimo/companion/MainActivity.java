package com.mimo.companion;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MimoAlarmPlugin.class);
        registerPlugin(MimoVoicePlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        MimoAlarmPlugin.Companion.handleLaunchIntent(getIntent());
        MimoAlarmPlugin.Companion.handleReminderLaunchIntent(this, getIntent());
        MimoVoicePlugin.Companion.handleDeepLinkIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        MimoAlarmPlugin.Companion.handleLaunchIntent(intent);
        MimoAlarmPlugin.Companion.handleReminderLaunchIntent(this, intent);
        MimoVoicePlugin.Companion.handleDeepLinkIntent(intent);
    }
}
