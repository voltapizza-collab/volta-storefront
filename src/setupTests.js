// Existing UI fixtures describe a Spanish browser. Locale tests override this explicitly.
Object.defineProperty(window.navigator, "languages", { configurable: true, value: ["es-ES"] });
// jsdom does not expose Web Crypto in all supported Jest versions.
if (!window.crypto?.getRandomValues) Object.defineProperty(window, "crypto", { configurable: true, value: require("crypto").webcrypto });
