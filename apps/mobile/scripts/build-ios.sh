#!/bin/bash
# Build a signed FlockNerd IPA on this Mac. Same script as Homeschool Flow
# and Framelatch.
#
#   bun run build:ios                        (development IPA, uploaded to Diawi)
#   bun run build:ios -- --app-store         (TestFlight IPA, upload it yourself)
#   bun run build:ios -- --app-store --upload  (TestFlight IPA, sent to App Store Connect)
#
# Every build gets the production Clerk key and API (set below, overridable from
# the shell). Every build refuses demo mode (EXPO_PUBLIC_DEMO) first, and
# --app-store checks the whole env (scripts/check-release-env.ts),
# exports with ExportOptions-AppStore.plist and
# checks the bundled JavaScript really carries the production Clerk key.
# Signing and --upload use the App Store Connect API key when it's on this Mac
# (ASC_KEY_PATH, default ~/.appstoreconnect/private_keys/AuthKey_<ASC_KEY_ID>.p8),
# else the Apple account signed in to Xcode (Xcode → Settings → Accounts), whose
# sign-in can go stale ("Failed to Use Accounts"). The app record must already
# exist in App Store Connect. Each --app-store build gets its own build number (UTC
# YYYYMMDD.HHMMSS, scripts/build-number.ts); no app.json edit needed.
#
# DIAWI_TOKEN is read from the environment, or from .env.local / .env in this
# folder (only that one key is read). Without it the IPA is built but not uploaded.
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

APP_NAME="FlockNerd"
SCHEME="FlockNerd"
WORKSPACE="ios/${APP_NAME}.xcworkspace"
ARCHIVE_PATH="ios/build/${APP_NAME}.xcarchive"
EXPORT_PATH="ios/build/export"
EXPORT_OPTIONS="ExportOptions.plist"

APP_STORE=false
UPLOAD=false
for arg in "$@"; do
    case "$arg" in
        --app-store) APP_STORE=true ;;
        --upload) APP_STORE=true; UPLOAD=true ;;
        *) echo "Unknown option: $arg" >&2; exit 2 ;;
    esac
done

cd "$(dirname "$0")/.."

# Release builds talk to production. Both values are public (a Clerk publishable
# key and the web address); set either in the shell to override. Shell values
# win over any .env file Expo reads.
export EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:-pk_live_Y2xlcmsuZmxvY2tuZXJkLmNvbSQ}"
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://flocknerd.com}"

# App Store Connect API key (Users and Access → Integrations). The IDs aren't
# secret; the .p8 stays out of the repo.
ASC_KEY_ID="${ASC_KEY_ID:-VSS59V8WHP}"
ASC_ISSUER_ID="${ASC_ISSUER_ID:-68e67b9f-44c4-4a61-bb98-569cb09bc45e}"
ASC_KEY_PATH="${ASC_KEY_PATH:-$HOME/.appstoreconnect/private_keys/AuthKey_${ASC_KEY_ID}.p8}"
AUTH_ARGS=()
if [ -f "$ASC_KEY_PATH" ]; then
    AUTH_ARGS=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
    echo -e "${BLUE}Signing with App Store Connect API key ${ASC_KEY_ID}${NC}"
else
    echo -e "${YELLOW}No API key at ${ASC_KEY_PATH}; using the account signed in to Xcode${NC}"
fi

if [ "$APP_STORE" = true ]; then
    EXPORT_OPTIONS="ExportOptions-AppStore.plist"
    EXPORT_PATH="ios/build/export-appstore"
    echo -e "${BLUE}App Store build: checking the Release env...${NC}"
    bun --no-env-file scripts/check-release-env.ts
    BUILD_NUMBER=$(bun --no-env-file scripts/build-number.ts)
    echo -e "${BLUE}Build number: ${BUILD_NUMBER}${NC}"
else
    # Every Release build refuses demo mode (sample data, no sign-in), from the shell or any .env file Expo reads.
    echo -e "${BLUE}Checking demo mode is off...${NC}"
    bun --no-env-file scripts/check-release-env.ts --demo-only
fi

