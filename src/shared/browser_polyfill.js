(() => {
  'use strict';

  const raw = globalThis.browser ?? globalThis.chrome;
  const isFirefox = Boolean(globalThis.browser && globalThis.browser.runtime && typeof globalThis.browser.runtime.getBrowserInfo === 'function');

  function wrapCallback(fn, ctx, ...args) {
    return new Promise((resolve, reject) => {
      try {
        const result = fn.call(ctx, ...args, (value) => {
          const err = raw?.runtime?.lastError;
          if (err) {
            reject(new Error(err.message || String(err)));
          } else {
            resolve(value);
          }
        });
        if (result && typeof result.then === 'function') {
          result.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function storageArea(areaName) {
    const area = raw?.storage?.[areaName];
    if (!area) return null;
    return {
      get(keys) {
        if (isFirefox) return area.get(keys);
        return wrapCallback(area.get, area, keys);
      },
      set(items) {
        if (isFirefox) return area.set(items);
        return wrapCallback(area.set, area, items);
      },
      remove(keys) {
        if (isFirefox) return area.remove(keys);
        return wrapCallback(area.remove, area, keys);
      }
    };
  }

  const ext = {
    raw,
    isFirefox,
    runtime: {
      get id() {
        return raw?.runtime?.id || '';
      },
      getURL(path) {
        return raw?.runtime?.getURL ? raw.runtime.getURL(path) : path;
      },
      sendMessage(message) {
        if (!raw?.runtime?.sendMessage) {
          return Promise.reject(new Error('runtime.sendMessage unavailable'));
        }
        try {
          if (isFirefox) {
            return raw.runtime.sendMessage(message);
          }
          const maybePromise = raw.runtime.sendMessage(message);
          if (maybePromise && typeof maybePromise.then === 'function') {
            return maybePromise;
          }
          return wrapCallback(raw.runtime.sendMessage, raw.runtime, message);
        } catch (err) {
          return Promise.reject(err);
        }
      },
      connect(connectInfo) {
        return raw?.runtime?.connect ? raw.runtime.connect(connectInfo) : null;
      },
      onMessage: raw?.runtime?.onMessage,
      onConnect: raw?.runtime?.onConnect,
      onInstalled: raw?.runtime?.onInstalled,
      onStartup: raw?.runtime?.onStartup
    },
    storage: {
      local: storageArea('local'),
      session: storageArea('session') || storageArea('local'),
      hasSession: Boolean(raw?.storage?.session),
      onChanged: raw?.storage?.onChanged
    },
    tabs: {
      query(queryInfo) {
        if (!raw?.tabs?.query) return Promise.resolve([]);
        return isFirefox ? raw.tabs.query(queryInfo) : wrapCallback(raw.tabs.query, raw.tabs, queryInfo);
      },
      get(tabId) {
        if (!raw?.tabs?.get) return Promise.reject(new Error('tabs.get unavailable'));
        return isFirefox ? raw.tabs.get(tabId) : wrapCallback(raw.tabs.get, raw.tabs, tabId);
      },
      create(createProperties) {
        if (!raw?.tabs?.create) return Promise.reject(new Error('tabs.create unavailable'));
        return isFirefox ? raw.tabs.create(createProperties) : wrapCallback(raw.tabs.create, raw.tabs, createProperties);
      },
      update(tabId, updateProperties) {
        if (!raw?.tabs?.update) return Promise.reject(new Error('tabs.update unavailable'));
        return isFirefox ? raw.tabs.update(tabId, updateProperties) : wrapCallback(raw.tabs.update, raw.tabs, tabId, updateProperties);
      },
      remove(tabId) {
        if (!raw?.tabs?.remove) return Promise.resolve();
        return isFirefox ? raw.tabs.remove(tabId) : wrapCallback(raw.tabs.remove, raw.tabs, tabId);
      },
      sendMessage(tabId, message, options) {
        if (!raw?.tabs?.sendMessage) return Promise.reject(new Error('tabs.sendMessage unavailable'));
        if (options !== undefined) {
          return isFirefox
            ? raw.tabs.sendMessage(tabId, message, options)
            : wrapCallback(raw.tabs.sendMessage, raw.tabs, tabId, message, options);
        }
        return isFirefox
          ? raw.tabs.sendMessage(tabId, message)
          : wrapCallback(raw.tabs.sendMessage, raw.tabs, tabId, message);
      },
      onRemoved: raw?.tabs?.onRemoved,
      onActivated: raw?.tabs?.onActivated,
      onUpdated: raw?.tabs?.onUpdated
    },
    windows: {
      create(createData) {
        if (!raw?.windows?.create) return Promise.reject(new Error('windows.create unavailable'));
        return isFirefox ? raw.windows.create(createData) : wrapCallback(raw.windows.create, raw.windows, createData);
      },
      get(windowId, queryOptions) {
        if (!raw?.windows?.get) return Promise.reject(new Error('windows.get unavailable'));
        if (queryOptions !== undefined) {
          return isFirefox
            ? raw.windows.get(windowId, queryOptions)
            : wrapCallback(raw.windows.get, raw.windows, windowId, queryOptions);
        }
        return isFirefox ? raw.windows.get(windowId) : wrapCallback(raw.windows.get, raw.windows, windowId);
      },
      update(windowId, updateInfo) {
        if (!raw?.windows?.update) return Promise.reject(new Error('windows.update unavailable'));
        return isFirefox
          ? raw.windows.update(windowId, updateInfo)
          : wrapCallback(raw.windows.update, raw.windows, windowId, updateInfo);
      },
      remove(windowId) {
        if (!raw?.windows?.remove) return Promise.resolve();
        return isFirefox ? raw.windows.remove(windowId) : wrapCallback(raw.windows.remove, raw.windows, windowId);
      },
      onRemoved: raw?.windows?.onRemoved
    },
    identity: {
      getRedirectURL(path = '') {
        return raw?.identity?.getRedirectURL ? raw.identity.getRedirectURL(path) : '';
      },
      launchWebAuthFlow(details) {
        if (!raw?.identity?.launchWebAuthFlow) {
          return Promise.reject(new Error('identity.launchWebAuthFlow unavailable'));
        }
        return isFirefox
          ? raw.identity.launchWebAuthFlow(details)
          : wrapCallback(raw.identity.launchWebAuthFlow, raw.identity, details);
      }
    }
  };

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.ext = ext;
})();
