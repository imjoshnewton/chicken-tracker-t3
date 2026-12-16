const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

// Find the project and workspace root
const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// 1. Watch all files within the monorepo
config.watchFolders = [monorepoRoot];

// 2. Let Metro know where to resolve packages and in what order
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

// 3. Force ALL react/react-native imports to resolve to a single copy
//    This prevents duplicate React instances across the monorepo
//    Resolve from wherever bun installed them (hoisted to the root or local).
const packageDir = (name) => path.dirname(require.resolve(`${name}/package.json`, { paths: [projectRoot] }));
const reactPath = packageDir("react");
const reactNativePath = packageDir("react-native");

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Resolve react (and its jsx runtimes) from the single copy found via require.resolve from the project root
  if (moduleName === "react" || moduleName === "react/jsx-runtime" || moduleName === "react/jsx-dev-runtime") {
    return context.resolveRequest(
      { ...context, resolveRequest: undefined },
      moduleName === "react" ? reactPath : moduleName.replace("react", reactPath),
      platform
    );
  }
  // Resolve react-native the same way (whichever copy bun installed)
  if (moduleName === "react-native") {
    return context.resolveRequest(
      { ...context, resolveRequest: undefined },
      reactNativePath,
      platform
    );
  }
  // Demo mode (screenshots): a signed-in stand-in for Clerk, with no network. See lib/demo.
  if (moduleName === "@clerk/clerk-expo" && process.env.EXPO_PUBLIC_DEMO === "1") {
    return context.resolveRequest(
      { ...context, resolveRequest: undefined },
      path.resolve(projectRoot, "lib/demo/clerk.tsx"),
      platform
    );
  }
  // Default resolution
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(
    { ...context, resolveRequest: undefined },
    moduleName,
    platform
  );
};

module.exports = config;
