// Prints a new build number (scripts/lib/build-number.ts) for build-ios.sh.
import { buildNumber } from "./lib/build-number";

console.log(buildNumber(new Date()));
