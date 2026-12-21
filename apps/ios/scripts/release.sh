#!/bin/sh
# Signs the app and sends it to App Store Connect for TestFlight
# (docs/ios-app-design.md 9). Run by the release job of ios.yml after
# `xcodegen generate`, with the App Store Connect API key in
# APP_STORE_CONNECT_KEY (the .p8), APP_STORE_CONNECT_KEY_ID and
# APP_STORE_CONNECT_ISSUER_ID, and the build's number in BUILD_NUMBER.
# Xcode signs automatically with the key: no certificate is kept here.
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

# shellcheck disable=SC2086 # $auth is the list of options above.
xcodebuild archive -project Home.xcodeproj -scheme Home \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$work/Home.xcarchive" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" $auth

# `upload` sends the exported app straight to App Store Connect.
# shellcheck disable=SC2086
xcodebuild -exportArchive -archivePath "$work/Home.xcarchive" \
  -exportOptionsPlist ExportOptions.plist -exportPath "$work/export" $auth
