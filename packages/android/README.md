# BlackBean for Android

A thin shell that shows the hosted phone web app in a system WebView. Web changes reach it without a new package; only changes to this folder need one. Domestic Android browsers can only pin the web app as a shortcut, which is why the package exists.

The shell handles what a browser did for the installed web app: camera and microphone permission, file and photo picking, the back key, system bar and keyboard space, external links, a load-failure page and reopening the last page.

## Build

Needs JDK 17, Gradle 8.10, and the Android SDK with platform 35 and build-tools 35.0.0 (`ANDROID_HOME`).

```sh
gradle assembleDebug
gradle assembleRelease   # signed when BLACKBEAN_ANDROID_ENV names the signing file
```

The signing file lives outside the repository and holds `KEYSTORE`, `STORE_PASSWORD`, `KEY_ALIAS` and `KEY_PASSWORD`. Every later release must use the same key and the package name `com.jeffreyhubprivate.blackbean`, or installed apps cannot upgrade.

`-PwebUrl=<url>` points a build at another HTTPS copy of the web app. The version follows `packages/desktop/package.json`.
