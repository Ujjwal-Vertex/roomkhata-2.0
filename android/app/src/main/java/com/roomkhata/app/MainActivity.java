package com.roomkhata.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.browser.auth.AuthTabIntent;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    public interface PermissionBatchCallback {
        void onResult(Map<String, Boolean> results);
    }

    public interface AuthTabLaunchCallback {
        void onLaunched();
        void onFailed(String reason);
    }

    public static final String FIREBASE_AUTH_RETURN_SCHEME =
        "com.googleusercontent.apps.622751752458-hfu6g3dcrjb9l6klj8k2t944pnedease";

    private static final List<String> PREFERRED_BROWSER_PACKAGES = Arrays.asList(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.brave.browser",
        "com.microsoft.emmx",
        "com.sec.android.app.sbrowser",
        "com.opera.browser"
    );

    private ActivityResultLauncher<String[]> permissionLauncher;
    private ActivityResultLauncher<Intent> authTabLauncher;
    private PermissionBatchCallback pendingPermissionCallback;
    private boolean lastBarsDark = true;
    private int lastBarsColor = Color.parseColor("#08130F");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        permissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            results -> {
                PermissionBatchCallback cb = pendingPermissionCallback;
                pendingPermissionCallback = null;
                if (cb != null) {
                    cb.onResult(results);
                }
            }
        );

        authTabLauncher = AuthTabIntent.registerActivityResultLauncher(this, this::handleAuthTabResult);

        registerPlugin(RoomKhataPermissionsPlugin.class);
        super.onCreate(savedInstanceState);

        configureEdgeToEdgeInsets();

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebSettings settings = getBridge().getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            try {
                CookieManager cookieManager = CookieManager.getInstance();
                cookieManager.setAcceptCookie(true);
                cookieManager.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
            } catch (Exception ignored) {
                // CookieManager may be unavailable on stripped WebView builds
            }

            // Preserve Capacitor's BridgeWebChromeClient while fast-granting WebView mic/camera
            // whenever the matching Android runtime permission is already granted.
            getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    if (request == null) return;
                    String[] resources = request.getResources();
                    boolean needsAudio = false;
                    boolean needsVideo = false;
                    if (resources != null) {
                        for (String r : resources) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needsAudio = true;
                            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needsVideo = true;
                        }
                    }

                    boolean audioGranted = !needsAudio ||
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED;
                    boolean videoGranted = !needsVideo ||
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            == PackageManager.PERMISSION_GRANTED;

                    if ((needsAudio || needsVideo) && audioGranted && videoGranted) {
                        runOnUiThread(() -> {
                            try {
                                request.grant(resources);
                            } catch (IllegalStateException ignored) {
                                // Request already handled
                            }
                        });
                        return;
                    }

                    super.onPermissionRequest(request);
                }
            });
        }

        handleIncomingAuthIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingAuthIntent(intent);
    }

    private String findAuthTabPackage() {
        try {
            String defaultPkg = CustomTabsClient.getPackageName(this, null, false);
            if (defaultPkg != null && CustomTabsClient.isAuthTabSupported(this, defaultPkg)) {
                return defaultPkg;
            }
            for (String candidate : PREFERRED_BROWSER_PACKAGES) {
                if (CustomTabsClient.isAuthTabSupported(this, candidate)) {
                    return candidate;
                }
            }
        } catch (Exception ignored) {
            // Fall back to Custom Tabs or ACTION_VIEW
        }
        return null;
    }

    public void launchAuthTab(Uri authUri, String redirectScheme, AuthTabLaunchCallback callback) {
        runOnUiThread(() -> {
            if (authUri == null || redirectScheme == null || redirectScheme.isEmpty()) {
                if (callback != null) callback.onFailed("Invalid sign-in URL.");
                return;
            }

            // 1. Prefer Chrome Auth Tab (captures redirect scheme locally and auto-closes)
            String authTabPkg = findAuthTabPackage();
            if (authTabPkg != null && authTabLauncher != null) {
                try {
                    AuthTabIntent authTabIntent = new AuthTabIntent.Builder().build();
                    authTabIntent.intent.setPackage(authTabPkg);
                    authTabIntent.launch(authTabLauncher, authUri, redirectScheme);
                    if (callback != null) callback.onLaunched();
                    return;
                } catch (Exception ignored) {
                    // Fall through to CustomTabsIntent
                }
            }

            // 2. Fallback to standard Chrome Custom Tabs (returns via AndroidManifest intent-filter)
            String customTabsPkg = null;
            try {
                customTabsPkg = CustomTabsClient.getPackageName(this, PREFERRED_BROWSER_PACKAGES, false);
            } catch (Exception ignored) {
                customTabsPkg = null;
            }
            if (customTabsPkg != null) {
                try {
                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                        .setShowTitle(true)
                        .build();
                    customTabsIntent.intent.setPackage(customTabsPkg);
                    customTabsIntent.launchUrl(this, authUri);
                    if (callback != null) callback.onLaunched();
                    return;
                } catch (Exception ignored) {
                    // Fall through to external browser
                }
            }

            // 3. Final fallback: ACTION_VIEW in Chrome or system default browser
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW, authUri);
                viewIntent.setPackage("com.android.chrome");
                viewIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startActivity(viewIntent);
                } catch (ActivityNotFoundException noChrome) {
                    Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, authUri);
                    fallbackIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                    fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(fallbackIntent);
                }
                if (callback != null) callback.onLaunched();
            } catch (Exception e) {
                if (callback != null) callback.onFailed("No browser available for sign-in.");
            }
        });
    }

    private void handleAuthTabResult(AuthTabIntent.AuthResult result) {
        if (result == null) {
            RoomKhataPermissionsPlugin.dispatchNativeAuthCallback("", "", "", "", "cancelled");
            return;
        }
        if (result.resultCode == AuthTabIntent.RESULT_OK && result.resultUri != null) {
            if (!dispatchParsedAuthUri(result.resultUri, null)) {
                RoomKhataPermissionsPlugin.dispatchNativeAuthCallback("", "", "", "", "auth_failed");
            }
            return;
        }
        if (result.resultCode == AuthTabIntent.RESULT_CANCELED) {
            RoomKhataPermissionsPlugin.dispatchNativeAuthCallback("", "", "", "", "cancelled");
            return;
        }
        RoomKhataPermissionsPlugin.dispatchNativeAuthCallback("", "", "", "", "auth_failed");
    }

    private void handleIncomingAuthIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null) return;
        if (!dispatchParsedAuthUri(uri, intent)) {
            return;
        }

        // Clear intent data & extras immediately so credentials/codes cannot be replayed on relaunch
        Intent clean = new Intent(this, MainActivity.class);
        clean.setAction(Intent.ACTION_MAIN);
        setIntent(clean);
    }

    private boolean dispatchParsedAuthUri(Uri uri, Intent sourceIntent) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null) return false;

        if ("roomkhata".equalsIgnoreCase(scheme) && "auth".equalsIgnoreCase(host)) {
            String state = sourceIntent != null ? sourceIntent.getStringExtra("state") : null;
            String idToken = sourceIntent != null ? sourceIntent.getStringExtra("idToken") : null;
            String accessToken = sourceIntent != null ? sourceIntent.getStringExtra("accessToken") : null;
            String error = sourceIntent != null ? sourceIntent.getStringExtra("error") : null;

            // Fallback to URL fragment (#state=...&idToken=...) when launched via custom scheme
            String fragment = uri.getFragment();
            if (fragment != null && !fragment.isEmpty()) {
                String[] pairs = fragment.split("&");
                for (String pair : pairs) {
                    int eq = pair.indexOf('=');
                    if (eq <= 0) continue;
                    String k = Uri.decode(pair.substring(0, eq));
                    String v = Uri.decode(pair.substring(eq + 1));
                    if ("state".equals(k) && (state == null || state.isEmpty())) state = v;
                    else if ("idToken".equals(k) && (idToken == null || idToken.isEmpty())) idToken = v;
                    else if ("accessToken".equals(k) && (accessToken == null || accessToken.isEmpty())) accessToken = v;
                    else if ("error".equals(k) && (error == null || error.isEmpty())) error = v;
                }
            }

            RoomKhataPermissionsPlugin.dispatchNativeAuthCallback(
                state != null ? state : "",
                idToken != null ? idToken : "",
                accessToken != null ? accessToken : "",
                "",
                error != null ? error : ""
            );
            return true;
        }

        if (FIREBASE_AUTH_RETURN_SCHEME.equalsIgnoreCase(scheme) && "firebaseauth".equalsIgnoreCase(host)) {
            String eventId = null;
            String authResponseUrl = null;
            String firebaseError = null;

            String deepLinkId = uri.getQueryParameter("deep_link_id");
            if (deepLinkId != null && !deepLinkId.isEmpty()) {
                try {
                    Uri inner = Uri.parse(deepLinkId);
                    eventId = inner.getQueryParameter("eventId");
                    authResponseUrl = inner.getQueryParameter("link");
                    firebaseError = inner.getQueryParameter("firebaseError");
                } catch (Exception ignored) {
                    // Fall back to outer query parameters below
                }
            }

            if (eventId == null || eventId.isEmpty()) {
                eventId = uri.getQueryParameter("eventId");
            }
            if (authResponseUrl == null || authResponseUrl.isEmpty()) {
                authResponseUrl = uri.getQueryParameter("link");
            }
            if (firebaseError == null || firebaseError.isEmpty()) {
                firebaseError = uri.getQueryParameter("firebaseError");
            }

            String error = "";
            if (firebaseError != null && !firebaseError.isEmpty()) {
                String lower = firebaseError.toLowerCase(Locale.US);
                if (lower.contains("cancel") || lower.contains("closed") || lower.contains("access_denied")) {
                    error = "cancelled";
                } else {
                    error = "auth_failed";
                }
            }

            RoomKhataPermissionsPlugin.dispatchNativeAuthCallback(
                eventId != null ? eventId : "",
                "",
                "",
                authResponseUrl != null ? authResponseUrl : "",
                error
            );
            return true;
        }

        return false;
    }

    private void configureEdgeToEdgeInsets() {
        Window window = getWindow();
        if (window == null) return;

        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(lastBarsColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                Insets sys = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottom = Math.max(sys.bottom, ime.bottom);
                v.setPadding(sys.left, sys.top, sys.right, bottom);

                // Return zeroed insets instead of CONSUMED so Chromium keeps recalculating
                // across rotation, nav-bar mode changes, and IME toggles.
                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                        Insets.of(0, 0, 0, 0)
                    )
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, 0))
                    .build();
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }

        applySystemBars(lastBarsDark, null);
    }

    @SuppressWarnings("deprecation")
    public void applySystemBars(boolean isDark, String colorHex) {
        runOnUiThread(() -> {
            lastBarsDark = isDark;
            if (colorHex != null && !colorHex.trim().isEmpty()) {
                try {
                    lastBarsColor = Color.parseColor(colorHex.trim());
                } catch (IllegalArgumentException ignored) {
                    // Keep previous valid color
                }
            }

            Window window = getWindow();
            if (window == null) return;

            View decorView = window.getDecorView();
            decorView.setBackgroundColor(lastBarsColor);
            View contentRoot = findViewById(android.R.id.content);
            if (contentRoot != null) {
                contentRoot.setBackgroundColor(lastBarsColor);
            }

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                window.setNavigationBarColor(isDark ? Color.TRANSPARENT : Color.parseColor("#66000000"));
            }

            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!isDark);
                controller.setAppearanceLightNavigationBars(!isDark);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            ViewCompat.requestApplyInsets(contentRoot);
        }
        applySystemBars(lastBarsDark, null);
    }

    public void launchPermissionRequest(String[] permissions, PermissionBatchCallback callback) {
        runOnUiThread(() -> {
            if (permissions == null || permissions.length == 0 || permissionLauncher == null) {
                if (callback != null) {
                    callback.onResult(Collections.emptyMap());
                }
                return;
            }
            pendingPermissionCallback = callback;
            permissionLauncher.launch(permissions);
        });
    }
}