# Load DIAWI_TOKEN only (other keys in these files are picked up by Expo itself
# when it bundles the JavaScript during the Release build).
if [ -z "${DIAWI_TOKEN:-}" ]; then
    for f in .env.local .env; do
        if [ -f "$f" ]; then
            line=$(grep -E '^DIAWI_TOKEN=' "$f" | tail -n1 || true)
            if [ -n "$line" ]; then
                DIAWI_TOKEN="${line#DIAWI_TOKEN=}"
                DIAWI_TOKEN="${DIAWI_TOKEN%\"}"; DIAWI_TOKEN="${DIAWI_TOKEN#\"}"
                break
            fi
        fi
    done
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  FlockNerd iOS Build Script${NC}"
echo -e "${BLUE}========================================${NC}"

SKIP_DIAWI=false
if [ "$APP_STORE" = true ]; then
    SKIP_DIAWI=true
elif [ -z "${DIAWI_TOKEN:-}" ]; then
    echo -e "${YELLOW}Warning: DIAWI_TOKEN not set (env or .env.local)${NC}"
    echo -e "${YELLOW}Build will complete but won't upload to Diawi${NC}"
    echo -e "${YELLOW}Get a token at: https://dashboard.diawi.com${NC}"
    SKIP_DIAWI=true
fi

# Step 1: Prebuild (regenerates the git-ignored ios/ folder from app.json)
echo -e "\n${BLUE}[1/5] Running Expo Prebuild...${NC}"
bunx expo prebuild --platform ios --clean

if [ "$APP_STORE" = true ]; then
    # Make the generated Info.plist read the build number from the archive's
    # CURRENT_PROJECT_VERSION (set below), whatever prebuild wrote there.
    /usr/libexec/PlistBuddy -c 'Set :CFBundleVersion $(CURRENT_PROJECT_VERSION)' "ios/${APP_NAME}/Info.plist"
fi

# Step 2: CocoaPods
echo -e "\n${BLUE}[2/5] Installing CocoaPods...${NC}"
(cd ios && pod install)

# Step 3: Archive (Release = JS bundled into the app, no Metro needed).
# A fresh Metro cache so EXPO_PUBLIC_* values are inlined from this env, not a
# previous dev bundle.
echo -e "\n${BLUE}[3/5] Building Archive...${NC}"
rm -rf "${TMPDIR:-/tmp}"/metro-* "${TMPDIR:-/tmp}"/haste-map-* 2>/dev/null || true
ARCHIVE_ARGS=(
    -workspace "$WORKSPACE"
    -scheme "$SCHEME"
    -configuration Release
    -archivePath "$ARCHIVE_PATH"
    -destination "generic/platform=iOS"
    -allowProvisioningUpdates
    ${AUTH_ARGS[@]+"${AUTH_ARGS[@]}"}
    archive
    CODE_SIGN_STYLE=Automatic
)
if [ "$APP_STORE" = true ]; then
    ARCHIVE_ARGS+=("CURRENT_PROJECT_VERSION=${BUILD_NUMBER}")
fi
if command -v xcpretty &> /dev/null; then
    xcodebuild "${ARCHIVE_ARGS[@]}" | xcpretty
else
    xcodebuild "${ARCHIVE_ARGS[@]}"
fi

if [ "$APP_STORE" = true ]; then
    BUNDLE="${ARCHIVE_PATH}/Products/Applications/${APP_NAME}.app/main.jsbundle"
    # The exact live key must be in the bundle and no real test key (Clerk's own
    # code carries the bare "pk_test_" / "pk_live_" prefixes, and minified string
    # tables can hold short "pk_test_…" runs, so match a real key-length body).
    if ! grep -a -q -F "$EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY" "$BUNDLE" \
        || grep -a -q -E 'pk_test_[A-Za-z0-9]{30,}' "$BUNDLE"; then
        echo -e "${RED}Error: the bundled JavaScript doesn't carry the production Clerk key.${NC}"
        exit 1
    fi
    echo -e "${GREEN}Bundle uses the production Clerk key${NC}"
    ARCHIVED_BUILD=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "${ARCHIVE_PATH}/Products/Applications/${APP_NAME}.app/Info.plist")
    if [ "$ARCHIVED_BUILD" != "$BUILD_NUMBER" ]; then
        echo -e "${RED}Error: the archive's build number is ${ARCHIVED_BUILD}, expected ${BUILD_NUMBER}.${NC}"
        exit 1
    fi
    echo -e "${GREEN}Archive build number ${ARCHIVED_BUILD}${NC}"
fi

