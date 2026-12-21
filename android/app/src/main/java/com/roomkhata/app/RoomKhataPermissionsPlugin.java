package com.roomkhata.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "RoomKhataPermissions")
public class RoomKhataPermissionsPlugin extends Plugin {
    private static final String PREFS_NAME = "rk_runtime_perm_prefs";
    private static final Set<String> SPOTIFY_ALLOWED_HOSTS = new HashSet<>(
        Arrays.asList("open.spotify.com", "play.spotify.com", "spotify.link", "spoti.fi")
    );
    private static final int MAX_SPOTIFY_REDIRECTS = 5;
    private static final int MAX_SPOTIFY_BODY_BYTES = 1_500_000;
    private static final ExecutorService NETWORK_EXECUTOR = Executors.newSingleThreadExecutor();

    private static final String FIREBASE_AUTH_HOST = "ai-studio-applet-webapp-9e665.firebaseapp.com";
    private static final String FIREBASE_AUTH_PATH = "/__/auth/handler";
    private static final Object AUTH_LOCK = new Object();
    private static WeakReference<RoomKhataPermissionsPlugin> activeInstance = new WeakReference<>(null);
    private static JSObject pendingAuthCallback = null;
    private static long authEventSeq = 0;

    @Override
    public void load() {
        super.load();
        synchronized (AUTH_LOCK) {
            activeInstance = new WeakReference<>(this);
        }
    }

    public static void dispatchNativeAuthCallback(
        String state,
        String idToken,
        String accessToken,
        String authResponseUrl,
        String error
    ) {
        JSObject payload = new JSObject();
        payload.put("state", state != null ? state : "");
        payload.put("idToken", idToken != null ? idToken : "");
        payload.put("accessToken", accessToken != null ? accessToken : "");
        payload.put("authResponseUrl", authResponseUrl != null ? authResponseUrl : "");
        payload.put("error", error != null ? error : "");

        RoomKhataPermissionsPlugin plugin;
        synchronized (AUTH_LOCK) {
            authEventSeq += 1;
            payload.put("seq", authEventSeq);
            pendingAuthCallback = payload;
            plugin = activeInstance.get();
        }
        if (plugin != null) {
            plugin.notifyListeners("nativeAuthCallback", payload, true);
        }
    }

    @PluginMethod
    public void consumePendingAuthCallback(PluginCall call) {
        JSObject payload;
        synchronized (AUTH_LOCK) {
            payload = pendingAuthCallback;
            pendingAuthCallback = null;
        }
        if (payload == null) {
            call.resolve(new JSObject());
        } else {
            call.resolve(payload);
        }
    }

    private String getSingleState(Activity activity, Context ctx, SharedPreferences prefs, String permission) {
        if (ContextCompat.checkSelfPermission(ctx, permission) == PackageManager.PERMISSION_GRANTED) {
            return "granted";
        }
        if (activity != null && ActivityCompat.shouldShowRequestPermissionRationale(activity, permission)) {
            return "denied";
        }
        if (prefs.getBoolean("asked_" + permission, false)) {
            return "permanently_denied";
        }
        return "prompt";
    }

    private String combineStates(String first, String second) {
        if ("granted".equals(first) && "granted".equals(second)) return "granted";
        if ("permanently_denied".equals(first) || "permanently_denied".equals(second)) return "permanently_denied";
        if ("denied".equals(first) || "denied".equals(second)) return "denied";
        return "prompt";
    }

    private JSObject buildStatusObject() {
        Activity activity = getActivity();
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        String mic = getSingleState(activity, ctx, prefs, Manifest.permission.RECORD_AUDIO);
        String cam = getSingleState(activity, ctx, prefs, Manifest.permission.CAMERA);

        String media;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            String img = getSingleState(activity, ctx, prefs, Manifest.permission.READ_MEDIA_IMAGES);
            String aud = getSingleState(activity, ctx, prefs, Manifest.permission.READ_MEDIA_AUDIO);
            media = combineStates(img, aud);
        } else {
            media = getSingleState(activity, ctx, prefs, Manifest.permission.READ_EXTERNAL_STORAGE);
        }

