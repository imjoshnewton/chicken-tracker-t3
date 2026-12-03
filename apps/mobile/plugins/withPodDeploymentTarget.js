// Raises every CocoaPods target's iOS deployment target to the app's minimum.
// Newer Xcode refuses targets below 15.0, and some pods (SDWebImage's resource
// bundle, RNSVG) still declare 9.0 or 12.4, which fails the Release archive.
const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

const MARKER = "# flocknerd: pod deployment target";
const MIN_TARGET = "15.1";

function patchPodfile(contents) {
  if (contents.includes(MARKER)) return contents;
  const hook = "post_install do |installer|";
  if (!contents.includes(hook)) {
    throw new Error("withPodDeploymentTarget: Podfile has no post_install block");
  }
  const snippet = [
    hook,
    `    ${MARKER}`,
    "    installer.pods_project.targets.each do |t|",
    "      t.build_configurations.each do |c|",
    "        current = c.build_settings['IPHONEOS_DEPLOYMENT_TARGET']",
    `        if current.nil? || Gem::Version.new(current) < Gem::Version.new('${MIN_TARGET}')`,
    `          c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_TARGET}'`,
    "        end",
    "      end",
    "    end",
  ].join("\n");
  return contents.replace(hook, snippet);
}

module.exports = function withPodDeploymentTarget(config) {
  return withDangerousMod(config, [
    "ios",
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, "Podfile");
      fs.writeFileSync(file, patchPodfile(fs.readFileSync(file, "utf8")));
      return cfg;
    },
  ]);
};

module.exports.patchPodfile = patchPodfile;