# Step 4: Export (Diawi: method "debugging" = development profile, the iPhone's
# UDID must be registered on the Apple Developer team, see README. --app-store:
# method "app-store-connect", distribution profile, any tester's phone)
echo -e "\n${BLUE}[4/5] Exporting...${NC}"
if [ "$UPLOAD" = true ]; then
    # Same options, but Xcode uploads to App Store Connect instead of writing
    # an .ipa. Made here, after prebuild --clean has replaced ios/.
    cp ExportOptions-AppStore.plist ios/build/ExportOptions-Upload.plist
    /usr/libexec/PlistBuddy -c "Set :destination upload" ios/build/ExportOptions-Upload.plist
    EXPORT_OPTIONS="ios/build/ExportOptions-Upload.plist"
fi
xcodebuild -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportOptionsPlist "$EXPORT_OPTIONS" \
    -exportPath "$EXPORT_PATH" \
    -allowProvisioningUpdates \
    ${AUTH_ARGS[@]+"${AUTH_ARGS[@]}"}

if [ "$UPLOAD" = true ]; then
    echo -e "\n${GREEN}[5/5] Uploaded to App Store Connect.${NC}"
    echo -e "It shows up in TestFlight once Apple finishes processing (usually 10–30 minutes)."
    exit 0
fi

IPA_PATH="${EXPORT_PATH}/${APP_NAME}.ipa"
if [ ! -f "$IPA_PATH" ]; then
    echo -e "${RED}Error: IPA not found at ${IPA_PATH}${NC}"
    exit 1
fi
echo -e "${GREEN}IPA created: ${IPA_PATH}${NC}"

# Step 5: Upload to Diawi
if [ "$SKIP_DIAWI" = true ]; then
    if [ "$APP_STORE" = true ]; then
        echo -e "\n${YELLOW}[5/5] App Store build: not uploaded. Upload ${IPA_PATH} with Xcode Organizer or Transporter, or rerun with --upload.${NC}"
    else
        echo -e "\n${YELLOW}[5/5] Skipping Diawi upload (no token)${NC}"
    fi
    echo -e "${GREEN}Build complete!${NC}"
    echo -e "IPA location: ${IPA_PATH}"
    exit 0
fi

echo -e "\n${BLUE}[5/5] Uploading to Diawi...${NC}"
UPLOAD_RESPONSE=$(curl -s "https://upload.diawi.com/" \
    -F "token=${DIAWI_TOKEN}" \
    -F "file=@${IPA_PATH}" \
    -F "find_by_udid=0" \
    -F "wall_of_apps=0")

JOB_ID=$(echo "$UPLOAD_RESPONSE" | grep -o '"job":"[^"]*"' | cut -d'"' -f4 || true)
if [ -z "$JOB_ID" ]; then
    echo -e "${RED}Error: Failed to upload to Diawi${NC}"
    echo "Response: $UPLOAD_RESPONSE"
    exit 1
fi

echo "Upload started, job ID: $JOB_ID"
echo "Waiting for processing..."

MAX_ATTEMPTS=30
ATTEMPT=0
while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
    sleep 2
    STATUS_RESPONSE=$(curl -s "https://upload.diawi.com/status?token=${DIAWI_TOKEN}&job=${JOB_ID}")
    STATUS=$(echo "$STATUS_RESPONSE" | grep -o '"status":[0-9]*' | cut -d':' -f2 || true)

    if [ "$STATUS" = "2000" ]; then
        LINK=$(echo "$STATUS_RESPONSE" | grep -o '"link":"[^"]*"' | cut -d'"' -f4 | sed 's#\\/#/#g')
        echo -e "\n${GREEN}========================================${NC}"
        echo -e "${GREEN}  Upload Complete!${NC}"
        echo -e "${GREEN}========================================${NC}"
        echo -e "\n${GREEN}Install Link:${NC} ${LINK}"
        echo -e "\nOpen this link on your iPhone to install FlockNerd"
        if command -v pbcopy &> /dev/null; then
            echo "$LINK" | pbcopy
            echo -e "${BLUE}(Link copied to clipboard)${NC}"
        fi
        echo "$LINK" > ios/build/diawi-link.txt
        echo -e "Link saved to: ios/build/diawi-link.txt"
        exit 0
    elif [ "$STATUS" = "4000" ]; then
        MESSAGE=$(echo "$STATUS_RESPONSE" | grep -o '"message":"[^"]*"' | cut -d'"' -f4 || true)
        echo -e "${RED}Error: ${MESSAGE}${NC}"
        exit 1
    fi

    ATTEMPT=$((ATTEMPT + 1))
    echo -n "."
done

echo -e "${RED}Timeout waiting for Diawi processing${NC}"
exit 1
