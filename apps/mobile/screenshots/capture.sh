#!/usr/bin/env bash
# Captures the raw App Store screenshots of the demo-mode app on fresh iOS Simulators.
#
#   apps/mobile/screenshots/capture.sh            # iPhone then iPad
#   apps/mobile/screenshots/capture.sh ipad       # one device
#
# Creates its own simulators ("FlockNerd Shots iPhone" / "FlockNerd Shots iPad") and deletes them on exit; it never
# touches your own simulators. Starts Metro with EXPO_PUBLIC_DEMO=1 on port 8081, builds a Debug app once with
# `expo run:ios` and installs that same build on the iPad, runs flows/<device>.yaml with Maestro, and writes
# raw/<device>/NN-name.png. Then run `bun screenshots/render.ts`.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
MOBILE="$(dirname "$HERE")"
RAW="$HERE/raw"
PORT=8081

# Preferred device types, best first: 6.9" iPhones (1320 x 2868) and 13" iPads (2064 x 2752).
IPHONE_TYPES=("iPhone 17 Pro Max" "iPhone 16 Pro Max")
IPAD_TYPES=("iPad Pro 13-inch (M5)" "iPad Pro 13-inch (M4)" "iPad Air 13-inch (M3)" "iPad Air 13-inch (M2)")

die() {
  echo "capture.sh: $*" >&2
  exit 1
}

case "${1:-}" in
  "") DEVICES=(iphone ipad) ;;
  iphone | ipad) DEVICES=("$1") ;;
  *) die "unknown device '$1' (iphone or ipad)" ;;
esac

for tool in xcrun xcodebuild maestro bun curl lsof pkill; do
  command -v "$tool" >/dev/null || die "$tool is not on PATH"
done

WORK="$(mktemp -d "${TMPDIR:-/tmp}/flocknerd-capture.XXXXXX")"
CREATED=()
METRO_PID=""

cleanup() {
  local udid
  if [[ -n "$METRO_PID" ]]; then
    pkill -P "$METRO_PID" 2>/dev/null || true
    kill "$METRO_PID" 2>/dev/null || true
  fi
  for udid in "${CREATED[@]+"${CREATED[@]}"}"; do
    xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true
    xcrun simctl delete "$udid" >/dev/null 2>&1 || true
  done
  echo "Logs kept in $WORK"
}
trap cleanup EXIT

# Runs a command, giving up after $1 seconds. Returns the command's status (non-zero on timeout).
with_timeout() {
  local secs=$1 pid watcher status=0
  shift
  "$@" &
  pid=$!
  (sleep "$secs" && kill -TERM "$pid") >/dev/null 2>&1 &
  watcher=$!
  wait "$pid" || status=$?
  kill "$watcher" >/dev/null 2>&1 || true
  return "$status"
}

# --- Preflight: a working Xcode and a CoreSimulator that answers -------------------------------------------------

if ! with_timeout 30 xcodebuild -checkFirstLaunchStatus >/dev/null 2>&1; then
  die "Xcode has not finished its first-launch setup (xcodebuild -checkFirstLaunchStatus failed).
  Run: sudo xcodebuild -runFirstLaunch    then try again."
fi

if ! with_timeout 30 xcrun simctl list -j devicetypes >"$WORK/devicetypes.json" 2>"$WORK/simctl.err" ||
  ! with_timeout 30 xcrun simctl list -j runtimes >"$WORK/runtimes.json" 2>>"$WORK/simctl.err"; then
  die "xcrun simctl did not answer within 30 s (or failed): the Simulator service is not working.
  Open Xcode once (or run: sudo xcodebuild -runFirstLaunch), check that Simulator.app starts, then try again.
  $(cat "$WORK/simctl.err")"
fi

if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  die "port $PORT is in use. Stop your own Metro first: the app must load the demo bundle this script starts."
fi

# Prints "<device type id> <runtime id>" for the first preferred type the newest iOS runtime supports, or lists the
# types it does support and fails.
pick_device() {
  local kind=$1
  shift
  bun -e '
    const [typesFile, runtimesFile, kind, ...wanted] = process.argv.slice(1);
    const types = JSON.parse(await Bun.file(typesFile).text()).devicetypes;
    const runtimes = JSON.parse(await Bun.file(runtimesFile).text()).runtimes
      .filter((r) => r.isAvailable && r.platform === "iOS")
      .sort((a, b) => Bun.semver.order(b.version, a.version));
    const runtime = runtimes[0];
    if (!runtime) { console.error("No iOS Simulator runtime is installed (Xcode > Settings > Components)."); process.exit(1); }
    const supported = new Set((runtime.supportedDeviceTypes ?? types).map((t) => t.identifier));
    for (const name of wanted) {
      const t = types.find((t) => t.name === name && supported.has(t.identifier));
      if (t) { console.log(`${t.identifier} ${runtime.identifier}`); process.exit(0); }
    }
    const family = kind === "iphone" ? /^iPhone/ : /^iPad/;
    const present = types.filter((t) => family.test(t.name) && supported.has(t.identifier)).map((t) => `    ${t.name}`);
    console.error(`None of these ${kind} types is available on ${runtime.name}:\n    ${wanted.join("\n    ")}\n` +
      `  Available ${kind} types:\n${present.join("\n") || "    (none)"}\n` +
      "  Add one to IPHONE_TYPES / IPAD_TYPES in capture.sh (6.9\" iPhone, 13\" iPad) or install a newer runtime.");
    process.exit(1);
  ' "$WORK/devicetypes.json" "$WORK/runtimes.json" "$kind" "$@"
}

