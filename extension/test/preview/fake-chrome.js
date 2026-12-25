/** A stand-in for the extension APIs that popup and studio use. Runs in the page before their scripts. */
(() => {
  const setup = window.__preview ?? {};
  const stored = setup.stored ?? {};
  const storeListeners = new Set();
  const copy = (value) => (value === undefined ? undefined : structuredClone(value));
  window.chrome = {
    runtime: {
      id: 'preview',
      getURL: (path) => `${location.origin}/${path}`,
      sendMessage: async (message) => (message.m === 'status?' ? copy(setup.status) : /^(fire|random|sound)/.test(message.m) ? { shown: true } : undefined),
      onMessage: { addListener() {}, removeListener() {} },
      openOptionsPage: async () => {},
    },
    action: { getUserSettings: async () => ({ isOnToolbar: setup.pinned === true }) },
    tabs: {
      query: async () => [{ id: 1, url: setup.tabUrl }],
      sendMessage: async (_id, message) => (message.m === 'status?' ? copy(setup.status) : message.m === 'here?' ? setup.connected : undefined),
      create: async () => {},
    },
    commands: {
      getAll: async () => [
        { name: 'toggle-all', shortcut: '⌥⇧M' },
        { name: 'random-meme', shortcut: '⌥⇧R' },
        { name: 'clear', shortcut: '⌥⇧X' },
      ],
    },
    storage: {
      local: {
        get: async (key) => ({ [key]: copy(stored[key]) }),
        set: async (values) => {
          Object.assign(stored, copy(values));
          const changes = Object.fromEntries(Object.keys(values).map((k) => [k, { newValue: copy(values[k]) }]));
          for (const listener of storeListeners) listener(changes, 'local');
        },
      },
      onChanged: { addListener: (l) => storeListeners.add(l), removeListener: (l) => storeListeners.delete(l) },
    },
  };
})();
