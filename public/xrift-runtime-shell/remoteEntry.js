const currentImports = {};
const exportSet = /* @__PURE__ */ new Set(["Module", "__esModule", "default", "_export_sfc"]);
let moduleMap = {
  "./Item": () => {
    dynamicLoadingCss([], false, "./Item");
    return __federation_import("./__federation_expose_Item-BKIZLPSB.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_xrift-script": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_xrift-script");
    return __federation_import("./__federation_expose_XriftScriptModule_xrift-script-Dio-UfI3.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_three": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_three");
    return __federation_import("./__federation_expose_XriftScriptModule_three-BtS2KqZk.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react");
    return __federation_import("./__federation_expose_XriftScriptModule_react-DDGan7BB.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react-jsx-runtime": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react-jsx-runtime");
    return __federation_import("./__federation_expose_XriftScriptModule_react-jsx-runtime-DruSQuS5.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react-three-fiber": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react-three-fiber");
    return __federation_import("./__federation_expose_XriftScriptModule_react-three-fiber-rU9mGNDc.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react-three-drei": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react-three-drei");
    return __federation_import("./__federation_expose_XriftScriptModule_react-three-drei-Cg1ywAjD.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react-three-uikit": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react-three-uikit");
    return __federation_import("./__federation_expose_XriftScriptModule_react-three-uikit-_R6wkG44.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_pmndrs-uikit": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_pmndrs-uikit");
    return __federation_import("./__federation_expose_XriftScriptModule_pmndrs-uikit-DjIsqCdF.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_react-three-rapier": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_react-three-rapier");
    return __federation_import("./__federation_expose_XriftScriptModule_react-three-rapier-1-0K_QiX.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./XriftScriptModule_xrift-world-components": () => {
    dynamicLoadingCss([], false, "./XriftScriptModule_xrift-world-components");
    return __federation_import("./__federation_expose_XriftScriptModule_xrift-world-components-BRxo-wdD.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  },
  "./World": () => {
    dynamicLoadingCss([], false, "./World");
    return __federation_import("./__federation_expose_World-BlGcQ0b0.js").then((module) => Object.keys(module).every((item) => exportSet.has(item)) ? () => module.default : () => module);
  }
};
const seen = {};
const dynamicLoadingCss = (cssFilePaths, dontAppendStylesToHead, exposeItemName) => {
  const metaUrl = import.meta.url;
  if (typeof metaUrl === "undefined") {
    console.warn('The remote style takes effect only when the build.target option in the vite.config.ts file is higher than that of "es2020".');
    return;
  }
  const curUrl = metaUrl.substring(0, metaUrl.lastIndexOf("remoteEntry.js"));
  const base = '/';
  '';
  cssFilePaths.forEach((cssPath) => {
    let href = "";
    const baseUrl = base || curUrl;
    if (baseUrl) {
      const trimmer = {
        trailing: (path) => path.endsWith("/") ? path.slice(0, -1) : path,
        leading: (path) => path.startsWith("/") ? path.slice(1) : path
      };
      const isAbsoluteUrl = (url) => url.startsWith("http") || url.startsWith("//");
      const cleanBaseUrl = trimmer.trailing(baseUrl);
      const cleanCssPath = trimmer.leading(cssPath);
      const cleanCurUrl = trimmer.trailing(curUrl);
      if (isAbsoluteUrl(baseUrl)) {
        href = [cleanBaseUrl, cleanCssPath].filter(Boolean).join("/");
      } else {
        if (cleanCurUrl.includes(cleanBaseUrl)) {
          href = [cleanCurUrl, cleanCssPath].filter(Boolean).join("/");
        } else {
          href = [cleanCurUrl + cleanBaseUrl, cleanCssPath].filter(Boolean).join("/");
        }
      }
    } else {
      href = cssPath;
    }
    if (dontAppendStylesToHead) {
      const key = "css__xrift_xrift_studio_runtime_shell__" + exposeItemName;
      window[key] = window[key] || [];
      window[key].push(href);
      return;
    }
    if (href in seen) return;
    seen[href] = true;
    const element = document.createElement("link");
    element.rel = "stylesheet";
    element.href = href;
    document.head.appendChild(element);
  });
};
async function __federation_import(name) {
  currentImports[name] ??= import(name);
  return currentImports[name];
}
const get = (module) => {
  if (!moduleMap[module]) throw new Error("Can not find remote module " + module);
  return moduleMap[module]();
};
const init = (shareScope) => {
  globalThis.__federation_shared__ = globalThis.__federation_shared__ || {};
  Object.entries(shareScope).forEach(([key, value]) => {
    for (const [versionKey, versionValue] of Object.entries(value)) {
      const scope = versionValue.scope || "default";
      globalThis.__federation_shared__[scope] = globalThis.__federation_shared__[scope] || {};
      const shared = globalThis.__federation_shared__[scope];
      (shared[key] = shared[key] || {})[versionKey] = versionValue;
    }
  });
};

export { dynamicLoadingCss, get, init };
