// Adopts the UIScene life cycle. Apps built with the iOS 27 SDK that still use
// the app-delegate-only life cycle are stopped by UIKit at launch
// (_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption). Expo SDK 54's
// template creates the window in AppDelegate, so this plugin:
//   1. declares a single window scene in Info.plist,
//   2. adds SceneDelegate.swift, which creates the window and starts React Native,
//   3. removes the window set-up from AppDelegate.swift.
const fs = require("fs");
const path = require("path");
const {
  withInfoPlist,
  withDangerousMod,
  withXcodeProject,
  IOSConfig,
} = require("expo/config-plugins");

const SCENE_FILE = "SceneDelegate.swift";

const SCENE_SOURCE = `// Added by plugins/withSceneLifecycle.js
import UIKit
import React
import Expo

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    // Hand a cold-start link to React Native the way launch options used to.
    var launchOptions: [UIApplication.LaunchOptionsKey: Any] = [:]
    if let url = connectionOptions.urlContexts.first?.url {
      launchOptions[.url] = url
    }
    if let activity = connectionOptions.userActivities.first {
      launchOptions[.userActivityDictionary] = [
        "UIApplicationLaunchOptionsUserActivityKey": activity,
        "UIApplicationLaunchOptionsUserActivityTypeKey": activity.activityType,
      ]
    }

    // Expo Router reads the first link from ExpoLinkingRegistry, which the
    // app delegate's open/continue subscribers fill. Hand them the cold-start
    // link before React Native starts.
    if let context = connectionOptions.urlContexts.first {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
      if let source = context.options.sourceApplication {
        options[.sourceApplication] = source
      }
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: options)
    }
    if let activity = connectionOptions.userActivities.first {
      _ = appDelegate.application(
        UIApplication.shared, continue: activity, restorationHandler: { _ in })
    }

    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
  }

  // Links opened while the app is running.
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let context = URLContexts.first else { return }
    var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    if let source = context.options.sourceApplication {
      options[.sourceApplication] = source
    }
    _ = UIApplication.shared.delegate?.application?(
      UIApplication.shared, open: context.url, options: options)
  }

  // Universal links while the app is running.
  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = UIApplication.shared.delegate?.application?(
      UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
`;

const WINDOW_BLOCK =
  /\n#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n\s*withModuleName: "main",\n\s*in: window,\n\s*launchOptions: launchOptions\)\n#endif\n/;

function patchAppDelegate(contents) {
  if (contents.includes("withSceneLifecycle")) return contents;
  if (!WINDOW_BLOCK.test(contents)) {
    throw new Error(
      "withSceneLifecycle: AppDelegate.swift doesn't have the expected window set-up"
    );
  }
  return contents.replace(
    WINDOW_BLOCK,
    "\n    // withSceneLifecycle: SceneDelegate creates the window and starts React Native.\n"
  );
}

function addSceneManifest(plist) {
  plist.UIApplicationSceneManifest = {
    UIApplicationSupportsMultipleScenes: false,
    UISceneConfigurations: {
      UIWindowSceneSessionRoleApplication: [
        {
          UISceneConfigurationName: "Default Configuration",
          UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
        },
      ],
    },
  };
  return plist;
}

module.exports = function withSceneLifecycle(config) {
  config = withInfoPlist(config, (cfg) => {
    addSceneManifest(cfg.modResults);
    return cfg;
  });

  config = withDangerousMod(config, [
    "ios",
    (cfg) => {
      const projectName = IOSConfig.XcodeUtils.getProjectName(
        cfg.modRequest.projectRoot
      );
      const dir = path.join(cfg.modRequest.platformProjectRoot, projectName);
      const appDelegate = path.join(dir, "AppDelegate.swift");
      fs.writeFileSync(
        appDelegate,
        patchAppDelegate(fs.readFileSync(appDelegate, "utf8"))
      );
      fs.writeFileSync(path.join(dir, SCENE_FILE), SCENE_SOURCE);
      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = IOSConfig.XcodeUtils.getProjectName(
      cfg.modRequest.projectRoot
    );
    const filePath = `${projectName}/${SCENE_FILE}`;
    if (!project.hasFile(filePath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: filePath,
        groupName: projectName,
        project,
      });
    }
    return cfg;
  });

  return config;
};

module.exports.patchAppDelegate = patchAppDelegate;
module.exports.addSceneManifest = addSceneManifest;
