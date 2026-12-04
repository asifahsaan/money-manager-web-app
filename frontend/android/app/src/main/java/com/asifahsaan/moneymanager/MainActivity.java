package com.asifahsaan.moneymanager;

import android.os.Bundle;

import com.asifahsaan.moneymanager.capture.PaymentNotificationsPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts
        registerPlugin(PaymentNotificationsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
