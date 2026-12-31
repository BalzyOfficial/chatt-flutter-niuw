package app.obrol.chat;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ObrolCallPlugin.class);
        registerPlugin(IkonPlugin.class);
        super.onCreate(savedInstanceState);
    }

    // selama panggilan, WebView tetap dianggap terlihat saat pindah aplikasi
    @Override
    public void onStop() {
        super.onStop();
        if (!ObrolCallPlugin.inCall || getBridge() == null) return;
        WebView web = getBridge().getWebView();
        Runnable stayVisible = () -> {
            if (!ObrolCallPlugin.inCall) return;
            web.dispatchWindowVisibilityChanged(View.VISIBLE);
            web.resumeTimers();
        };
        for (int delay : new int[] {0, 300, 1500}) web.postDelayed(stayVisible, delay);
    }
}
