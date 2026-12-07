/**
 * AgriCycle Shared Environment & Team Service Configuration
 * 
 * Separates Core Platform API routing from AI Chatbot routing:
 * 1. CORE PLATFORM API (`window.getAgriCycleApiBase()`):
 *    Routes /api/auth, /api/listings, /api/exchanges, /api/match, and /api/waste-analysis
 *    to the local backend (same-origin on port 5000 or http://localhost:5000 in local dev)
 *    or the deployed host when hosted together in production.
 *
 * 2. AI CHATBOT SERVICE (`window.getAgriCycleAiApiBase()`):
 *    Routes AgriBot (/api/ai/chat, /api/ai/chat/stream, /api/ai/document/analyze)
 *    to the active backend (same-origin on port 5000 / deployed Render host, or
 *    http://localhost:5000 in Live Server dev). Optionally can route to an external
 *    SHARED_BACKEND_URL if USE_SHARED_BACKEND is explicitly set to true.
 *    Can be overridden via localStorage.setItem("agricycle_ai_backend_url", "http://localhost:5000")
 *    or localStorage.setItem("agricycle_backend_url", "http://localhost:5000").
 */
(function() {
  window.AGRICYCLE_CONFIG = {
    // Optional external shared AI backend URL (leave empty to use same-origin / active backend)
    SHARED_BACKEND_URL: "",

    // Disabled by default so deployed instances & local dev use their own server's GEMINI_API_KEY
    USE_SHARED_BACKEND: false,

    // Local development backend URL for core routes & local AI testing
    LOCAL_BACKEND_URL: "http://localhost:5000",

    // Timeout for AI chat requests (in ms)
    REQUEST_TIMEOUT_MS: 35000,
  };

  // Core Platform API Base Resolver (/api/auth, /api/listings, /api/exchanges, /api/match, /api/waste-analysis)
  window.getAgriCycleApiBase = function() {
    // 1. Explicit developer override via window
    if (window.AGRICYCLE_API_BASE) {
      return String(window.AGRICYCLE_API_BASE).trim().replace(/\/+$/, "");
    }

    // 2. Explicit developer override via localStorage
    try {
      const storage = (window && window.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
      const stored = storage ? storage.getItem("agricycle_backend_url") : null;
      if (stored && String(stored).trim()) {
        return String(stored).trim().replace(/\/+$/, "");
      }
    } catch (_) {}

    const cfg = window.AGRICYCLE_CONFIG || {};
    const host = window.location?.hostname || "";
    const port = window.location?.port || "";

    // 3. Same-origin when served directly by the Express backend on port 5000
    if (port === "5000") {
      return "";
    }

    // 4. Same-origin when running on a production web host (not localhost/127.0.0.1)
    if (host && host !== "localhost" && host !== "127.0.0.1" && port === "") {
      return "";
    }

    // 5. Default fallback to local development backend server
    return cfg.LOCAL_BACKEND_URL || "http://localhost:5000";
  };

  // AI Chatbot API Base Resolver (/api/ai/chat, /api/ai/chat/stream, /api/ai/document/analyze)
  window.getAgriCycleAiApiBase = function() {
    // 1. Explicit AI/global override via window
    if (window.AGRICYCLE_AI_API_BASE) {
      return String(window.AGRICYCLE_AI_API_BASE).trim().replace(/\/+$/, "");
    }
    if (window.AGRICYCLE_API_BASE) {
      return String(window.AGRICYCLE_API_BASE).trim().replace(/\/+$/, "");
    }

    // 2. Explicit override via localStorage
    try {
      const storage = (window && window.localStorage) || (typeof localStorage !== "undefined" ? localStorage : null);
      const storedAi = storage ? storage.getItem("agricycle_ai_backend_url") : null;
      if (storedAi && String(storedAi).trim()) {
        return String(storedAi).trim().replace(/\/+$/, "");
      }
      const storedGlobal = storage ? storage.getItem("agricycle_backend_url") : null;
      if (storedGlobal && String(storedGlobal).trim()) {
        return String(storedGlobal).trim().replace(/\/+$/, "");
      }
    } catch (_) {}

    const cfg = window.AGRICYCLE_CONFIG || {};

    // 3. Optional shared AI backend only when explicitly enabled and configured
    if (cfg.USE_SHARED_BACKEND === true) {
      const sharedUrl = String(cfg.SHARED_BACKEND_URL || "").trim();
      if (sharedUrl && sharedUrl.startsWith("http")) {
        return sharedUrl.replace(/\/+$/, "");
      }
    }

    // 4. Fallback to core API base (local or same-origin)
    return window.getAgriCycleApiBase();
  };
})();
