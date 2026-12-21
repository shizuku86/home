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

# The archive is signed to run locally (no certificate): each runner is
# new, and signing it for development made a development certificate every
# time, until Apple's limit refused more. The entitlements are kept in
# that signature, and the export signs it again for App Store Connect with
# the certificate Apple keeps (cloud signing).
xcodebuild archive -project Home.xcodeproj -scheme Home \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$work/Home.xcarchive" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- PROVISIONING_PROFILE_SPECIFIER=""

# Check that the archive kept them (Screen Time, notifications, passkeys).
app="$work/Home.xcarchive/Products/Applications/Shizuku86Home.app"
entitlements=$(codesign -d --entitlements - --xml "$app" 2>/dev/null)
for entitlement in com.apple.developer.family-controls aps-environment \
  com.apple.developer.associated-domains; do
  printf '%s' "$entitlements" | grep -q "$entitlement" || {
    echo "The archive lost $entitlement" >&2
    exit 1
  }
done

# `upload` sends the exported app straight to App Store Connect.
# shellcheck disable=SC2086
xcodebuild -exportArchive -archivePath "$work/Home.xcarchive" \
  -exportOptionsPlist ExportOptions.plist -exportPath "$work/export" $auth
