package com.jeffreyhubprivate.blackbean;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int MEDIA_PERMISSION = 1;
    private static final int CHOOSER_PERMISSION = 2;
    private static final int CHOOSER = 3;
    private static final String LAST_URL = "lastUrl";

    // Mirrors the page's theme color onto the system bar areas, as an installed web app does.
    private static final String WATCH_THEME =
            "(function(){if(window.__blackbeanTheme)return;window.__blackbeanTheme=1;"
                    + "var send=function(){var m=document.querySelector('meta[name=\"theme-color\"]');"
                    + "if(m)blackbeanShell.theme(m.content)};"
                    + "new MutationObserver(send).observe(document.head,{subtree:true,attributes:true,"
                    + "attributeFilter:['content']});send()})()";

    private final Uri home = Uri.parse(BuildConfig.WEB_URL);
    private FrameLayout root;
    private WebView web;
    private View offline;
    private PermissionRequest media;
    private ValueCallback<Uri[]> files;
    private WebChromeClient.FileChooserParams chooserParams;
    private Uri photo;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        offline = offlineView();
        root.addView(offline);
        setContentView(root);
        fitSystemBars();
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        paint(night ? Color.rgb(8, 8, 8) : Color.rgb(250, 250, 250));

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setUserAgentString(settings.getUserAgentString() + " BlackBeanShell/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Shell(), "blackbeanShell");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());

        if (state != null && web.restoreState(state) != null) return;
        web.loadUrl(getPreferences(MODE_PRIVATE).getString(LAST_URL, BuildConfig.WEB_URL));
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        // A crashed WebView is already destroyed; the next activity reopens the last page instead.
        if (web.getParent() != null) web.saveState(state);
    }

    @Override
    protected void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        moveTaskToBack(true);
    }

    private void fitSystemBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @SuppressWarnings("deprecation")
    private void paint(int color) {
        root.setBackgroundColor(color);
        web.setBackgroundColor(color);
        offline.setBackgroundColor(color);
        boolean light = Color.luminance(color) > 0.5f;
        ((TextView) offline.findViewById(android.R.id.message)).setTextColor(light ? Color.BLACK : Color.WHITE);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getDecorView().getWindowInsetsController().setSystemBarsAppearance(light ? mask : 0, mask);
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(
                light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
    }

    private View offlineView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setClickable(true);
        TextView text = new TextView(this);
        text.setId(android.R.id.message);
        text.setText(R.string.offline);
        text.setGravity(Gravity.CENTER);
        text.setPadding(48, 48, 48, 48);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> {
            offline.setVisibility(View.GONE);
            web.reload();
        });
        layout.addView(text);
        layout.addView(retry, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        layout.setVisibility(View.GONE);
        return layout;
    }

    private boolean ours(Uri url) {
        return home.getScheme().equals(url.getScheme()) && home.getAuthority().equals(url.getAuthority());
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static String permissionFor(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }

    private void answerMedia() {
        if (media == null) return;
        List<String> allowed = new ArrayList<>();
        for (String resource : media.getResources()) {
            String permission = permissionFor(resource);
            if (permission != null && granted(permission)) allowed.add(resource);
        }
        if (allowed.isEmpty()) media.deny();
        else media.grant(allowed.toArray(new String[0]));
        media = null;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code == MEDIA_PERMISSION) answerMedia();
        if (code == CHOOSER_PERMISSION) openChooser();
    }

    private static boolean wantsImages(WebChromeClient.FileChooserParams params) {
        String accept = String.join(",", params.getAcceptTypes());
        return accept.isEmpty() || accept.contains("image");
    }

    private static boolean onlyImages(WebChromeClient.FileChooserParams params) {
        for (String type : params.getAcceptTypes()) {
            if (!type.startsWith("image/")) return false;
        }
        return params.getAcceptTypes().length > 0;
    }

    private void openChooser() {
        if (files == null) return;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(onlyImages(chooserParams) ? "image/*" : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        chooserParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        Intent chooser = Intent.createChooser(pick, null);
        // Saving a capture without a storage permission needs scoped storage.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && wantsImages(chooserParams)
                && granted(Manifest.permission.CAMERA)) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            photo = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (photo != null) {
                Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                        .putExtra(MediaStore.EXTRA_OUTPUT, photo)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                capture.setClipData(ClipData.newRawUri(null, photo));
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {capture});
            }
        }
        try {
            startActivityForResult(chooser, CHOOSER);
        } catch (ActivityNotFoundException error) {
            finishChooser(null);
        }
    }

    private void finishChooser(Uri[] selected) {
        if (files != null) files.onReceiveValue(selected);
        files = null;
    }

    private boolean captured() {
        try (var stream = getContentResolver().openInputStream(photo)) {
            return stream != null && stream.read() != -1;
        } catch (Exception error) {
            return false;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != CHOOSER) return;
        List<Uri> selected = new ArrayList<>();
        if (result == RESULT_OK && data != null && data.getClipData() != null) {
            for (int index = 0; index < data.getClipData().getItemCount(); index++) {
                selected.add(data.getClipData().getItemAt(index).getUri());
            }
        }
        if (result == RESULT_OK && selected.isEmpty() && data != null && data.getData() != null) {
            selected.add(data.getData());
        }
        if (photo != null) {
            if (result == RESULT_OK && selected.isEmpty() && captured()) selected.add(photo);
            else if (!selected.contains(photo) && !captured()) getContentResolver().delete(photo, null, null);
            photo = null;
        }
        finishChooser(selected.isEmpty() ? null : selected.toArray(new Uri[0]));
    }

    private final class Shell {
        @JavascriptInterface
        public void theme(String color) {
            runOnUiThread(() -> {
                try {
                    paint(Color.parseColor(color));
                } catch (IllegalArgumentException ignored) {
                    // A color Android cannot read keeps the previous one.
                }
            });
        }
    }

    private final class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!request.isForMainFrame() || ours(url)) return false;
            String scheme = url.getScheme();
            if (!"https".equals(scheme) && !"http".equals(scheme) && !"mailto".equals(scheme)) return true;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException ignored) {
                // No app can open it; the page stays.
            }
            return true;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
            Uri page = Uri.parse(url);
            // Pairing and token links are one-time and must not be reopened on the next launch.
            if (!ours(page) || (page.getQuery() != null && page.getQuery().contains("auth_token"))) return;
            SharedPreferences.Editor editor = getPreferences(MODE_PRIVATE).edit();
            editor.putString(LAST_URL, page.buildUpon().fragment(null).build().toString()).apply();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(WATCH_THEME, null);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(web);
            web.destroy();
            recreate();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!ours(request.getOrigin())) {
                request.deny();
                return;
            }
            if (media != null) media.deny();
            media = request;
            List<String> missing = new ArrayList<>();
            for (String resource : request.getResources()) {
                String permission = permissionFor(resource);
                if (permission != null && !granted(permission)) missing.add(permission);
            }
            if (missing.isEmpty()) answerMedia();
            else requestPermissions(missing.toArray(new String[0]), MEDIA_PERMISSION);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (media == request) media = null;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            finishChooser(null);
            files = callback;
            chooserParams = params;
            if (wantsImages(params) && !granted(Manifest.permission.CAMERA)) {
                requestPermissions(new String[] {Manifest.permission.CAMERA}, CHOOSER_PERMISSION);
                return true;
            }
            openChooser();
            return true;
        }
    }
}