# Creates a fresh simulator into $UDID: no SecureStore sign-out marker and no saved appearance, so the demo app starts
# signed in and light. Not run in a subshell, so cleanup sees it in CREATED.
UDID=""
create_device() {
  local kind=$1 name=$2 pick
  shift 2
  pick="$(pick_device "$kind" "$@")" || die "no suitable $kind simulator"
  # shellcheck disable=SC2086
  UDID="$(xcrun simctl create "$name" $pick)" || die "could not create the $kind simulator"
  CREATED+=("$UDID")
}

boot_device() {
  local udid=$1
  xcrun simctl boot "$udid"
  with_timeout 300 xcrun simctl bootstatus "$udid" -b >/dev/null || die "simulator $udid did not finish booting"
  xcrun simctl ui "$udid" appearance light
  xcrun simctl status_bar "$udid" override \
    --time "9:41" \
    --dataNetwork wifi --wifiMode active --wifiBars 3 \
    --cellularMode active --cellularBars 4 --operatorName "" \
    --batteryState charged --batteryLevel 100
}

# --- Metro with demo mode ----------------------------------------------------------------------------------------

MONTH="$(cd "$MOBILE" && bun screenshots/month.ts)"
MONTH_TITLE="June ${MONTH%-06}"
echo "Summary shot month: $MONTH"

echo "Starting Metro (EXPO_PUBLIC_DEMO=1) on port $PORT…"
(cd "$MOBILE" && CI=1 EXPO_PUBLIC_DEMO=1 exec bunx expo start --port "$PORT" --clear) >"$WORK/metro.log" 2>&1 &
METRO_PID=$!
for _ in $(seq 1 120); do
  if curl -fsS "http://localhost:$PORT/status" 2>/dev/null | grep -q "packager-status:running"; then break; fi
  kill -0 "$METRO_PID" 2>/dev/null || die "Metro exited; see $WORK/metro.log"
  sleep 1
done
curl -fsS "http://localhost:$PORT/status" 2>/dev/null | grep -q "packager-status:running" ||
  die "Metro did not start within 120 s; see $WORK/metro.log"

# --- Capture -----------------------------------------------------------------------------------------------------

APP_PATH=""

capture() {
  local device=$1 udid name out ids id file
  if [[ "$device" == iphone ]]; then
    create_device iphone "FlockNerd Shots iPhone" "${IPHONE_TYPES[@]}"
  else
    create_device ipad "FlockNerd Shots iPad" "${IPAD_TYPES[@]}"
  fi
  udid="$UDID"
  name="$(xcrun simctl list devices | grep "$udid" | sed -E 's/^ *//')"
  echo "[$device] $name"
  boot_device "$udid"

  # Build once; later devices install the same simulator build.
  if [[ -z "$APP_PATH" ]]; then
    echo "[$device] Building the Debug app (expo run:ios)…"
    if ! (cd "$MOBILE" && CI=1 EXPO_PUBLIC_DEMO=1 bunx expo run:ios --device "$udid" --configuration Debug --no-bundler) \
      2>&1 | tee "$WORK/build-$device.log"; then
      die "expo run:ios failed; see $WORK/build-$device.log"
    fi
    APP_PATH="$(grep -oE '/[^ ]+/Build/Products/Debug-iphonesimulator/[^ /]+\.app' "$WORK/build-$device.log" | tail -1 || true)"
  else
    echo "[$device] Installing $APP_PATH…"
    (cd "$MOBILE" && CI=1 EXPO_PUBLIC_DEMO=1 bunx expo run:ios --device "$udid" --no-bundler --binary "$APP_PATH") \
      >"$WORK/build-$device.log" 2>&1 || die "installing the app failed; see $WORK/build-$device.log"
  fi

  echo "[$device] Running flows/$device.yaml…"
  out="$WORK/maestro-$device"
  mkdir -p "$out"
  (cd "$out" && maestro --device "$udid" test \
    -e SUMMARY_MONTH="$MONTH" -e SUMMARY_TITLE="$MONTH_TITLE" \
    --test-output-dir "$out" "$HERE/flows/$device.yaml") || die "the $device flow failed; Maestro output is in $out"

  # Maestro's screenshot location varies by version: find each shot under its output folder.
  mkdir -p "$RAW/$device"
  ids="$(grep -oE 'takeScreenshot: *[^ ]+' "$HERE/flows/$device.yaml" | sed -E 's/takeScreenshot: *//')"
  for id in $ids; do
    file="$(find "$out" -name "$id.png" -print | head -1)"
    [[ -n "$file" ]] || die "Maestro did not write $id.png (looked in $out)"
    cp "$file" "$RAW/$device/$id.png"
    echo "[$device] $RAW/$device/$id.png"
  done

  xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true
}

# If the build log had no .app path, APP_PATH stays empty and the iPad builds for itself.
for device in "${DEVICES[@]}"; do
  capture "$device"
done

echo "Done. Next: (cd apps/mobile && bun screenshots/render.ts)"
