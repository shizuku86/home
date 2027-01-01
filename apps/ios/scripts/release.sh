#!/bin/sh
# Signs the app and sends it to App Store Connect for TestFlight
# (docs/ios-app-design.md 9). Run by the release job of ios.yml after
# `xcodegen generate`, with the App Store Connect API key in
# APP_STORE_CONNECT_KEY (the .p8), APP_STORE_CONNECT_KEY_ID and
# APP_STORE_CONNECT_ISSUER_ID, and the build's number in BUILD_NUMBER.
# Xcode signs with the key: no certificate is kept or made here.
set -eu

: "${APP_STORE_CONNECT_KEY:?}" "${APP_STORE_CONNECT_KEY_ID:?}"
: "${APP_STORE_CONNECT_ISSUER_ID:?}" "${BUILD_NUMBER:?}"

work="${RUNNER_TEMP:-$(mktemp -d)}/ios-release"
rm -rf "$work"
mkdir -p "$work"
key="$work/AuthKey.p8"
trap 'rm -rf "$work"' EXIT
umask 077
printf '%s\n' "$APP_STORE_CONNECT_KEY" > "$key"
unset APP_STORE_CONNECT_KEY

auth="-allowProvisioningUpdates \
  -authenticationKeyPath $key \
  -authenticationKeyID $APP_STORE_CONNECT_KEY_ID \
  -authenticationKeyIssuerID $APP_STORE_CONNECT_ISSUER_ID"

# The archive is not signed (no certificate): each runner is new, and
# signing it for development made a development certificate every time,
# until Apple's limit refused more (an ad hoc signature is not allowed for
# iOS). The export signs it for App Store Connect with the certificate
# Apple keeps (cloud signing), into the folder below.
xcodebuild archive -project Home.xcodeproj -scheme Home \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$work/Home.xcarchive" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO

# An app never signed carries no entitlements, and the export keeps only
# those the archived app has (build 51 lacked Screen Time). So the app is
# signed here to run locally, with its entitlements, by codesign itself
# (no certificate); the export signs it again, for App Store Connect.
# The extensions inside it first: the app's signature covers them.
for extension in Monitor Shield; do
  codesign --force --sign - --entitlements "$extension/$extension.entitlements" \
    --timestamp=none \
    "$work/Home.xcarchive/Products/Applications/"*.app/PlugIns/"$extension.appex"
done
codesign --force --sign - --entitlements Home/Home.entitlements \
  --timestamp=none "$work/Home.xcarchive/Products/Applications/"*.app

# shellcheck disable=SC2086 # $auth is the list of options above.
xcodebuild -exportArchive -archivePath "$work/Home.xcarchive" \
  -exportOptionsPlist ExportOptions.plist -exportPath "$work/export" $auth

# The signed app must carry what it needs (Screen Time, notifications,
# passkeys); otherwise nothing is sent.
ipa=$(find "$work/export" -name '*.ipa' | head -n 1)
mkdir -p "$work/check"
unzip -q "$ipa" -d "$work/check"
app=$(find "$work/check/Payload" -maxdepth 1 -name '*.app' | head -n 1)
entitlements=$(codesign -d --entitlements - --xml "$app" 2>/dev/null)
for entitlement in com.apple.developer.family-controls aps-environment \
  com.apple.developer.associated-domains; do
  printf '%s' "$entitlements" | grep -q "$entitlement" || {
    echo "The signed app lacks $entitlement" >&2
    exit 1
  }
done
for extension in Monitor Shield; do
  codesign -d --entitlements - --xml "$app/PlugIns/$extension.appex" 2>/dev/null \
    | grep -q com.apple.developer.family-controls || {
    echo "The signed $extension extension lacks Screen Time" >&2
    exit 1
  }
done

# Sent with the same key (altool reads it from API_PRIVATE_KEYS_DIR, by
# its ID).
cp "$key" "$work/AuthKey_$APP_STORE_CONNECT_KEY_ID.p8"
API_PRIVATE_KEYS_DIR="$work" xcrun altool --upload-app --type ios --file "$ipa" \
  --apiKey "$APP_STORE_CONNECT_KEY_ID" --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID"
