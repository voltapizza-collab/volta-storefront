// Existing UI fixtures describe a Spanish browser. Locale tests override this explicitly.
Object.defineProperty(window.navigator, "languages", { configurable: true, value: ["es-ES"] });