        String notifications;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifications = getSingleState(activity, ctx, prefs, Manifest.permission.POST_NOTIFICATIONS);
        } else {
            notifications = NotificationManagerCompat.from(ctx).areNotificationsEnabled() ? "granted" : "denied";
        }

        JSObject out = new JSObject();
        out.put("microphone", mic);
        out.put("camera", cam);
        out.put("media", media);
        out.put("notifications", notifications);
        return out;
    }

    private void addIfNotGranted(Context ctx, List<String> list, String permission) {
        if (ContextCompat.checkSelfPermission(ctx, permission) != PackageManager.PERMISSION_GRANTED) {
            list.add(permission);
        }
    }

    @PluginMethod
    public void checkAll(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestAll(PluginCall call) {
        Activity activity = getActivity();
        Context ctx = getContext();
        if (!(activity instanceof MainActivity)) {
            call.resolve(buildStatusObject());
            return;
        }

        String only = call.getString("only", "");
        if (only == null) only = "";
        boolean askAll = only.isEmpty();

        List<String> needed = new ArrayList<>();
        if (askAll || "microphone".equals(only)) {
            addIfNotGranted(ctx, needed, Manifest.permission.RECORD_AUDIO);
        }
        if (askAll || "camera".equals(only)) {
            addIfNotGranted(ctx, needed, Manifest.permission.CAMERA);
        }
        if (askAll || "media".equals(only)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                addIfNotGranted(ctx, needed, Manifest.permission.READ_MEDIA_IMAGES);
                addIfNotGranted(ctx, needed, Manifest.permission.READ_MEDIA_AUDIO);
            } else {
                addIfNotGranted(ctx, needed, Manifest.permission.READ_EXTERNAL_STORAGE);
            }
        }
        if (askAll || "notifications".equals(only)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                addIfNotGranted(ctx, needed, Manifest.permission.POST_NOTIFICATIONS);
            }
        }

        if (needed.isEmpty()) {
            call.resolve(buildStatusObject());
            return;
        }

        SharedPreferences.Editor editor = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        for (String perm : needed) {
            editor.putBoolean("asked_" + perm, true);
        }
        editor.apply();

        MainActivity mainActivity = (MainActivity) activity;
        mainActivity.launchPermissionRequest(needed.toArray(new String[0]), results -> call.resolve(buildStatusObject()));
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Activity activity = getActivity();
            Context ctx = getContext();
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            Uri uri = Uri.fromParts("package", ctx.getPackageName(), null);
            intent.setData(uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (activity != null) {
                activity.startActivity(intent);
            } else {
                ctx.startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open Android app settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("Missing URL.");
            return;
        }
        Uri uri;
        try {
            uri = Uri.parse(rawUrl.trim());
        } catch (Exception e) {
            call.reject("Invalid URL.");
            return;
        }
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        boolean allowed = "https".equals(scheme) ||
            ("http".equals(scheme) && ("localhost".equals(host) || "127.0.0.1".equals(host)));
        if (!allowed || host.isEmpty()) {
            call.reject("Only HTTPS links can be opened externally.");
            return;
        }

        Activity activity = getActivity();
        Context ctx = getContext();
        Runnable launcher = () -> {
            try {
                Intent chromeIntent = new Intent(Intent.ACTION_VIEW, uri);
                chromeIntent.setPackage("com.android.chrome");
                chromeIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                chromeIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    if (activity != null) {
                        activity.startActivity(chromeIntent);
                    } else {
                        ctx.startActivity(chromeIntent);
                    }
                } catch (ActivityNotFoundException noChrome) {
                    Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, uri);
                    fallbackIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                    fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (activity != null) {
                        activity.startActivity(fallbackIntent);
                    } else {
                        ctx.startActivity(fallbackIntent);
                    }
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not open browser: " + e.getMessage());
            }
        };

        if (activity != null) {
            activity.runOnUiThread(launcher);
        } else {
            launcher.run();
        }
    }

    @PluginMethod
    public void openAuthTab(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String redirectScheme = call.getString("redirectScheme", "");
        if (rawUrl == null || rawUrl.trim().isEmpty() || redirectScheme == null || redirectScheme.trim().isEmpty()) {
            call.reject("Missing sign-in parameters.");
            return;
        }
        Uri uri;
        try {
            uri = Uri.parse(rawUrl.trim());
        } catch (Exception e) {
            call.reject("Invalid sign-in URL.");
            return;
        }

        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        String path = uri.getPath() != null ? uri.getPath() : "";
        String userInfo = uri.getUserInfo();
        int port = uri.getPort();

        boolean validHandler = "https".equals(scheme) &&
            FIREBASE_AUTH_HOST.equals(host) &&
            FIREBASE_AUTH_PATH.equals(path) &&
            (userInfo == null || userInfo.isEmpty()) &&
            port == -1;
        if (!validHandler) {
            call.reject("Only the official Firebase sign-in handler is permitted.");
            return;
        }

        String cleanRedirect = redirectScheme.trim();
        boolean validRedirect = MainActivity.FIREBASE_AUTH_RETURN_SCHEME.equals(cleanRedirect) ||
            "roomkhata".equals(cleanRedirect);
        if (!validRedirect) {
            call.reject("Unsupported sign-in return scheme.");
            return;
        }

        Activity activity = getActivity();
        if (!(activity instanceof MainActivity)) {
            call.reject("Activity unavailable for sign-in.");
            return;
        }

        synchronized (AUTH_LOCK) {
            pendingAuthCallback = null;
        }

        ((MainActivity) activity).launchAuthTab(
            uri,
            cleanRedirect,
            new MainActivity.AuthTabLaunchCallback() {
                @Override
                public void onLaunched() {
                    call.resolve();
                }

                @Override
                public void onFailed(String reason) {
                    call.reject(reason != null ? reason : "Could not open sign-in tab.");
                }
            }
        );
    }

    private boolean isAllowedSpotifyUrl(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
            String userInfo = uri.getUserInfo();
            return "https".equals(scheme) &&
                (userInfo == null || userInfo.isEmpty()) &&
                SPOTIFY_ALLOWED_HOSTS.contains(host);
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void fetchSpotifyPage(PluginCall call) {
        String initialUrl = call.getString("url", "");
        if (initialUrl == null || !isAllowedSpotifyUrl(initialUrl.trim())) {
            call.reject("Only public Spotify HTTPS links are supported.");
            return;
        }
        final String startUrl = initialUrl.trim();
        NETWORK_EXECUTOR.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = startUrl;
                int status = 0;
                for (int hop = 0; hop <= MAX_SPOTIFY_REDIRECTS; hop++) {
                    if (!isAllowedSpotifyUrl(currentUrl)) {
                        call.reject("Redirect blocked outside Spotify domains.");
                        return;
                    }
                    if (conn != null) conn.disconnect();
                    URL parsed = new URL(currentUrl);
                    conn = (HttpURLConnection) parsed.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(8000);
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty(
                        "User-Agent",
                        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
                    );
                    conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
                    status = conn.getResponseCode();

                    if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                        String loc = conn.getHeaderField("Location");
                        if (loc == null || loc.trim().isEmpty()) {
                            break;
                        }
                        URL nextUrl = new URL(parsed, loc.trim());
                        currentUrl = nextUrl.toString();
                        continue;
                    }
                    break;
                }

                InputStream stream = (status >= 200 && status < 400)
                    ? conn.getInputStream()
                    : conn.getErrorStream();
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                if (stream != null) {
                    byte[] buf = new byte[8192];
                    int total = 0;
                    int read;
                    while ((read = stream.read(buf)) != -1) {
                        int remaining = MAX_SPOTIFY_BODY_BYTES - total;
                        if (remaining <= 0) break;
                        baos.write(buf, 0, Math.min(read, remaining));
                        total += Math.min(read, remaining);
                    }
                    stream.close();
                }

                JSObject res = new JSObject();
                res.put("status", status);
                res.put("finalUrl", currentUrl);
                res.put("body", baos.toString(StandardCharsets.UTF_8.name()));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Could not load Spotify page: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void setSystemBars(PluginCall call) {
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", true));
            String color = call.getString("color", isDark ? "#08130F" : "#EFF9F4");
            ((MainActivity) activity).applySystemBars(isDark, color);
        }
        call.resolve();
    }
}
