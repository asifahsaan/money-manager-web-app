#!/usr/bin/env bash
# Run once, in Git Bash, from the repo folder:   bash scripts/setup-signing-key.sh
#
# Makes the Android signing key every APK build will use, so a new APK installs
# over the old one. The key and its password stay in your home folder (never in
# the repo) and are added to the GitHub repository's secrets.
set -euo pipefail

DIR="${SIGNING_DIR:-$HOME/money-manager-signing}"
KEY="$DIR/signing.p12"
PASS_FILE="$DIR/password.txt"
REPO="asifahsaan/money-manager-web-app"

if [ -f "$KEY" ] && [ -f "$PASS_FILE" ]; then
  echo "Using the key already in $DIR (a new one would break updates)."
else
  mkdir -p "$DIR"
  openssl rand -hex 24 | tr -d '\r\n' > "$PASS_FILE"
  MSYS2_ARG_CONV_EXCL='/CN=' openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 10950 \
    -subj '/CN=Money Manager' -keyout "$DIR/key.pem" -out "$DIR/cert.pem" 2>/dev/null
  SIGNING_PW="$(cat "$PASS_FILE")" openssl pkcs12 -export -name moneymanager -inkey "$DIR/key.pem" -in "$DIR/cert.pem" \
    -out "$KEY" -passout env:SIGNING_PW
  rm -f "$DIR/key.pem" "$DIR/cert.pem"
  echo "New signing key made in $DIR"
fi

if [ "${SKIP_UPLOAD:-}" = "1" ]; then
  echo "SKIP_UPLOAD=1: GitHub secrets not changed."
  exit 0
fi

base64 -w0 "$KEY" | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$REPO"
gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO" < "$PASS_FILE"

echo
echo "Done. Both secrets are on GitHub."
echo "BACK UP this folder (USB or private drive): $DIR"
echo "If it is lost, the app has to be uninstalled before the next update."
