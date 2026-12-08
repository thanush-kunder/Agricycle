/**
 * AgriCycle - Core Frontend Engine & State Store
 * Developed for AgriCycle Multipage & Dashboard Experience
 */

// ==========================================================================
// 0. Configurable API Base URLs (Core Backend vs Shared AI Chatbot Service)
// ==========================================================================
if (typeof window.getAgriCycleApiBase !== "function") {
  window.getAgriCycleApiBase = function() {
    if (window.AGRICYCLE_API_BASE) {
      return String(window.AGRICYCLE_API_BASE).trim().replace(/\/+$/, "");
    }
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
    if (port === "5000") {
      return "";
    }
    if (host && host !== "localhost" && host !== "127.0.0.1" && port === "") {
      return "";
    }
    return cfg.LOCAL_BACKEND_URL || "http://localhost:5000";
  };
}

if (typeof window.getAgriCycleAiApiBase !== "function") {
  window.getAgriCycleAiApiBase = function() {
    if (window.AGRICYCLE_AI_API_BASE) {
      return String(window.AGRICYCLE_AI_API_BASE).trim().replace(/\/+$/, "");
    }
    if (window.AGRICYCLE_API_BASE) {
      return String(window.AGRICYCLE_API_BASE).trim().replace(/\/+$/, "");
    }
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
    if (cfg.USE_SHARED_BACKEND === true) {
      const sharedUrl = String(cfg.SHARED_BACKEND_URL || "").trim();
      if (sharedUrl && sharedUrl.startsWith("http")) {
        return sharedUrl.replace(/\/+$/, "");
      }
    }
    return window.getAgriCycleApiBase();
  };
}

/**
 * Returns a structurally valid JWT token from localStorage, automatically purging
 * legacy dummy tokens (e.g., "dev_token_...") that trigger "jwt malformed" errors.
 */
window.getValidAgriCycleToken = function() {
  try {
    const token = localStorage.getItem("agricycle_token");
    if (!token) return null;
    const trimmed = String(token).trim();
    const isJwtFormat = /^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(trimmed);
    if (!isJwtFormat) {
      localStorage.removeItem("agricycle_token");
      return null;
    }
    return trimmed;
  } catch (_) {
    return null;
  }
};
// Clean up any stale dummy token immediately on page load
window.getValidAgriCycleToken();

function getJsonAuthHeaders() {
  const token = window.getValidAgriCycleToken();
  return token
    ? { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ==========================================================================
// 0.5 Role-Based Access Popup Guard (Preserves All UI Elements)
// ==========================================================================
const ROLE_ACCESS_META = {
  generator: {
    icon: "🌾",
    requiredLabel: "Farmers",
    title: "Only Farmers Can Access This",
    currentOpposite: "Customer",
    hint: "As a Customer, you can browse crop residue, view proximity recommendations, and submit exchange requests."
  },
  utilizer: {
    icon: "🛒",
    requiredLabel: "Customers",
    title: "Only Customers Can Access This",
    currentOpposite: "Farmer",
    hint: "As a Farmer, you can list crop residue, run AI quality assessments, and manage incoming exchange requests."
  }
};

function closeRoleRestrictionPopup() {
  document.getElementById("roleAccessPopupModal")?.classList.remove("active");
}
window.closeRoleRestrictionPopup = closeRoleRestrictionPopup;

function showRoleRestrictionPopup(requiredRole, actionLabel) {
  const meta = ROLE_ACCESS_META[requiredRole] || ROLE_ACCESS_META.utilizer;
  let modal = document.getElementById("roleAccessPopupModal");

  if (!modal) {
    modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.id = "roleAccessPopupModal";
    modal.innerHTML = `
      <div class="modal-card" style="max-width:440px;text-align:center;padding:28px 24px">
        <button type="button" class="modal-close" aria-label="Close popup">&times;</button>
        <div id="rolePopupIcon" style="width:56px;height:56px;margin:0 auto 12px;border-radius:50%;background:var(--lime-soft, #eef7f0);display:grid;place-items:center;font-size:28px;border:1px solid var(--line)"></div>
        <h3 id="rolePopupTitle" style="margin-bottom:8px;color:var(--forest)"></h3>
        <p id="rolePopupMessage" style="font-size:14px;line-height:1.5;margin-bottom:10px"></p>
        <p id="rolePopupHint" class="muted" style="font-size:12.5px;line-height:1.45;margin-bottom:20px"></p>
        <button type="button" class="btn btn-green" id="rolePopupOkBtn" style="width:100%">OK, Got It</button>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeRoleRestrictionPopup();
    });
    modal.querySelector(".modal-close")?.addEventListener("click", closeRoleRestrictionPopup);
    modal.querySelector("#rolePopupOkBtn")?.addEventListener("click", closeRoleRestrictionPopup);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("active")) {
        closeRoleRestrictionPopup();
      }
    });
  }

  const featureText = actionLabel ? ` <b>${escapeHtml(actionLabel)}</b>` : " this feature";
  document.getElementById("rolePopupIcon").textContent = meta.icon;
  document.getElementById("rolePopupTitle").textContent = meta.title;
  document.getElementById("rolePopupMessage").innerHTML =
    `Only <b>${meta.requiredLabel}</b> can access${featureText}. You are currently signed in as a <b>${meta.currentOpposite}</b>.`;
  document.getElementById("rolePopupHint").textContent = meta.hint;

  modal.classList.add("active");
}
window.showRoleRestrictionPopup = showRoleRestrictionPopup;

function ensureRoleAccess(requiredRole, actionLabel) {
  const activeRole = currentUser?.role || "generator";
  if (activeRole === "admin" || activeRole === requiredRole) {
    return true;
  }
  showRoleRestrictionPopup(requiredRole, actionLabel);
  return false;
}
window.ensureRoleAccess = ensureRoleAccess;

// Intercept navigation/CTA clicks based on role without removing any visible UI links
document.addEventListener("click", (e) => {
  const link = e.target?.closest?.("a[href]");
  if (!link) return;
  const href = (link.getAttribute("href") || "").trim().toLowerCase();

  if (href.includes("list-waste.html")) {
    if (!ensureRoleAccess("generator", "List Waste & AI Quality Assessment")) {
      e.preventDefault();
      e.stopPropagation();
    }
    return;
  }

  // On Overview (home.html), featured card "Request ↗" buttons are Customer-only
  if (href.includes("browse.html") && link.closest(".card-bottom")) {
    if (!ensureRoleAccess("utilizer", "Requesting Biomass Material")) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
});

// ==========================================================================
// 1. Initial Mock & Persistent Data
// ==========================================================================
const DEFAULT_LISTINGS = [
  {
    id: "lst_001",
    name: "Paddy Straw",
    cropCategory: "Paddy Straw",
    quantity: 1200,
    availableQuantity: 1200,
    location: "Mandya",
    state: "Karnataka",
    lat: 12.5242,
    lng: 76.8958,
    type: "Sell",
    price: 1.5,
    farmerName: "Mandya Organic Farm",
    farmerContact: "+91 98765 43210",
    emoji: "🌾",
    image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80",
    verified: true,
    qualityGrade: "Grade A (High)",
    moisture: 12,
    dateAdded: "2026-11-01"
  },
  {
    id: "lst_002",
    name: "Coconut Husk",
    cropCategory: "Coconut Husk",
    quantity: 800,
    availableQuantity: 750,
    location: "Udupi",
    state: "Karnataka",
    lat: 13.3409,
    lng: 74.7421,
    type: "Exchange",
    price: 0,
    farmerName: "Suresh Shetty",
    farmerContact: "+91 91234 56789",
    emoji: "🥥",
    image: "https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=700&q=80",
    verified: true,
    qualityGrade: "Grade A (High)",
    moisture: 14,
    dateAdded: "2026-11-02"
  },
  {
    id: "lst_003",
    name: "Sugarcane Bagasse",
    cropCategory: "Sugarcane Bagasse",
    quantity: 3500,
    availableQuantity: 3500,
    location: "Belagavi",
    state: "Karnataka",
    lat: 15.8497,
    lng: 74.4977,
    type: "Sell",
    price: 2.0,
    farmerName: "Anand Patil",
    farmerContact: "+91 94481 23456",
    emoji: "🎋",
    image: "https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=700&q=80",
    verified: false,
    qualityGrade: "Grade B (Medium)",
    moisture: 22,
    dateAdded: "2026-11-03"
  },
  {
    id: "lst_004",
    name: "Areca Leaf Sheaths",
    cropCategory: "Areca Leaf",
    quantity: 650,
    availableQuantity: 650,
    location: "Sirsi",
    state: "Karnataka",
    lat: 14.6195,
    lng: 74.8354,
    type: "Sell",
    price: 3.5,
    farmerName: "Narayana Bhat",
    farmerContact: "+91 94480 11223",
    emoji: "🍃",
    image: "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=700&q=80",
    verified: true,
    qualityGrade: "Grade A (High)",
    moisture: 10,
    dateAdded: "2026-11-04"
  },
  {
    id: "lst_005",
    name: "Cotton Stalk Biomass",
    cropCategory: "Cotton Stalk",
    quantity: 1800,
    availableQuantity: 1800,
    location: "Dharwad",
    state: "Karnataka",
    lat: 15.4589,
    lng: 75.0078,
    type: "Free",
    price: 0,
    farmerName: "Basavaraj K",
    farmerContact: "+91 98801 33445",
    emoji: "🌱",
    image: "https://images.unsplash.com/photo-1595113316349-9fa4eb24f884?auto=format&fit=crop&w=700&q=80",
    verified: false,
    qualityGrade: "Grade B (Medium)",
    moisture: 18,
    dateAdded: "2026-11-05"
  },
  {
    id: "lst_006",
    name: "Banana Stem Residue",
    cropCategory: "Other",
    quantity: 900,
    availableQuantity: 900,
    location: "Kumta",
    state: "Karnataka",
    lat: 14.4259,
    lng: 74.4172,
    type: "Exchange",
    price: 0,
    farmerName: "Ganapati Naik",
    farmerContact: "+91 97412 88990",
    emoji: "🍌",
    image: "https://images.unsplash.com/photo-1528825871115-3581a5387919?auto=format&fit=crop&w=700&q=80",
    verified: true,
    qualityGrade: "Grade A (High)",
    moisture: 30,
    dateAdded: "2026-11-06"
  }
];

const DEFAULT_REQUESTS = [
  {
    id: "REQ-001",
    listingId: "lst_001",
    material: "Paddy Straw",
    quantity: 300,
    unitPrice: 1.5,
    totalAmount: 450,
    generator: "Mandya Farm Co-op (Farmer)",
    utilizer: "BioCompost Agro Unit (Customer)",
    status: "pending",
    proposedDate: "2026-11-15",
    deliveryMethod: "self_pickup",
    location: "Mandya",
    notes: "Need for mushroom substrate bed preparation."
  },
  {
    id: "REQ-002",
    listingId: "lst_002",
    material: "Coconut Husk",
    quantity: 250,
    unitPrice: 0,
    totalAmount: 0,
    generator: "Suresh Shetty (Farmer)",
    utilizer: "Coastal Nursery Supplies",
    status: "accepted",
    proposedDate: "2026-11-18",
    deliveryMethod: "farmer_delivery",
    location: "Udupi",
    notes: "Exchange against 2 bags of organic compost fertilizer."
  },
  {
    id: "REQ-003",
    listingId: "lst_004",
    material: "Areca Leaf Sheaths",
    quantity: 500,
    unitPrice: 3.5,
    totalAmount: 1750,
    generator: "Narayana Bhat (Farmer)",
    utilizer: "EcoPlate Biodegradables",
    status: "in_transit",
    proposedDate: "2026-11-10",
    deliveryMethod: "third_party_transport",
    location: "Sirsi",
    notes: "Transport truck arranged for eco-plate manufacturing unit."
  },
  {
    id: "REQ-004",
    listingId: "lst_003",
    material: "Sugarcane Bagasse",
    quantity: 1000,
    unitPrice: 2.0,
    totalAmount: 2000,
    generator: "Anand Patil (Farmer)",
    utilizer: "Belagavi Paper Mills",
    status: "completed",
    proposedDate: "2026-11-04",
    deliveryMethod: "self_pickup",
    location: "Belagavi",
    notes: "Delivered and verified. Payment settled in cash."
  }
];

const DEFAULT_ANALYSES = [
  {
    id: "ana_001",
    wasteCategory: "Rice Straw",
    imageUrl: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80",
    visualObservations: {
      colour: "Light golden",
      visibleCondition: "Good",
      visibleDamage: "Low",
      visibleContamination: "Low",
      visibleDeterioration: "Not detected",
      fungalGrowth: "Not visibly detected"
    },
    visualQuality: {
      preliminaryGrade: "A",
      description: "Dry, uniform golden straw with low foreign matter.",
      confidence: 0.94
    },
    farmerInputs: {
      quantityKg: 1200,
      moisturePercentage: 14.0,
      moistureUnknown: false,
      storageCondition: "Covered storage",
      harvestDate: "2026-11-10",
      location: "Mandya, Karnataka",
      notes: "Baled tightly in rectangular 25kg bundles; sun-dried for 4 days after harvest.",
      isDried: true
    },
    qualityGrade: "A",
    qualityScore: 88,
    completenessPercentage: 100,
    scoreBreakdown: {
      visualScore: 30,
      damageScore: 25,
      contaminationScore: 25,
      moistureScore: 20
    },
    valuation: {
      estimatedPricePerKg: 2.50,
      estimatedTotalPrice: 3000.00,
      valuationBasis: "Base benchmark: ₹2.50/kg for Grade A (High Quality) with +₹0.10/kg bulk incentive",
      confidenceLevel: "High"
    },
    recommendations: [
      {
        application: "Mushroom Cultivation Substrate",
        priority: "High",
        description: "Optimal substrate for oyster and paddy straw mushroom mycelium growth.",
        suitable: true
      },
      {
        application: "Livestock Fodder & Bedding",
        priority: "High",
        description: "Clean dry golden straw suitable for cattle feeding and comfortable dry bedding.",
        suitable: true
      },
      {
        application: "Biomass Briquetting & Pelleting",
        priority: "Medium",
        description: "High calorific value when compressed into industrial heating briquettes.",
        suitable: true
      }
    ],
    rulesVersion: "1.0.0-provisional",
    createdAt: "2026-11-15T10:30:00.000Z",
    publishedListingId: "lst_001"
  },
  {
    id: "ana_002",
    wasteCategory: "Sugarcane Bagasse",
    imageUrl: "https://images.unsplash.com/photo-1560493676-04071c5f467b?auto=format&fit=crop&w=700&q=80",
    visualObservations: {
      colour: "Pale brownish-yellow",
      visibleCondition: "Fair",
      visibleDamage: "Medium",
      visibleContamination: "Low",
      visibleDeterioration: "Slight weathering",
      fungalGrowth: "Not visibly detected"
    },
    visualQuality: {
      preliminaryGrade: "B",
      description: "Fibrous crushed sugarcane residue with moderate moisture retention.",
      confidence: 0.90
    },
    farmerInputs: {
      quantityKg: 3500,
      moisturePercentage: 22.0,
      moistureUnknown: false,
      storageCondition: "Covered storage",
      harvestDate: "2026-11-08",
      location: "Belagavi, Karnataka",
      notes: "Post-crush mill residue.",
      isDried: false
    },
    qualityGrade: "B",
    qualityScore: 71,
    completenessPercentage: 100,
    scoreBreakdown: {
      visualScore: 20,
      damageScore: 15,
      contaminationScore: 25,
      moistureScore: 14
    },
    valuation: {
      estimatedPricePerKg: 1.80,
      estimatedTotalPrice: 6300.00,
      valuationBasis: "Base benchmark: ₹1.80/kg for Grade B (Medium Quality) with +₹0.20/kg bulk volume incentive",
      confidenceLevel: "Medium"
    },
    recommendations: [
      {
        application: "Biofuel Boiler Feedstock",
        priority: "High",
        description: "Excellent renewable co-firing fuel for sugar mill and textile factory boilers.",
        suitable: true
      },
      {
        application: "Paper & Pulp Board Manufacturing",
        priority: "High",
        description: "Lignocellulosic fiber matrix well-suited for paper and packaging board.",
        suitable: true
      },
      {
        application: "Enriched Organic Compost",
        priority: "Medium",
        description: "Slow decomposing high-carbon organic amendment for depleted soils.",
        suitable: true
      }
    ],
    rulesVersion: "1.0.0-provisional",
    createdAt: "2026-11-18T14:15:00.000Z",
    publishedListingId: "lst_003"
  }
];

// Load from LocalStorage or initialize with defaults
function loadData(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`Could not load ${key}:`, err);
    return fallback;
  }
}

function saveData(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (err) {
    console.warn(`Could not save ${key}:`, err);
  }
}

let listings = loadData("agricycle_listings", DEFAULT_LISTINGS);
let requests = loadData("agricycle_requests", DEFAULT_REQUESTS);
let analyses = loadData("agricycle_analyses", DEFAULT_ANALYSES);

// Default User Context (Dynamically configured on Sign In)
const USERS = {
  farmer: {
    id: "usr_farmer_default",
    name: "Farmer",
    role: "generator",
    label: "🌾 Farmer",
    location: "Karnataka",
    lat: null,
    lng: null,
    phone: "+91 98765 43210"
  },
  utilizer: {
    id: "usr_utilizer_default",
    name: "Customer",
    role: "utilizer",
    label: "🛒 Customer",
    location: "Karnataka",
    lat: null,
    lng: null,
    phone: "+91 98450 12345"
  }
};

let currentUser = loadData("agricycle_active_user", USERS.farmer);

// Maintain role integrity for active user
if (currentUser) {
  const isFarmer = currentUser.role === "generator";
  const roleIcon = isFarmer ? "🌾" : "🛒";
  const roleTitle = isFarmer ? "Farmer" : "Customer";
  const displayName = currentUser.name && currentUser.name !== "Farmer" && currentUser.name !== "Customer"
    ? ` (${currentUser.name})`
    : "";
  if (!currentUser.label || (isFarmer && !currentUser.label.includes("Farmer")) || (!isFarmer && !currentUser.label.includes("Customer"))) {
    currentUser.label = `${roleIcon} ${roleTitle}${displayName}`;
  }
}

// ==========================================================================
// 2. Haversine Formula for Distance Calculation (Matching Backend)
// ==========================================================================
function isValidGpsCoordPair(lat, lng) {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") {
    return false;
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return false;
  if (nLat === 0 && nLng === 0) return false;
  return true;
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (!isValidGpsCoordPair(lat1, lon1) || !isValidGpsCoordPair(lat2, lon2)) {
    return null;
  }
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);
  const R = 6371; // Earth radius in km
  const dLat = (nLat2 - nLat1) * (Math.PI / 180);
  const dLon = (nLon2 - nLon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(nLat1 * (Math.PI / 180)) *
      Math.cos(nLat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function formatListingDistance(distanceKm) {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(Number(distanceKm))) {
    return "Distance unavailable";
  }
  return `${Number(distanceKm).toFixed(2)} km away`;
}

function formatPlaceAndCoords(placeName, lat, lng) {
  const cleanPlace = typeof placeName === "string" ? placeName.trim() : "";
  if (!isValidGpsCoordPair(lat, lng)) {
    return cleanPlace || "Location unavailable";
  }
  const coordStr = `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`;
  if (!cleanPlace) return `GPS (${coordStr})`;
  if (cleanPlace.includes(coordStr)) return cleanPlace;
  if (/^gps[:\s(]/i.test(cleanPlace)) return cleanPlace;
  return `${cleanPlace} (${coordStr})`;
}

function requestCurrentDeviceGps(onSuccess, onError) {
  if (!navigator.geolocation) {
    onError({ code: 0, message: "Geolocation is not supported by your browser." });
    return;
  }
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    onError({
      code: 1,
      message: "Browser geolocation requires HTTPS or http://localhost:5000. Please open AgriCycle on localhost:5000 or HTTPS."
    });
    return;
  }
  navigator.geolocation.getCurrentPosition(
    onSuccess,
    err => {
      if (err && (err.code === 2 || err.code === 3)) {
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          onError,
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 }
        );
      } else {
        onError(err);
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

async function reverseGeocodePlaceName(lat, lng) {
  if (!isValidGpsCoordPair(lat, lng)) return "";
  try {
    const res = await fetch(
      `${window.getAgriCycleApiBase()}/api/auth/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
      { signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(3500) : undefined }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.placeName) return String(data.placeName).trim();
    }
  } catch (_) {}
  return "";
}

// Compute distance from current user
listings.forEach(item => {
  item.distanceKm = calculateDistanceKm(currentUser.lat, currentUser.lng, item.lat, item.lng);
});

/**
 * Normalizes a backend Listing document into the UI card/table format.
 */
function normalizeBackendListing(item) {
  const coords = Array.isArray(item.location?.coordinates) ? item.location.coordinates : [];
  const rawLng = coords.length === 2 ? coords[0] : item.lng;
  const rawLat = coords.length === 2 ? coords[1] : item.lat;
  const hasValidCoords = isValidGpsCoordPair(rawLat, rawLng);
  const lng = hasValidCoords ? Number(rawLng) : null;
  const lat = hasValidCoords ? Number(rawLat) : null;
  const wasteType = item.wasteType || item.cropCategory || item.name || "Agricultural Residue";
  const price = Number(item.pricePerKg ?? item.price ?? 0);
  const isFree = Boolean(item.isFree || price === 0);
  const grade = item.qualityGrade || "Grade A (High)";

  const firstImg = Array.isArray(item.images) ? item.images[0] : null;
  const resolvedImg = (firstImg && typeof firstImg === "object" ? firstImg.url : firstImg) || item.image || "";

  return {
    id: item._id || item.id,
    _id: item._id || item.id,
    name: item.title ? item.title.replace(/\s+Batch$/i, "") : wasteType,
    cropCategory: wasteType,
    quantity: Number(item.quantityKg ?? item.quantity ?? 0),
    availableQuantity: Number(item.availableQuantityKg ?? item.availableQuantity ?? item.quantityKg ?? 0),
    location: item.location?.address || item.location?.city || (typeof item.location === "string" ? item.location : "Karnataka"),
    state: item.location?.state || "Karnataka",
    lat,
    lng,
    type: isFree ? "Free" : (item.type || "Sell"),
    price,
    farmerName: item.generator?.name || item.farmerName || "AgriCycle Farmer",
    farmerContact: item.generator?.phone || item.farmerContact || "+91 98765 43210",
    generatorId: item.generator?._id || item.generator || null,
    emoji: getCategoryEmoji(wasteType),
    image: resolvedImg,
    verified: !grade.toLowerCase().includes("pending"),
    qualityGrade: grade,
    moisture: item.moisturePercentage ?? item.moisture ?? null,
    distanceKm: calculateDistanceKm(currentUser.lat, currentUser.lng, lat, lng),
    dateAdded: (item.createdAt || new Date().toISOString()).split("T")[0]
  };
}

/**
 * Normalizes a backend Exchange document into the requests/dashboard UI format.
 */
function normalizeBackendExchange(ex) {
  const listingObj = ex.listing && typeof ex.listing === "object" ? ex.listing : {};
  const genObj = ex.generator && typeof ex.generator === "object" ? ex.generator : {};
  const utilObj = ex.utilizer && typeof ex.utilizer === "object" ? ex.utilizer : {};
  const utilLoc = utilObj.location && typeof utilObj.location === "object" ? utilObj.location : {};
  const hasUtilCoords = isValidGpsCoordPair(utilLoc.lat ?? ex.utilizerLat, utilLoc.lng ?? ex.utilizerLng);
  const utilizerLat = hasUtilCoords ? Number(utilLoc.lat ?? ex.utilizerLat) : null;
  const utilizerLng = hasUtilCoords ? Number(utilLoc.lng ?? ex.utilizerLng) : null;
  const utilizerLocation = (utilLoc.address || utilLoc.city || ex.utilizerLocation || "").trim();
  const material = listingObj.title || listingObj.wasteType || ex.material || "Agricultural Residue";
  const loc = listingObj.location?.address || listingObj.location?.city || ex.location || "";
  const pickupRaw = ex.proposedPickupDate || ex.proposedDate || new Date().toISOString();

  return {
    id: ex._id || ex.id,
    _id: ex._id || ex.id,
    listingId: listingObj._id || ex.listing || ex.listingId,
    material,
    quantity: Number(ex.quantityKg ?? ex.quantity ?? 0),
    unitPrice: Number(ex.unitPrice ?? listingObj.pricePerKg ?? 0),
    totalAmount: Number(ex.totalAmount ?? 0),
    generator: genObj.name ? `${genObj.name} (Farmer)` : (ex.generatorName || "AgriCycle Farmer"),
    generatorId: genObj._id || (typeof ex.generator === "string" ? ex.generator : null),
    utilizer: utilObj.name ? `${utilObj.name} (Customer)` : (ex.utilizerName || "AgriCycle Buyer"),
    utilizerId: utilObj._id || (typeof ex.utilizer === "string" ? ex.utilizer : null),
    utilizerLocation,
    utilizerLat,
    utilizerLng,
    status: ex.status || "pending",
    proposedDate: String(pickupRaw).split("T")[0],
    deliveryMethod: ex.deliveryMethod || "self_pickup",
    location: loc,
    notes: ex.notes || "",
    proposedPricePerKg: ex.proposedPricePerKg,
    messages: Array.isArray(ex.messages) ? ex.messages : [],
    rating: ex.rating || null
  };
}

window.agricycleDataMode = {
  listingsLive: false,
  exchangesLive: false,
};

function isSampleRecord(id) {
  const s = String(id || "");
  return s.startsWith("lst_") || s.startsWith("REQ-") || s.startsWith("ana_");
}

function renderDataModeBanner(isLive, label) {
  const badgeStyle = isLive
    ? "background:rgba(43,119,74,0.12);color:var(--green);border:1px solid rgba(43,119,74,0.28);"
    : "background:rgba(217,119,6,0.12);color:#b45309;border:1px solid rgba(217,119,6,0.35);";
  const text = isLive
    ? `🟢 Live Backend Data — ${label}`
    : `🟡 Sample / Offline Demo Data — ${label} (showing cached/sample records because backend or sign-in is offline)`;
  return `<div style="${badgeStyle}padding:10px 14px;border-radius:10px;font-size:12.5px;font-weight:600;margin-bottom:16px">${text}</div>`;
}

/**
 * Refreshes the active signed-in user's profile and GPS coordinates from /api/auth/me.
 */
async function syncCurrentUserFromBackend(onUpdated) {
  const token = window.getValidAgriCycleToken?.();
  if (!token) return false;
  try {
    const res = await fetch(`${window.getAgriCycleApiBase()}/api/auth/me`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (!res.ok) return false;
    const payload = await res.json();
    const authUser = payload?.user;
    if (payload?.success && authUser) {
      const hasValidLoc = isValidGpsCoordPair(authUser.location?.lat, authUser.location?.lng);
      currentUser.id = authUser._id || currentUser.id;
      currentUser.name = authUser.name || currentUser.name;
      currentUser.role = authUser.role || currentUser.role;
      currentUser.location = authUser.location?.address || currentUser.location;
      currentUser.lat = hasValidLoc ? Number(authUser.location.lat) : null;
      currentUser.lng = hasValidLoc ? Number(authUser.location.lng) : null;
      saveData("agricycle_active_user", currentUser);
      if (typeof onUpdated === "function") onUpdated();
      return true;
    }
  } catch (_) {}
  return false;
}

/**
 * Fetches live marketplace listings from the backend and updates local cache.
 */
async function syncListingsFromBackend(onUpdated) {
  try {
    const res = await fetch(`${window.getAgriCycleApiBase()}/api/listings?limit=100`);
    if (!res.ok) return false;
    const payload = await res.json();
    if (payload?.success && Array.isArray(payload.data)) {
      listings = payload.data.map(normalizeBackendListing);
      window.agricycleDataMode.listingsLive = true;
      saveData("agricycle_listings", listings);
      if (typeof onUpdated === "function") onUpdated();
      return true;
    }
  } catch (_) {
    // Keep localStorage fallback when backend is offline
  }
  return false;
}

/**
 * Fetches live exchange requests for the signed-in user from the backend.
 */
async function syncExchangesFromBackend(onUpdated) {
  const token = window.getValidAgriCycleToken();
  if (!token) return false;
  try {
    const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/my`, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (!res.ok) return false;
    const payload = await res.json();
    if (payload?.success && Array.isArray(payload.data)) {
      requests = payload.data.map(normalizeBackendExchange);
      window.agricycleDataMode.exchangesLive = true;
      saveData("agricycle_requests", requests);
      if (typeof onUpdated === "function") onUpdated();
      return true;
    }
  } catch (_) {
    // Keep localStorage fallback when backend is offline
  }
  return false;
}

// ==========================================================================
// 3. UI Helper Utilities (Toast, Nav, Role Toggle)
// ==========================================================================
const toastEl = document.getElementById("toast");
function showToast(message, type = "info") {
  if (!toastEl) return;
  const translated = typeof window.translateAgriCycleMessage === "function"
    ? window.translateAgriCycleMessage(message)
    : message;
  const icon = type === "success" ? "✓" : type === "error" ? "⚠" : "ℹ";
  toastEl.innerHTML = `<span>${icon}</span> <span>${translated}</span>`;
  toastEl.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toastEl.classList.remove("show"), 3200);
}

// Setup Mobile Navigation Toggle
const menuToggle = document.getElementById("menuToggle");
const navEl = document.getElementById("nav");
if (menuToggle && navEl) {
  menuToggle.addEventListener("click", () => navEl.classList.toggle("open"));
}

// Setup User Identity Badge in Topbar (locked to authenticated role with running name ticker)
function setupRoleSwitcher() {
  const roleBadge = document.getElementById("roleSwitcherBtn");
  if (!roleBadge) return;

  function updateRoleDisplay() {
    const isAdmin = currentUser.role === "admin";
    const isFarmer = currentUser.role === "generator";
    const roleIcon = isAdmin ? "🛡️" : (isFarmer ? "🌾" : "🛒");
    const roleTitle = isAdmin ? "Admin" : (isFarmer ? "Farmer" : "Customer");
    const rawName = currentUser.name && !["Farmer", "Customer", "Admin"].includes(currentUser.name)
      ? currentUser.name
      : "";

    if (rawName) {
      roleBadge.innerHTML = `
        <span class="role-dot"></span>
        <span class="role-type-tag">${roleIcon} ${roleTitle}</span>
        <span class="role-divider">|</span>
        <span class="role-marquee-container" title="Edit Profile: ${rawName}">
          <span class="role-marquee-track">
            <span class="role-marquee-item">${rawName}</span>
            <span class="role-marquee-spacer">•</span>
            <span class="role-marquee-item">${rawName}</span>
            <span class="role-marquee-spacer">•</span>
          </span>
        </span>
      `;
    } else {
      roleBadge.innerHTML = `<span class="role-dot"></span><span class="role-type-tag">${roleIcon} ${roleTitle}</span>`;
    }
    roleBadge.setAttribute("title", `Profile: ${currentUser.name || roleTitle} (${roleTitle}) — click to edit`);
  }
  updateRoleDisplay();
  window.refreshRoleBadgeDisplay = updateRoleDisplay;

  roleBadge.addEventListener("click", () => {
    if (typeof window.openProfileModal === "function") {
      window.openProfileModal();
    } else {
      const roleTitle = currentUser.role === "admin" ? "Admin" : (currentUser.role === "generator" ? "Farmer" : "Customer");
      showToast(`Active User: ${currentUser.name || roleTitle} (${roleTitle})`, "info");
    }
  });
}
setupRoleSwitcher();

// Global Sign Out handler
function handleSignOut(event) {
  if (event) event.preventDefault();
  localStorage.removeItem("agricycle_token");
  localStorage.removeItem("agricycle_active_user");
  if (typeof showToast === "function") {
    showToast("Signed out successfully. Returning to sign-in...", "info");
  }
  setTimeout(() => {
    window.location.href = "index.html";
  }, 350);
}
window.handleSignOut = handleSignOut;

// Setup Auth Button in Topbar (Always ensure Sign Out on interior pages)
function setupAuthButton() {
  const authBtns = document.querySelectorAll(".topbar-actions a, #authNavBtn");
  authBtns.forEach(btn => {
    const text = btn.textContent.trim().toLowerCase();
    if (text === "sign in" || text === "sign out" || btn.id === "authNavBtn") {
      btn.id = "authNavBtn";
      btn.textContent = "Sign Out";
      btn.href = "index.html";
      btn.classList.add("btn-signout");
      btn.title = "Click to Sign Out of AgriCycle";
      btn.onclick = handleSignOut;
    }
  });
}
setupAuthButton();


// ==========================================================================
// 4. Browse Waste Page & Leaflet Map Integration
// ==========================================================================
let leafletMap = null;
let mapMarkers = [];

function initBrowsePage() {
  const grid = document.getElementById("listingGrid");
  if (!grid) return;

  const searchInput = document.getElementById("searchInput");
  const locationInput = document.getElementById("locationInput");
  const sortSelect = document.getElementById("sortSelect");
  const searchBtn = document.getElementById("searchBtn");
  const typeBoxes = document.querySelectorAll('input[name="type"]');
  const verifiedOnly = document.getElementById("verifiedOnly");
  const maxDistanceSlider = document.getElementById("maxDistanceSlider");
  const distanceValueLabel = document.getElementById("distanceValueLabel");
  const resultsCount = document.getElementById("resultsCount");
  const emptyState = document.getElementById("emptyState");

  // View mode switcher: Cards vs Map vs Split
  const viewBtns = document.querySelectorAll(".view-btn");
  const mapWrap = document.getElementById("mapWrap");

  viewBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      viewBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const mode = btn.dataset.view;
      if (mode === "cards") {
        if (mapWrap) mapWrap.classList.add("hidden");
        grid.classList.remove("hidden");
      } else if (mode === "map") {
        if (mapWrap) mapWrap.classList.remove("hidden");
        grid.classList.add("hidden");
        if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 200);
      } else {
        // split view
        if (mapWrap) mapWrap.classList.remove("hidden");
        grid.classList.remove("hidden");
        if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 200);
      }
    });
  });

  if (maxDistanceSlider && distanceValueLabel) {
    maxDistanceSlider.addEventListener("input", () => {
      distanceValueLabel.textContent = `${maxDistanceSlider.value} km`;
      renderListings();
    });
  }

  const customerGpsBtn = document.getElementById("customerUseGpsBtn");
  const customerGpsStatus = document.getElementById("customerGpsStatus");
  let userLocationMarker = null;

  function updateCustomerGpsStatusBanner() {
    if (!customerGpsStatus) return;
    if (currentUser?.role !== "utilizer") {
      customerGpsStatus.textContent = "";
      return;
    }
    if (isValidGpsCoordPair(currentUser?.lat, currentUser?.lng)) {
      customerGpsStatus.style.color = "var(--green)";
      customerGpsStatus.textContent = `✓ ${formatPlaceAndCoords(currentUser.location, currentUser.lat, currentUser.lng)}`;
    } else {
      customerGpsStatus.style.color = "#b45309";
      customerGpsStatus.textContent = "GPS not saved — click 📍 My GPS for distances";
    }
  }

  function updateUserLocationMarker() {
    if (!leafletMap || typeof L === "undefined") return;
    if (userLocationMarker) {
      leafletMap.removeLayer(userLocationMarker);
      userLocationMarker = null;
    }
    if (currentUser?.role === "utilizer" && isValidGpsCoordPair(currentUser?.lat, currentUser?.lng)) {
      const userIcon = L.divIcon({
        className: "user-loc-icon",
        html: `<div style="background:#143d28;color:#fff;border-radius:50%;width:30px;height:30px;display:grid;place-items:center;font-size:16px;border:2px solid #d6ef92;box-shadow:0 4px 10px rgba(0,0,0,0.3)">📍</div>`,
        iconSize: [30, 30]
      });
      userLocationMarker = L.marker([Number(currentUser.lat), Number(currentUser.lng)], { icon: userIcon })
        .addTo(leafletMap)
        .bindPopup(`<b>Your Current Location:</b><br>${formatPlaceAndCoords(currentUser.location, currentUser.lat, currentUser.lng)}`);
    }
  }

  customerGpsBtn?.addEventListener("click", () => {
    showToast("Capturing your GPS location...", "info");
    requestCurrentDeviceGps(
      async pos => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        if (!isValidGpsCoordPair(lat, lng)) {
          showToast("Invalid GPS coordinates received.", "error");
          return;
        }
        const placeName = await reverseGeocodePlaceName(lat, lng);
        const resolvedAddress = placeName || `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        currentUser.lat = lat;
        currentUser.lng = lng;
        currentUser.location = resolvedAddress;
        saveData("agricycle_active_user", currentUser);

        const token = window.getValidAgriCycleToken?.();
        if (token) {
          try {
            const profRes = await fetch(`${window.getAgriCycleApiBase()}/api/auth/profile`, {
              method: "PUT",
              headers: getJsonAuthHeaders(),
              body: JSON.stringify({ location: { address: resolvedAddress, lat, lng } })
            });
            const profData = await profRes.json().catch(() => ({}));
            if (profRes.ok && profData?.user?.location) {
              currentUser.lat = Number(profData.user.location.lat);
              currentUser.lng = Number(profData.user.location.lng);
              currentUser.location = profData.user.location.address || resolvedAddress;
              saveData("agricycle_active_user", currentUser);
            }
          } catch (_) {}
        }
        updateUserLocationMarker();
        updateCustomerGpsStatusBanner();
        renderListings();
        showToast(`GPS saved: ${formatPlaceAndCoords(currentUser.location, currentUser.lat, currentUser.lng)}`, "success");
      },
      err => {
        showToast(err?.message || (err?.code === 1 ? "GPS permission denied." : "Unable to capture GPS location."), "error");
      }
    );
  });

  // Init Leaflet Map if library available
  function setupMap() {
    const mapDiv = document.getElementById("map");
    if (!mapDiv || typeof L === "undefined") return;

    leafletMap = L.map("map").setView([13.8, 75.8], 7);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a>'
    }).addTo(leafletMap);

    updateUserLocationMarker();
  }

  function updateMapMarkers(data) {
    if (!leafletMap || typeof L === "undefined") return;
    mapMarkers.forEach(m => leafletMap.removeLayer(m));
    mapMarkers = [];

    data.forEach(item => {
      if (!isValidGpsCoordPair(item.lat, item.lng)) return;
      const pinHtml = `<div style="background:#fff;border:2px solid #2b774a;border-radius:50%;width:34px;height:34px;display:grid;place-items:center;font-size:18px;box-shadow:0 3px 8px rgba(0,0,0,0.2)">${item.emoji}</div>`;
      const customIcon = L.divIcon({
        className: "custom-crop-marker",
        html: pinHtml,
        iconSize: [34, 34],
        iconAnchor: [17, 34],
        popupAnchor: [0, -32]
      });

      const marker = L.marker([Number(item.lat), Number(item.lng)], { icon: customIcon }).addTo(leafletMap);
      const isCustomerView = currentUser?.role === "utilizer";
      const distLabel = formatListingDistance(item.distanceKm);
      const gpsLocationLabel = formatPlaceAndCoords(item.location, item.lat, item.lng);
      const popupLocationHtml = isCustomerView
        ? `${gpsLocationLabel} (${distLabel})`
        : `${gpsLocationLabel}`;
      const popupContent = `
        <div class="popup-card">
          <h4>${item.emoji} ${item.name}</h4>
          <p class="popup-meta"><b>Qty:</b> ${item.availableQuantity} kg | <b>Price:</b> ${item.type === 'Sell' ? '₹' + item.price + '/kg' : item.type}</p>
          <p class="popup-meta"><b>Location:</b> ${popupLocationHtml}</p>
          <p class="popup-meta"><b>Farmer:</b> ${item.farmerName}</p>
          <button class="btn btn-green btn-sm" onclick="openRequestModal('${item.id}')">Request This Material ↗</button>
        </div>
      `;
      marker.bindPopup(popupContent);
      mapMarkers.push(marker);
    });
  }

  function renderListings() {
    const isCustomerView = currentUser?.role === "utilizer";
    if (customerGpsBtn) {
      customerGpsBtn.style.display = isCustomerView ? "" : "none";
    }
    updateCustomerGpsStatusBanner();
    listings.forEach(item => {
      item.distanceKm = isCustomerView
        ? calculateDistanceKm(currentUser?.lat, currentUser?.lng, item.lat, item.lng)
        : null;
    });

    const q = (searchInput?.value || "").trim().toLowerCase();
    const loc = (locationInput?.value || "").trim().toLowerCase();
    const selectedTypes = [...document.querySelectorAll('input[name="type"]:checked')].map(x => x.value);
    const requireVerified = verifiedOnly?.checked || false;
    const maxDist = maxDistanceSlider ? Number(maxDistanceSlider.value) : 500;

    let filtered = listings.filter(item => {
      const matchQ = !q || item.name.toLowerCase().includes(q) || item.cropCategory.toLowerCase().includes(q) || item.farmerName.toLowerCase().includes(q);
      const matchLoc = !loc || item.location.toLowerCase().includes(loc) || item.state.toLowerCase().includes(loc);
      const matchType = !selectedTypes.length || selectedTypes.includes(item.type);
      const matchVerified = !requireVerified || item.verified;
      const matchDist = !isCustomerView || item.distanceKm === null || item.distanceKm <= maxDist;
      return matchQ && matchLoc && matchType && matchVerified && matchDist;
    });

    const sort = sortSelect?.value || "recommended";
    if (sort === "distance") {
      filtered.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    } else if (sort === "quantity") {
      filtered.sort((a, b) => b.availableQuantity - a.availableQuantity);
    } else if (sort === "price_asc") {
      filtered.sort((a, b) => a.price - b.price);
    } else if (sort === "verified") {
      filtered.sort((a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0));
    }

    if (resultsCount) {
      const modeTag = window.agricycleDataMode.listingsLive ? "Live Backend" : "Sample Demo Data";
      resultsCount.textContent = `Showing ${filtered.length} material listing${filtered.length === 1 ? "" : "s"} across Karnataka (${modeTag})`;
    }
    if (emptyState) {
      emptyState.classList.toggle("hidden", filtered.length > 0);
    }

    grid.innerHTML = "";
    filtered.forEach(item => {
      const card = document.createElement("article");
      card.className = "card";

      const sampleTag = isSampleRecord(item.id)
        ? `<span class="ai-badge" style="background:#fffbeb;color:#b45309;border-color:#fcd34d">Sample Data</span>`
        : "";
      const badgeHtml = (item.verified || sampleTag)
        ? `<div class="card-badge-top">${item.verified ? `<span class="ai-badge">✓ AI Verified (${item.qualityGrade || 'Grade A'})</span>` : ""}${sampleTag}</div>`
        : "";

      const priceDisplay = item.type === "Sell" ? `₹${item.price}<small>/kg</small>` : item.type;
      const pillClass = item.type === "Exchange" ? "exchange" : item.type === "Free" ? "free" : "";

      card.innerHTML = `
        <div class="card-img-wrap">
          ${badgeHtml}
          <div class="card-img">
            ${item.image ? `<img src="${item.image}" alt="${item.name}" loading="lazy" onerror="this.replaceWith('${item.emoji}')">` : item.emoji}
          </div>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3>${item.emoji} ${item.name}</h3>
            <span class="pill ${pillClass}">${item.type}</span>
          </div>
          <p class="meta">
            <span>⚖ <b>${item.availableQuantity} kg</b> available</span>
            ${isCustomerView
              ? `<span>⌖ <b>${formatListingDistance(item.distanceKm)}</b> (${formatPlaceAndCoords(item.location, item.lat, item.lng)})</span>`
              : `<span>📍 <b>${formatPlaceAndCoords(item.location, item.lat, item.lng)}</b></span>`}
          </p>
          <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px">
            Farmer: <b>${item.farmerName}</b> • Moisture: <b>${item.moisture != null ? `${item.moisture}%` : "Unmeasured"}</b>
          </div>
          <div class="card-bottom">
            <strong>${priceDisplay}</strong>
            <button class="btn btn-green btn-sm" onclick="openRequestModal('${item.id}')">Request Material ↗</button>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });

    updateMapMarkers(filtered);
  }

  // Handle URL query parameters (e.g. from AgriBot links: browse.html?search=Paddy%20Straw&id=6614b0000000000000000001)
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const qParam = urlParams.get("search") || urlParams.get("q");
    const locParam = urlParams.get("location") || urlParams.get("loc");
    const idParam = urlParams.get("id");

    if (qParam && searchInput) searchInput.value = qParam;
    if (locParam && locationInput) locationInput.value = locParam;

    setupMap();
    renderListings();
    syncCurrentUserFromBackend(() => {
      updateUserLocationMarker();
      updateCustomerGpsStatusBanner();
      renderListings();
    });
    syncListingsFromBackend(() => {
      renderListings();
      if (idParam) window.openRequestModal?.(idParam);
    });

    if (idParam) {
      setTimeout(() => {
        window.openRequestModal?.(idParam);
      }, 350);
    }
  } catch (_) {
    setupMap();
    renderListings();
    syncListingsFromBackend(renderListings);
  }

  [searchInput, locationInput].forEach(el => el?.addEventListener("input", renderListings));
  sortSelect?.addEventListener("change", renderListings);
  searchBtn?.addEventListener("click", renderListings);
  typeBoxes.forEach(box => box.addEventListener("change", renderListings));
  verifiedOnly?.addEventListener("change", renderListings);
}

// ==========================================================================
// 5. Exchange Request Modal & Submission
// ==========================================================================
let activeListingForModal = null;

function setupRequestModal() {
  const modal = document.getElementById("requestModal");
  if (!modal) return;

  const closeBtn = document.getElementById("modalCloseBtn");
  const form = document.getElementById("requestForm");

  window.openRequestModal = function(listingId) {
    if (!ensureRoleAccess("utilizer", "Submitting Biomass Requests")) return;
    const item = listings.find(x =>
      x.id === listingId ||
      x._id === listingId ||
      (x.id && listingId && String(x.id).toLowerCase() === String(listingId).toLowerCase()) ||
      (x.name && listingId && (listingId.toLowerCase().includes(x.name.toLowerCase()) || x.name.toLowerCase().includes(listingId.toLowerCase())))
    );
    if (!item) return;
    activeListingForModal = item;

    document.getElementById("modalListingTitle").textContent = `${item.emoji} Request: ${item.name}`;
    document.getElementById("modalListingMeta").textContent = `${item.availableQuantity} kg available from ${item.farmerName} (${item.location})`;
    
    const qtyInput = document.getElementById("reqQuantity");
    qtyInput.max = item.availableQuantity;
    qtyInput.value = Math.min(250, item.availableQuantity);

    const priceLabel = document.getElementById("modalUnitPrice");
    const offerInput = document.getElementById("reqProposedPrice");
    if (offerInput) {
      offerInput.value = "";
      offerInput.placeholder = item.type === "Sell" ? `Listed: ₹${item.price}/kg` : "0 (Free/Exchange)";
    }
    if (priceLabel) {
      priceLabel.textContent = item.type === "Sell" ? `₹${item.price} per kg` : item.type;
    }

    calculateModalTotal();
    modal.classList.add("active");
  };

  function calculateModalTotal() {
    const totalEl = document.getElementById("modalTotalCalc");
    if (!totalEl || !activeListingForModal) return;
    const qty = Number(document.getElementById("reqQuantity").value) || 0;
    const offerEl = document.getElementById("reqProposedPrice");
    const hasCustomOffer = offerEl && offerEl.value !== "" && Number(offerEl.value) >= 0;
    const unitRate = hasCustomOffer ? Number(offerEl.value) : Number(activeListingForModal.price || 0);
    if (activeListingForModal.type === "Sell" || hasCustomOffer) {
      const total = qty * unitRate;
      totalEl.textContent = `₹${total.toLocaleString("en-IN")}${hasCustomOffer ? " (Proposed)" : ""}`;
    } else {
      totalEl.textContent = `${activeListingForModal.type} (₹0)`;
    }
  }

  document.getElementById("reqQuantity")?.addEventListener("input", calculateModalTotal);
  document.getElementById("reqProposedPrice")?.addEventListener("input", calculateModalTotal);

  closeBtn?.addEventListener("click", () => modal.classList.remove("active"));
  modal.addEventListener("click", e => {
    if (e.target === modal) modal.classList.remove("active");
  });

  form?.addEventListener("submit", async e => {
    e.preventDefault();
    if (!ensureRoleAccess("utilizer", "Submitting Biomass Requests")) return;
    if (!activeListingForModal) return;

    const requestedQty = Number(document.getElementById("reqQuantity").value);
    const pickupDate = document.getElementById("reqPickupDate").value;
    const deliveryMethod = document.getElementById("reqDeliveryMethod").value;
    const notes = document.getElementById("reqNotes").value.trim();
    const offerRaw = document.getElementById("reqProposedPrice")?.value;
    const proposedPricePerKg = offerRaw !== undefined && offerRaw !== "" ? Number(offerRaw) : undefined;

    if (requestedQty <= 0 || requestedQty > activeListingForModal.availableQuantity) {
      showToast("Invalid quantity requested.", "error");
      return;
    }

    const effectivePickupDate = pickupDate || new Date(Date.now() + 86400000 * 3).toISOString().split("T")[0];
    const token = window.getValidAgriCycleToken();
    const targetListingId = activeListingForModal._id || activeListingForModal.id;

    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({
            listingId: targetListingId,
            quantityKg: requestedQty,
            proposedPickupDate: effectivePickupDate,
            deliveryMethod,
            notes,
            ...(proposedPricePerKg !== undefined ? { proposedPricePerKg } : {})
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not submit exchange request.", "error");
          return;
        }
        const savedReq = data?.data ? normalizeBackendExchange(data.data) : null;
        if (savedReq) {
          requests.unshift(savedReq);
          saveData("agricycle_requests", requests);
        }
        activeListingForModal.availableQuantity -= requestedQty;
        saveData("agricycle_listings", listings);
        modal.classList.remove("active");
        form.reset();
        showToast(`Exchange request ${savedReq?.id || ""} submitted to backend!`, "success");
        setTimeout(() => {
          if (confirm("Request created! Would you like to view your requests table now?")) {
            window.location.href = "requests.html";
          }
        }, 500);
        return;
      } catch (_) {
        // Backend unreachable: fall through to local demo cache below
      }
    }

    const unitPrice = activeListingForModal.type === "Sell" ? activeListingForModal.price : 0;
    const newReq = {
      id: `REQ-00${requests.length + 1}`,
      listingId: targetListingId,
      material: activeListingForModal.name,
      quantity: requestedQty,
      unitPrice: unitPrice,
      totalAmount: unitPrice * requestedQty,
      generator: `${activeListingForModal.farmerName} (Farmer)`,
      utilizer: currentUser.name,
      utilizerLocation: currentUser.location || "",
      utilizerLat: isValidGpsCoordPair(currentUser?.lat, currentUser?.lng) ? Number(currentUser.lat) : null,
      utilizerLng: isValidGpsCoordPair(currentUser?.lat, currentUser?.lng) ? Number(currentUser.lng) : null,
      status: "pending",
      proposedDate: effectivePickupDate,
      deliveryMethod: deliveryMethod,
      location: activeListingForModal.location,
      notes: notes || "Direct request from AgriCycle web portal."
    };

    requests.unshift(newReq);
    saveData("agricycle_requests", requests);

    activeListingForModal.availableQuantity -= requestedQty;
    saveData("agricycle_listings", listings);

    modal.classList.remove("active");
    form.reset();
    showToast(`Exchange request ${newReq.id} saved (offline/guest mode)!`, "success");

    setTimeout(() => {
      if (confirm("Request created! Would you like to view your requests table now?")) {
        window.location.href = "requests.html";
      }
    }, 600);
  });
}
setupRequestModal();

// ==========================================================================
// 6. Responsive Dashboard (Farmer & Utilizer Views)
// ==========================================================================
function initDashboard() {
  const container = document.getElementById("dashboardRoot");
  if (!container) return;

  const roleTabs = document.querySelectorAll(".role-tab");
  let currentDashboardRole = currentUser.role === "generator" ? "farmer" : "utilizer";

  // Keep active tab pill synced with the signed-in user's role on load
  roleTabs.forEach(t => {
    t.classList.toggle("active", t.dataset.role === currentDashboardRole);
  });

  roleTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const targetRole = tab.dataset.role;
      const requiredBackendRole = targetRole === "farmer" ? "generator" : "utilizer";
      const label = targetRole === "farmer" ? "Farmer Perspective" : "Utilizer (Customer) Perspective";
      if (!ensureRoleAccess(requiredBackendRole, label)) {
        return;
      }
      roleTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      currentDashboardRole = targetRole;
      renderDashboard();
    });
  });

  window.renderDashboard = function() {
    // Calculate aggregated metrics from completed exchanges only (no artificial demo baseline inflation)
    const totalListings = listings.length;
    const completedRequests = requests.filter(r => r.status === "completed");
    const totalDivertedKg = completedRequests.reduce((sum, r) => sum + Number(r.quantity || 0), 0);

    const pendingRequests = requests.filter(r => r.status === "pending").length;
    const co2SavedKg = Math.round(totalDivertedKg * 1.45); // Fixed-factor estimate: 1.45 kg CO2e per kg straw not burned
    const revenueGenerated = completedRequests.reduce((sum, r) => sum + Number(r.totalAmount || 0), 0);
    const isLiveDashboard = window.agricycleDataMode.listingsLive && window.agricycleDataMode.exchangesLive;

    // Crop Distribution Data
    const cropTotals = {};
    listings.forEach(l => {
      cropTotals[l.cropCategory] = (cropTotals[l.cropCategory] || 0) + l.quantity;
    });

    const cropBarsHtml = Object.entries(cropTotals)
      .map(([name, kg]) => {
        const pct = Math.min(100, Math.round((kg / 5000) * 100));
        return `
          <div class="crop-bar-row">
            <div class="crop-bar-info"><span>${name}</span><span>${kg} kg (${pct}%)</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      })
      .join("");

    // Farmer view vs Utilizer view specific content
    let roleSpecificHtml = "";

    if (currentDashboardRole === "farmer") {
      // Farmer View: Listings manager + Incoming Requests
      const myListings = listings; // in demo, show all with delete/status control
      const incomingReqs = requests;

      roleSpecificHtml = `
        <div class="dashboard-visuals-grid">
          <div class="chart-card">
            <h3>🌾 Crop Residue Inventory Breakdown <small>Total ${listings.reduce((a,b)=>a+b.quantity,0)} kg registered</small></h3>
            <div class="crop-bars">${cropBarsHtml}</div>
          </div>
          <div class="chart-card">
            <h3>♻️ Exchange Fulfillment Ratio</h3>
            <div class="donut-preview">
              <div class="donut-circle">
                <div class="donut-hole">
                  <strong>84%</strong>
                  <span>Reused</span>
                </div>
              </div>
              <div class="legend-list">
                <div class="legend-item"><span class="legend-color" style="background:var(--green)"></span> Paddy Straw (42%)</div>
                <div class="legend-item"><span class="legend-color" style="background:var(--lime)"></span> Coconut Husk (26%)</div>
                <div class="legend-item"><span class="legend-color" style="background:var(--sky)"></span> Bagasse (17%)</div>
                <div class="legend-item"><span class="legend-color" style="background:var(--amber)"></span> Others (15%)</div>
              </div>
            </div>
          </div>
        </div>

        <div class="section-head">
          <div>
            <span class="eyebrow">FARMER CONTROL PANEL</span>
            <h2>My Active Waste Listings</h2>
          </div>
          <a class="btn btn-green btn-sm" href="list-waste.html">+ New Waste Listing</a>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Crop & Title</th>
                <th>Available / Total</th>
                <th>Price / Type</th>
                <th>Location</th>
                <th>AI Grade</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${myListings.map(l => `
                <tr>
                  <td><b>${l.emoji} ${l.name}</b></td>
                  <td>${l.availableQuantity} / ${l.quantity} kg</td>
                  <td>${l.type === 'Sell' ? '₹' + l.price + '/kg' : l.type}</td>
                  <td>${l.location}</td>
                  <td><span class="pill ${l.verified ? '' : 'exchange'}">${l.qualityGrade}</span></td>
                  <td>
                    <button class="btn btn-outline btn-sm" onclick="deleteListing('${l.id}')">Delete</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>

        <div class="section-head" style="margin-top:36px">
          <div>
            <span class="eyebrow">AI QUALITY ASSESSMENTS & INTELLIGENT VALUATION</span>
            <h2>Batch Quality Assessment History</h2>
            <p>Certified visual inspections, 100-point scores, and circular value estimates generated by Google Gemini & Python Quality Engine.</p>
          </div>
          <a class="btn btn-green btn-sm" href="list-waste.html">🔬 New Quality Assessment</a>
        </div>

        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Residue & Date</th>
                <th>Visual Condition</th>
                <th>Certified Grade</th>
                <th>Quality Score</th>
                <th>Valuation Estimate</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${analyses.length === 0 ? `
                <tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px">No AI quality assessments yet. <a href="list-waste.html" style="color:var(--green);font-weight:700">Run an assessment ➔</a></td></tr>
              ` : analyses.map(a => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px">
                      <img src="${a.imageUrl || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80'}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;border:1px solid var(--line)" alt="${a.wasteCategory}">
                      <div>
                        <b>${a.wasteCategory}</b>
                        <div style="font-size:11px;color:var(--muted)">${new Date(a.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style="font-size:12px"><b>${a.visualObservations?.visibleCondition || 'Good'}</b> condition</div>
                    <div style="font-size:11px;color:var(--muted)">${a.visualObservations?.colour || 'Standard'} • Dam: ${a.visualObservations?.visibleDamage || 'Low'}</div>
                  </td>
                  <td>
                    <span class="obs-badge ${a.qualityGrade === 'A' ? 'grade-a' : a.qualityGrade === 'B' ? 'grade-b' : 'grade-c'}">Grade ${a.qualityGrade}</span>
                  </td>
                  <td>
                    <div style="font-weight:800;color:var(--forest)">${a.qualityScore}/100</div>
                    <div style="font-size:11px;color:var(--muted)">${a.completenessPercentage || 100}% verified</div>
                  </td>
                  <td>
                    <div style="font-weight:800;color:var(--green)">₹${Number(a.valuation?.estimatedTotalPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                    <div style="font-size:11px;color:var(--muted)">₹${Number(a.valuation?.estimatedPricePerKg || 0).toFixed(2)}/kg • ${a.farmerInputs?.quantityKg || a.quantityKg || 0} kg</div>
                  </td>
                  <td>
                    <span class="pill ${a.publishedListingId ? '' : 'exchange'}">${a.publishedListingId ? '✓ Published' : 'Draft'}</span>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px">
                      <button class="btn btn-outline btn-sm" onclick="openAnalysisModal('${a.id || a._id}')">View</button>
                      ${!a.publishedListingId ? `<button class="btn btn-green btn-sm" onclick="quickPublishAnalysis('${a.id || a._id}')">Publish</button>` : ''}
                      <button class="btn btn-outline btn-sm" onclick="deleteAnalysis('${a.id || a._id}')" title="Delete">🗑</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    } else {
      // Utilizer View: Smart Proximity Recommendations + Outbound Requests
      // Proximity score matching (using Haversine)
      listings.forEach(item => {
        item.distanceKm = calculateDistanceKm(currentUser?.lat, currentUser?.lng, item.lat, item.lng);
      });
      const recommendations = [...listings].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)).slice(0, 4);

      roleSpecificHtml = `
        <div class="section-head">
          <div>
            <span class="eyebrow">PROXIMITY MATCHING ALGORITHM (HAVERSINE)</span>
            <h2>Top Recommended Biomass Near You</h2>
            <p>Calculated for ${currentUser.location} based on travel distance and quality purity.</p>
          </div>
          <a class="btn btn-outline btn-sm" href="browse.html">View All on Map ↗</a>
        </div>

        <div class="cards" style="margin-bottom:40px">
          ${recommendations.map(item => {
            const matchScore = item.distanceKm != null ? Math.max(70, Math.min(99, Math.round(100 - item.distanceKm))) : 80;
            return `
              <article class="card">
                <div class="card-img-wrap">
                  <div class="card-badge-top">
                    <span class="ai-badge" style="background:var(--green)">⚡ ${matchScore}% Match</span>
                    ${item.verified ? '<span class="ai-badge">✓ Verified</span>' : ''}
                  </div>
                  <div class="card-img">
                    ${item.image ? `<img src="${item.image}" alt="${item.name}">` : item.emoji}
                  </div>
                </div>
                <div class="card-body">
                  <div class="card-title-row">
                    <h3>${item.emoji} ${item.name}</h3>
                    <span class="pill ${item.type === 'Exchange' ? 'exchange' : item.type === 'Free' ? 'free' : ''}">${item.type}</span>
                  </div>
                  <p class="meta">
                    <span>⌖ <b>${formatListingDistance(item.distanceKm)}</b></span>
                    <span>⚖ <b>${item.availableQuantity} kg</b> available</span>
                  </p>
                  <p style="font-size:11.5px;color:var(--muted);margin-bottom:12px">${item.farmerName} • Moisture ${item.moisture != null ? `${item.moisture}%` : "Unmeasured"}</p>
                  <button class="btn btn-green btn-sm" style="width:100%" onclick="openRequestModal('${item.id}')">Instant Request ↗</button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      `;
    }

    container.innerHTML = `
      ${renderDataModeBanner(isLiveDashboard, "Completed-exchange KPIs & fixed-factor CO₂e estimates")}
      <div class="dashboard-kpi-grid">
        <div class="kpi-card emerald">
          <div class="kpi-icon">♻️</div>
          <div class="kpi-value">${totalDivertedKg.toLocaleString()} kg</div>
          <div class="kpi-label">Biomass Diverted (Completed Only)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon">🌾</div>
          <div class="kpi-value">${totalListings}</div>
          <div class="kpi-label">Active Regional Listings</div>
        </div>
        <div class="kpi-card amber">
          <div class="kpi-icon">⏳</div>
          <div class="kpi-value">${pendingRequests}</div>
          <div class="kpi-label">Pending Exchange Approvals</div>
        </div>
        <div class="kpi-card sky">
          <div class="kpi-icon">🌱</div>
          <div class="kpi-value">~${co2SavedKg.toLocaleString()} kg</div>
          <div class="kpi-label">Est. CO₂ Avoided (1.45× factor)</div>
        </div>
      </div>

      ${roleSpecificHtml}
    `;
  };

  window.deleteListing = async function(id) {
    if (!ensureRoleAccess("generator", "Listing Management")) return;
    if (!confirm("Are you sure you want to delete this listing?")) return;
    const token = window.getValidAgriCycleToken();
    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/listings/${id}`, {
          method: "DELETE",
          headers: getJsonAuthHeaders()
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && res.status !== 404) {
          showToast(data.message || "Could not delete listing.", "error");
          return;
        }
      } catch (_) {
        // Offline fallback
      }
    }
    listings = listings.filter(l => l.id !== id && l._id !== id);
    saveData("agricycle_listings", listings);
    showToast("Listing removed successfully.", "info");
    renderDashboard();
  };

  window.openAnalysisModal = function(id) {
    const a = analyses.find(x => (x.id === id || x._id === id));
    if (!a) return;

    const modal = document.getElementById("analysisDetailModal");
    const content = document.getElementById("modalReportContent");
    if (!modal || !content) return;

    const b = a.scoreBreakdown || { visualScore: 30, damageScore: 25, contaminationScore: 25, moistureScore: 20 };
    const recsHtml = (a.recommendations || []).map(r => `
      <div class="rec-card" style="padding:12px;margin-bottom:8px">
        <div class="rec-title-row" style="margin-bottom:4px">
          <strong style="font-size:13px">${r.application}</strong>
          <span class="obs-badge ${r.priority === 'High' ? 'grade-a' : 'grade-b'}">${r.priority}</span>
        </div>
        <p style="font-size:12px;color:var(--muted);margin:0">${r.description}</p>
      </div>
    `).join("");

    content.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px">
        <div>
          <span class="report-badge-pill">AgriCycle Certified AI Quality Report</span>
          <h2 style="font-size:20px;color:var(--forest);margin-top:6px">${a.wasteCategory}</h2>
          <p style="font-size:12px;color:var(--muted);margin:0">Assessed on ${new Date(a.createdAt).toLocaleString("en-IN")} • ${a.rulesVersion || 'Rules v1.0.0'}</p>
        </div>
        <div class="grade-stamp ${a.qualityGrade === 'B' ? 'grade-b' : a.qualityGrade === 'C' ? 'grade-c' : ''}" style="width:54px;height:54px;font-size:24px">${a.qualityGrade}</div>
      </div>

      <div style="display:grid;grid-template-columns:120px 1fr;gap:16px;margin-bottom:16px;background:var(--paper);padding:14px;border-radius:var(--radius-md);border:1px solid var(--line)">
        <img src="${a.imageUrl || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80'}" style="width:100%;height:100px;object-fit:cover;border-radius:6px;border:1px solid var(--line)" alt="${a.wasteCategory}">
        <div>
          <div style="font-size:22px;font-weight:900;color:var(--forest)">${a.qualityScore} <small style="font-size:13px;font-weight:600;color:var(--muted)">/ 100 Quality Score</small></div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">Completeness: <b>${a.completenessPercentage || 100}%</b> ${a.completenessPercentage < 100 ? '(Moisture unmeasured)' : ''}</div>
          <div style="font-size:12px">
            <span>Color: <b>${a.visualObservations?.colour || 'Standard'}</b></span> • 
            <span>Damage: <b>${a.visualObservations?.visibleDamage || 'Low'}</b></span> • 
            <span>Contamination: <b>${a.visualObservations?.visibleContamination || 'Low'}</b></span>
          </div>
          <div style="font-size:12px;margin-top:4px">
            <span>Fungal / Mould: <b>${a.visualObservations?.fungalGrowth || 'Not detected'}</b></span> • 
            <span>Storage: <b>${a.farmerInputs?.storageCondition || 'Covered'}</b></span>
          </div>
        </div>
      </div>

      <h4 style="font-size:13px;font-weight:800;color:var(--forest);margin-bottom:8px">Score Component Breakdown</h4>
      <div class="score-breakdown-list" style="margin-bottom:16px">
        <div class="score-row"><span class="score-name">Visible Condition</span><div class="score-bar-bg"><div class="score-bar-fill" style="width:${(b.visualScore/30)*100}%"></div></div><span class="score-value">${b.visualScore}/30</span></div>
        <div class="score-row"><span class="score-name">Damage Assessment</span><div class="score-bar-bg"><div class="score-bar-fill" style="width:${(b.damageScore/25)*100}%"></div></div><span class="score-value">${b.damageScore}/25</span></div>
        <div class="score-row"><span class="score-name">Contamination Cleanness</span><div class="score-bar-bg"><div class="score-bar-fill" style="width:${(b.contaminationScore/25)*100}%"></div></div><span class="score-value">${b.contaminationScore}/25</span></div>
        <div class="score-row"><span class="score-name">Moisture & Storage</span><div class="score-bar-bg"><div class="score-bar-fill" style="width:${b.moistureScore !== null ? (b.moistureScore/20)*100 : 0}%"></div></div><span class="score-value">${b.moistureScore !== null ? b.moistureScore + '/20' : 'Unknown'}</span></div>
      </div>

      <h4 style="font-size:13px;font-weight:800;color:var(--forest);margin-bottom:8px">Recommended Circular Applications</h4>
      <div style="max-height:160px;overflow-y:auto;margin-bottom:16px">${recsHtml}</div>

      <div class="valuation-banner" style="margin-bottom:16px;padding:14px">
        <div>
          <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#d3e6db">Intelligent Valuation</span>
          <div class="valuation-total" style="font-size:22px">₹${Number(a.valuation?.estimatedTotalPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div style="font-size:12px;color:#e8f5ed">₹${Number(a.valuation?.estimatedPricePerKg || 0).toFixed(2)}/kg for ${Number(a.farmerInputs?.quantityKg || a.quantityKg || 0).toLocaleString()} kg</div>
          <div class="valuation-basis" style="font-size:11px;margin-top:4px">${a.valuation?.valuationBasis || 'Benchmark reference pricing'}</div>
        </div>
      </div>

      <div style="display:flex;gap:10px;justify-content:flex-end">
        ${!a.publishedListingId ? `<button type="button" class="btn btn-green btn-sm" onclick="quickPublishAnalysis('${a.id || a._id}'); closeAnalysisModal();">🚀 Publish to Marketplace</button>` : `<span class="pill" style="align-self:center">✓ Listed on Marketplace</span>`}
        <button type="button" class="btn btn-outline btn-sm" onclick="closeAnalysisModal()">Close</button>
      </div>
    `;

    modal.classList.add("active");
  };

  window.closeAnalysisModal = function() {
    const modal = document.getElementById("analysisDetailModal");
    if (modal) modal.classList.remove("active");
  };

  window.quickPublishAnalysis = function(id) {
    if (!ensureRoleAccess("generator", "Publishing Waste Listings")) return;
    const a = analyses.find(x => (x.id === id || x._id === id));
    if (!a) return;

    const lat = isValidGpsCoordPair(a.lat, a.lng) ? Number(a.lat) : null;
    const lng = isValidGpsCoordPair(a.lat, a.lng) ? Number(a.lng) : null;
    if (!isValidGpsCoordPair(lat, lng)) {
      showToast("GPS coordinates are required to publish this report. Please open List Waste and click 📍 GPS.", "error");
      return;
    }

    const newListing = {
      id: `lst_ai_${Date.now()}`,
      name: a.wasteCategory,
      cropCategory: a.wasteCategory,
      quantity: a.farmerInputs?.quantityKg || a.quantityKg || 1000,
      availableQuantity: a.farmerInputs?.quantityKg || a.quantityKg || 1000,
      location: a.farmerInputs?.location || a.location || "GPS Verified Location",
      state: "Karnataka",
      lat,
      lng,
      type: "Sell",
      price: a.valuation?.estimatedPricePerKg || 2.0,
      farmerName: currentUser.name || "Thanush Kunder",
      farmerContact: currentUser.phone || "+91 7795117065",
      emoji: getCategoryEmoji(a.wasteCategory),
      image: a.imageUrl || "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80",
      verified: true,
      qualityGrade: `Grade ${a.qualityGrade} (${a.qualityScore}/100)`,
      moisture: a.farmerInputs?.moisturePercentage,
      dateAdded: new Date().toISOString().split("T")[0]
    };

    listings.unshift(newListing);
    saveData("agricycle_listings", listings);

    a.publishedListingId = newListing.id;
    saveData("agricycle_analyses", analyses);

    showToast(`Published ${a.wasteCategory} Grade ${a.qualityGrade} to marketplace!`, "success");
    renderDashboard();
  };

  window.deleteAnalysis = function(id) {
    if (!confirm("Are you sure you want to delete this assessment report?")) return;
    analyses = analyses.filter(x => (x.id !== id && x._id !== id));
    saveData("agricycle_analyses", analyses);
    showToast("Assessment report removed.", "info");
    renderDashboard();
  };

  renderDashboard();
  syncListingsFromBackend(renderDashboard);
  syncExchangesFromBackend(renderDashboard);
}

// ==========================================================================
// 7. Request Management Page (`requests.html`)
// ==========================================================================
function initRequestsPage() {
  const tableBody = document.querySelector("#requestsTable tbody");
  if (!tableBody) return;

  const searchInput = document.getElementById("requestSearch");
  const filterTabs = document.querySelectorAll(".status-tab");
  let activeStatusFilter = "all";

  filterTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      filterTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      activeStatusFilter = tab.dataset.status;
      renderRequests();
    });
  });

  window.renderRequests = function() {
    const q = (searchInput?.value || "").trim().toLowerCase();

    let filtered = requests.filter(r => {
      const matchQ = !q || r.id.toLowerCase().includes(q) || r.material.toLowerCase().includes(q) || r.generator.toLowerCase().includes(q) || r.utilizer.toLowerCase().includes(q);
      const matchStatus = activeStatusFilter === "all" || r.status === activeStatusFilter;
      return matchQ && matchStatus;
    });

    if (filtered.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--muted)">No exchange requests found for this filter.</td></tr>`;
      return;
    }

    tableBody.innerHTML = filtered.map(r => {
      const statusClass = r.status === "completed" || r.status === "accepted" ? "done" : r.status === "in_transit" ? "in_transit" : r.status === "rejected" || r.status === "cancelled" ? "rejected" : "";

      // Action buttons based on current state and authenticated user role
      const token = window.getValidAgriCycleToken();
      const isBuyerRole = token && currentUser.role === "utilizer";
      let actionsHtml = "";
      if (r.status === "pending") {
        actionsHtml = isBuyerRole
          ? `<button class="btn btn-danger btn-sm" onclick="updateRequestStatus('${r.id}', 'cancelled')">Cancel</button>`
          : `
            <button class="btn btn-green btn-sm" onclick="updateRequestStatus('${r.id}', 'accepted')">Accept</button>
            <button class="btn btn-danger btn-sm" onclick="updateRequestStatus('${r.id}', 'rejected')">Reject</button>
          `;
      } else if (r.status === "accepted") {
        actionsHtml = isBuyerRole
          ? `<button class="btn btn-danger btn-sm" onclick="updateRequestStatus('${r.id}', 'cancelled')">Cancel</button>`
          : `<button class="btn btn-outline btn-sm" onclick="updateRequestStatus('${r.id}', 'in_transit')">Mark In-Transit</button>`;
      } else if (r.status === "in_transit") {
        actionsHtml = `
          <button class="btn btn-green btn-sm" onclick="updateRequestStatus('${r.id}', 'completed')">Complete ✓</button>
        `;
      } else {
        actionsHtml = `<button class="btn btn-outline btn-sm" onclick="printReceipt('${r.id}')">Receipt 🖨</button>`;
      }

      if (r.status === "completed") {
        actionsHtml += r.rating?.score
          ? ` <span class="pill" title="${r.rating.feedback || ''}">★ ${r.rating.score}/5</span>`
          : ` <button class="btn btn-outline btn-sm" onclick="openReviewModal('${r.id}')">⭐ Review</button>`;
      }

      const msgCount = Array.isArray(r.messages) ? r.messages.length : 0;
      actionsHtml += ` <button class="btn btn-outline btn-sm" onclick="openNegotiateModal('${r.id}')">💬 ${msgCount > 0 ? `Chat (${msgCount})` : "Chat / Offer"}</button>`;

      const priceInfo = r.proposedPricePerKg !== undefined && r.proposedPricePerKg !== null && Number(r.proposedPricePerKg) !== Number(r.unitPrice)
        ? `<br><small style="color:var(--green);font-weight:700">Offer: ₹${r.proposedPricePerKg}/kg</small>`
        : `<br><small class="muted">₹${r.unitPrice || 0}/kg • Total ₹${Number(r.totalAmount || 0).toLocaleString("en-IN")}</small>`;

      const sampleBadge = isSampleRecord(r.id)
        ? ` <span class="pill exchange" style="font-size:10px;padding:2px 6px">Sample</span>`
        : "";

      let customerLocHtml = "";
      if (!isBuyerRole) {
        const hasCustCoords = isValidGpsCoordPair(r.utilizerLat, r.utilizerLng);
        if (hasCustCoords) {
          const placePart = r.utilizerLocation ? `${r.utilizerLocation} • ` : "";
          customerLocHtml = `<div style="margin-top:4px;font-size:11.5px;color:var(--green)"><b>Customer GPS:</b> ${placePart}Lat: ${Number(r.utilizerLat).toFixed(4)}, Lng: ${Number(r.utilizerLng).toFixed(4)}</div>`;
        } else if (r.utilizerLocation) {
          customerLocHtml = `<div style="margin-top:4px;font-size:11.5px;color:var(--muted)"><b>Customer Location:</b> ${r.utilizerLocation} (GPS unavailable)</div>`;
        } else {
          customerLocHtml = `<div style="margin-top:4px;font-size:11.5px;color:var(--muted)"><b>Customer Location:</b> Location unavailable</div>`;
        }
      }

      return `
        <tr>
          <td><b>${r.id}</b>${sampleBadge}</td>
          <td><b>${r.material}</b><br><small class="muted">${r.location}</small></td>
          <td>${r.quantity} kg${priceInfo}</td>
          <td>
            <div><b>From:</b> ${r.generator}</div>
            <div><b>To:</b> ${r.utilizer}</div>
            ${customerLocHtml}
          </td>
          <td>${r.proposedDate}<br><small class="muted">${r.deliveryMethod.replace('_', ' ')}</small></td>
          <td><span class="status ${statusClass}">${r.status.toUpperCase()}</span></td>
          <td><div style="display:flex;gap:6px;flex-wrap:wrap">${actionsHtml}</div></td>
        </tr>
      `;
    }).join("");
  };

  window.updateRequestStatus = async function(reqId, newStatus) {
    if (["accepted", "rejected", "in_transit"].includes(newStatus)) {
      if (!ensureRoleAccess("generator", "Accepting, Rejecting, or Dispatching Requests")) return;
    }
    const req = requests.find(x => x.id === reqId || x._id === reqId);
    if (!req) return;

    const token = window.getValidAgriCycleToken();
    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/${reqId}/status`, {
          method: "PATCH",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not update request status.", "error");
          return;
        }
        if (data?.data) {
          const updated = normalizeBackendExchange(data.data);
          const idx = requests.findIndex(x => x.id === reqId || x._id === reqId);
          if (idx >= 0) requests[idx] = updated;
        } else {
          req.status = newStatus;
        }
        saveData("agricycle_requests", requests);
        showToast(`Request ${reqId} marked as ${newStatus}!`, "success");
        renderRequests();
        syncListingsFromBackend();
        return;
      } catch (_) {
        showToast("Could not reach backend server to update request status.", "error");
        return;
      }
    }

    req.status = newStatus;
    saveData("agricycle_requests", requests);
    showToast(`Request ${reqId} marked as ${newStatus}!`, "success");
    renderRequests();
  };

  window.printReceipt = function(reqId) {
    const req = requests.find(x => x.id === reqId);
    if (!req) return;
    alert(`-------------------------------------------\nAGRICYCLE CIRCULAR EXCHANGE RECEIPT\n-------------------------------------------\nOrder ID: ${req.id}\nMaterial: ${req.material}\nQuantity: ${req.quantity} kg\nFarmer: ${req.generator}\nUtilizer: ${req.utilizer}\nPickup Date: ${req.proposedDate}\nTransport: ${req.deliveryMethod}\nStatus: VERIFIED & COMPLETED\nCarbon Offset: ~${Math.round(req.quantity * 1.45)} kg CO2e\n-------------------------------------------`);
  };

  searchInput?.addEventListener("input", renderRequests);
  renderRequests();
  syncExchangesFromBackend(renderRequests);

  let activeNegId = null;
  let activeReviewId = null;

  function renderNegModal(req) {
    const titleEl = document.getElementById("negModalTitle");
    const metaEl = document.getElementById("negModalMeta");
    const bannerEl = document.getElementById("negPriceBanner");
    const listEl = document.getElementById("negMessagesList");
    const acceptBtn = document.getElementById("negAcceptOfferBtn");
    if (!titleEl || !listEl) return;

    titleEl.textContent = `💬 ${req.material} (${req.quantity} kg)`;
    metaEl.textContent = `${req.generator} ↔ ${req.utilizer}`;
    const hasPendingOffer = req.proposedPricePerKg !== undefined && req.proposedPricePerKg !== null;
    bannerEl.innerHTML = `
      <div><b>Agreed Unit Price:</b> ₹${req.unitPrice || 0}/kg (Total: ₹${Number(req.totalAmount || 0).toLocaleString("en-IN")})</div>
      ${hasPendingOffer ? `<div style="color:var(--green);margin-top:4px"><b>Pending Offer:</b> ₹${req.proposedPricePerKg}/kg (Est. Total: ₹${Math.round(req.quantity * req.proposedPricePerKg).toLocaleString("en-IN")})</div>` : ""}
    `;
    if (acceptBtn) {
      acceptBtn.classList.toggle("hidden", !hasPendingOffer);
    }

    const msgs = Array.isArray(req.messages) ? req.messages : [];
    if (msgs.length === 0) {
      listEl.innerHTML = `<div class="muted" style="text-align:center;padding:14px;font-size:12px">No messages yet. Send a message or propose a price below.</div>`;
    } else {
      listEl.innerHTML = msgs.map(m => {
        const isMine = String(m.senderId) === String(currentUser.id) || (m.senderRole === currentUser.role && m.senderName === currentUser.name);
        return `
          <div class="neg-msg-bubble ${isMine ? "mine" : "theirs"}">
            <div style="font-size:11px;color:var(--muted);margin-bottom:2px"><b>${m.senderName || "User"}</b> • ${new Date(m.createdAt || Date.now()).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</div>
            <div>${m.text || ""}</div>
            ${m.proposedPricePerKg !== undefined ? `<div style="font-size:11.5px;color:var(--green);font-weight:700;margin-top:2px">Proposed Price: ₹${m.proposedPricePerKg}/kg</div>` : ""}
          </div>
        `;
      }).join("");
      listEl.scrollTop = listEl.scrollHeight;
    }
  }

  window.openNegotiateModal = function(reqId) {
    const req = requests.find(x => x.id === reqId || x._id === reqId);
    if (!req) return;
    activeNegId = req.id;
    renderNegModal(req);
    document.getElementById("negotiateModal")?.classList.add("active");
  };

  window.closeNegotiateModal = function() {
    document.getElementById("negotiateModal")?.classList.remove("active");
    activeNegId = null;
  };

  document.getElementById("negForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeNegId) return;
    const text = document.getElementById("negMessageInput")?.value.trim();
    const offerRaw = document.getElementById("negOfferInput")?.value;
    const proposedPricePerKg = offerRaw !== undefined && offerRaw !== "" ? Number(offerRaw) : undefined;
    if (!text && proposedPricePerKg === undefined) {
      showToast("Enter a message or offer price.", "error");
      return;
    }

    const token = window.getValidAgriCycleToken();
    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/${activeNegId}/messages`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({ text, ...(proposedPricePerKg !== undefined ? { proposedPricePerKg } : {}) })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not send message.", "error");
          return;
        }
        const updated = normalizeBackendExchange(data.data);
        const idx = requests.findIndex(x => x.id === activeNegId || x._id === activeNegId);
        if (idx >= 0) requests[idx] = updated;
        saveData("agricycle_requests", requests);
        document.getElementById("negMessageInput").value = "";
        document.getElementById("negOfferInput").value = "";
        renderNegModal(updated);
        renderRequests();
        showToast("Message sent!", "success");
        return;
      } catch (_) {
        showToast("Backend unreachable for messaging.", "error");
        return;
      }
    }

    const req = requests.find(x => x.id === activeNegId || x._id === activeNegId);
    if (req) {
      if (!Array.isArray(req.messages)) req.messages = [];
      req.messages.push({
        senderId: currentUser.id,
        senderName: currentUser.name,
        senderRole: currentUser.role,
        text: text || `Offer: ₹${proposedPricePerKg}/kg`,
        ...(proposedPricePerKg !== undefined ? { proposedPricePerKg } : {}),
        createdAt: new Date().toISOString()
      });
      if (proposedPricePerKg !== undefined) req.proposedPricePerKg = proposedPricePerKg;
      saveData("agricycle_requests", requests);
      document.getElementById("negMessageInput").value = "";
      document.getElementById("negOfferInput").value = "";
      renderNegModal(req);
      renderRequests();
    }
  });

  window.acceptCurrentPriceOffer = async function() {
    if (!activeNegId) return;
    const token = window.getValidAgriCycleToken();
    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/${activeNegId}/negotiate`, {
          method: "PATCH",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({ action: "accept" })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not accept offer.", "error");
          return;
        }
        const updated = normalizeBackendExchange(data.data);
        const idx = requests.findIndex(x => x.id === activeNegId || x._id === activeNegId);
        if (idx >= 0) requests[idx] = updated;
        saveData("agricycle_requests", requests);
        renderNegModal(updated);
        renderRequests();
        showToast("Agreed price updated!", "success");
        return;
      } catch (_) {
        showToast("Backend unreachable.", "error");
        return;
      }
    }
    const req = requests.find(x => x.id === activeNegId || x._id === activeNegId);
    if (req && req.proposedPricePerKg !== undefined) {
      req.unitPrice = Number(req.proposedPricePerKg);
      req.totalAmount = Number((req.quantity * req.unitPrice).toFixed(2));
      delete req.proposedPricePerKg;
      saveData("agricycle_requests", requests);
      renderNegModal(req);
      renderRequests();
      showToast("Agreed price updated!", "success");
    }
  };

  window.openReviewModal = function(reqId) {
    const req = requests.find(x => x.id === reqId || x._id === reqId);
    if (!req) return;
    activeReviewId = req.id;
    const meta = document.getElementById("reviewModalMeta");
    if (meta) meta.textContent = `${req.material} (${req.quantity} kg) • ${req.generator} ↔ ${req.utilizer}`;
    document.getElementById("reviewModal")?.classList.add("active");
  };

  window.closeReviewModal = function() {
    document.getElementById("reviewModal")?.classList.remove("active");
    activeReviewId = null;
  };

  document.getElementById("reviewForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeReviewId) return;
    const score = Number(document.getElementById("reviewScoreInput")?.value || 5);
    const feedback = document.getElementById("reviewFeedbackInput")?.value.trim();
    const token = window.getValidAgriCycleToken();

    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/${activeReviewId}/review`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({ score, feedback })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not submit review.", "error");
          return;
        }
        const updated = normalizeBackendExchange(data.data);
        const idx = requests.findIndex(x => x.id === activeReviewId || x._id === activeReviewId);
        if (idx >= 0) requests[idx] = updated;
        saveData("agricycle_requests", requests);
        closeReviewModal();
        renderRequests();
        showToast("Thank you! Your review has been saved.", "success");
        return;
      } catch (_) {
        showToast("Backend unreachable.", "error");
        return;
      }
    }

    const req = requests.find(x => x.id === activeReviewId || x._id === activeReviewId);
    if (req) {
      req.rating = { score, feedback, ratedAt: new Date().toISOString() };
      saveData("agricycle_requests", requests);
      closeReviewModal();
      renderRequests();
      showToast("Review saved locally!", "success");
    }
  });
}

// ==========================================================================
// 8. List Waste Form & AI CNN Quality Assessment Simulator
// ==========================================================================
function initListWasteForm() {
  const form = document.getElementById("listingForm");
  if (!form) return;

  // If a Customer navigates directly to list-waste.html, show the Farmer-only popup
  if (currentUser?.role === "utilizer") {
    ensureRoleAccess("generator", "List Waste & AI Quality Assessment");
  }

  const testAiBtn = document.getElementById("testAiVerificationBtn");
  const aiProgressBar = document.getElementById("aiProgressBar");
  const aiResultPanel = document.getElementById("aiResultPanel");
  const aiGradeText = document.getElementById("aiGradeText");
  const aiMoistureText = document.getElementById("aiMoistureText");
  const aiConfidenceText = document.getElementById("aiConfidenceText");
  const gpsBtn = document.getElementById("useGpsBtn");
  const districtSelect = document.getElementById("karnatakaDistricts");
  const locationInput = document.getElementById("location");

  let aiVerifiedResult = {
    verified: false,
    grade: "Pending Assessment",
    moisture: null,
    confidence: 0
  };

  let activePhotoData = "";

  // ==========================================
  // Photo Handling: Device, Camera, and URL
  // ==========================================
  window.triggerDeviceUpload = function() {
    if (!ensureRoleAccess("generator", "Uploading Crop Residue Photos")) return;
    const fileInput = document.getElementById("deviceFileInput");
    if (fileInput) fileInput.click();
  };

  window.triggerCameraCapture = function() {
    if (!ensureRoleAccess("generator", "Capturing Crop Residue Photos")) return;
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    // On mobile devices, native capture input opens the camera directly
    if (isMobile) {
      const cameraInput = document.getElementById("cameraFileInput");
      if (cameraInput) {
        cameraInput.click();
        return;
      }
    }

    // On desktop or devices with WebRTC MediaDevices support
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        .then(stream => {
          const modal = document.getElementById("cameraModal");
          const video = document.getElementById("cameraVideo");
          if (modal && video) {
            modal.classList.remove("hidden");
            video.srcObject = stream;
            window.activeCameraStream = stream;
          }
        })
        .catch(err => {
          console.warn("Camera access error:", err);
          let msg = "Camera access was denied or is unavailable on this device. Please allow camera permissions in your browser, or select a photo using 'Choose from Device'.";
          if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
            msg = "No camera hardware was detected on this device. You can easily choose a photo from your device gallery instead.";
          }
          showCameraUnavailableAlert(msg);
        });
    } else {
      // Fallback: trigger file input with capture attribute
      const cameraInput = document.getElementById("cameraFileInput");
      if (cameraInput) {
        cameraInput.click();
      } else {
        showCameraUnavailableAlert("Camera access is not supported by your browser. Please select an existing photo using 'Choose from Device'.");
      }
    }
  };

  window.closeCameraModal = function() {
    const modal = document.getElementById("cameraModal");
    if (modal) modal.classList.add("hidden");
    if (window.activeCameraStream) {
      window.activeCameraStream.getTracks().forEach(track => track.stop());
      window.activeCameraStream = null;
    }
  };

  window.captureLiveSnapshot = function() {
    const video = document.getElementById("cameraVideo");
    const canvas = document.getElementById("cameraCanvas");
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setPhotoPreview(dataUrl, "Camera Snapshot (Live)");
    closeCameraModal();
    showToast("Photo captured from camera!", "success");
  };

  window.toggleUrlInput = function() {
    if (!ensureRoleAccess("generator", "Adding Crop Residue Photos")) return;
    const container = document.getElementById("urlInputContainer");
    if (container) {
      container.classList.toggle("hidden");
      const input = document.getElementById("imageUrlInput");
      if (!container.classList.contains("hidden") && input) {
        input.focus();
      }
    }
  };

  window.applyUrlImage = function() {
    const url = (document.getElementById("imageUrlInput")?.value || "").trim();
    if (!url) {
      showToast("Please enter a valid image web URL.", "error");
      return;
    }
    const testImg = new Image();
    testImg.onload = function() {
      setPhotoPreview(url, "Web Image URL");
      showToast("Image loaded from link!", "success");
    };
    testImg.onerror = function() {
      showToast("Could not load image from this URL. Please verify the link.", "error");
    };
    testImg.src = url;
  };

  window.handleFileSelected = function(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (JPG, PNG, WebP).", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = function(evt) {
      const dataUrl = evt.target.result;
      setPhotoPreview(dataUrl, `${file.name} (${Math.round(file.size / 1024)} KB)`);
      showToast("Photo loaded successfully!", "success");
    };
    reader.readAsDataURL(file);

    // Upload image file to backend /api/upload/single (uses Cloudinary if configured, else local /uploads)
    const token = window.getValidAgriCycleToken();
    if (token) {
      const formData = new FormData();
      formData.append("image", file);
      fetch(`${window.getAgriCycleApiBase()}/api/upload/single`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: formData
      })
        .then(r => r.ok ? r.json() : null)
        .then(payload => {
          const uploadedUrl = payload?.data?.[0]?.url;
          if (uploadedUrl) {
            const fullUrl = uploadedUrl.startsWith("http")
              ? uploadedUrl
              : `${window.getAgriCycleApiBase()}${uploadedUrl}`;
            const finalInput = document.getElementById("finalPhotoData");
            const legacyUrl = document.getElementById("imageUrl");
            if (finalInput) finalInput.value = fullUrl;
            if (legacyUrl) legacyUrl.value = fullUrl;
            activePhotoData = fullUrl;
            window.activePhotoData = fullUrl;
          }
        })
        .catch(() => {});
    }
  };

  function setPhotoPreview(src, label) {
    activePhotoData = src;
    window.activePhotoData = src;
    const previewWrap = document.getElementById("photoPreviewWrap");
    const previewImg = document.getElementById("previewImageEl");
    const previewName = document.getElementById("previewFileName");
    const finalInput = document.getElementById("finalPhotoData");
    const legacyUrl = document.getElementById("imageUrl");

    if (previewWrap) previewWrap.classList.remove("hidden");
    if (previewImg) previewImg.src = src;
    if (previewName) previewName.textContent = label || "batch-photo.jpg";
    if (finalInput) finalInput.value = src;
    if (legacyUrl) legacyUrl.value = src;

    dismissCameraAlert();
  }

  window.replacePhoto = function() {
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (isMobile) {
      triggerDeviceUpload();
    } else {
      const btns = document.getElementById("photoMethodButtons");
      if (btns) {
        btns.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      showToast("Choose an option above to replace the photo.", "info");
    }
  };

  window.removePhoto = function() {
    activePhotoData = "";
    window.activePhotoData = "";
    const previewWrap = document.getElementById("photoPreviewWrap");
    const previewImg = document.getElementById("previewImageEl");
    const finalInput = document.getElementById("finalPhotoData");
    const legacyUrl = document.getElementById("imageUrl");
    const fileInput = document.getElementById("deviceFileInput");
    const camInput = document.getElementById("cameraFileInput");
    const urlInput = document.getElementById("imageUrlInput");

    if (previewWrap) previewWrap.classList.add("hidden");
    if (previewImg) previewImg.src = "";
    if (finalInput) finalInput.value = "";
    if (legacyUrl) legacyUrl.value = "";
    if (fileInput) fileInput.value = "";
    if (camInput) camInput.value = "";
    if (urlInput) urlInput.value = "";

    showToast("Photo removed.", "info");
  };

  window.showCameraUnavailableAlert = function(msg) {
    const alertBox = document.getElementById("cameraAlertBox");
    const alertMsg = document.getElementById("cameraAlertMessage");
    if (alertBox && alertMsg) {
      alertMsg.textContent = msg;
      alertBox.classList.remove("hidden");
      alertBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  window.dismissCameraAlert = function() {
    const alertBox = document.getElementById("cameraAlertBox");
    if (alertBox) alertBox.classList.add("hidden");
  };

  // Location selector presets (with "Other" manual district & place inputs)
  const otherDistrictBox = document.getElementById("otherDistrictFields");
  const customDistrictInput = document.getElementById("customDistrictInput");
  const customPlaceInput = document.getElementById("customPlaceInput");

  districtSelect?.addEventListener("change", () => {
    const isOther = districtSelect.value === "Other";
    if (otherDistrictBox) {
      otherDistrictBox.classList.toggle("hidden", !isOther);
      otherDistrictBox.style.display = isOther ? "grid" : "none";
    }
    if (customDistrictInput) customDistrictInput.required = isOther;
    if (customPlaceInput) customPlaceInput.required = isOther;
    if (!isOther && districtSelect.value && !isValidGpsCoordPair(capturedGpsCoords.lat, capturedGpsCoords.lng)) {
      locationInput.value = districtSelect.value;
    }
  });

  let capturedGpsCoords = { lat: null, lng: null };

  function setCapturedGps(lat, lng, sourceBadgeId = "gpsStatusBadge") {
    const valid = isValidGpsCoordPair(lat, lng);
    capturedGpsCoords = valid ? { lat: Number(lat), lng: Number(lng) } : { lat: null, lng: null };
    window.capturedFarmerGps = { ...capturedGpsCoords };
    const latInput = document.getElementById("capturedLat");
    const lngInput = document.getElementById("capturedLng");
    if (latInput) latInput.value = valid ? String(Number(lat)) : "";
    if (lngInput) lngInput.value = valid ? String(Number(lng)) : "";

    ["gpsStatusBadge", "aiGpsStatusBadge"].forEach(id => {
      const badge = document.getElementById(id);
      if (!badge) return;
      if (valid) {
        badge.style.color = "var(--green)";
        badge.textContent = `✓ GPS locked: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
      } else {
        badge.style.color = "#b91c1c";
        badge.textContent = "GPS coordinates not captured. Click 📍 GPS to allow location access before publishing.";
      }
    });
  }

  // Browser Geolocation (Mandatory for publishing — fresh device GPS only)
  gpsBtn?.addEventListener("click", () => {
    gpsBtn.disabled = true;
    gpsBtn.textContent = "Detecting...";
    showToast("Detecting real GPS coordinates...", "info");
    requestCurrentDeviceGps(
      async pos => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        gpsBtn.disabled = false;
        gpsBtn.textContent = "📍 GPS";
        if (!isValidGpsCoordPair(lat, lng)) {
          setCapturedGps(null, null);
          showToast("Device returned invalid GPS coordinates. Click 📍 GPS to retry.", "error");
          return;
        }
        setCapturedGps(lat, lng);
        if (locationInput) {
          locationInput.value = `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        }
        showToast("Location locked from device GPS!", "success");

        const placeName = await reverseGeocodePlaceName(lat, lng);
        if (placeName && isValidGpsCoordPair(capturedGpsCoords.lat, capturedGpsCoords.lng)) {
          const displayVal = formatPlaceAndCoords(placeName, lat, lng);
          if (locationInput) locationInput.value = displayVal;
          const badge = document.getElementById("gpsStatusBadge");
          if (badge) {
            badge.style.color = "var(--green)";
            badge.textContent = `✓ GPS locked: ${placeName} | Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
          }
          showToast(`Location locked: ${placeName}`, "success");
        }
      },
      err => {
        setCapturedGps(null, null);
        const msg = err?.code === 1
          ? (err?.message || "GPS permission denied. Allow location access in browser settings and click 📍 GPS to retry.")
          : (err?.message || "Unable to detect device GPS location. Check location services and click 📍 GPS to retry.");
        const badge = document.getElementById("gpsStatusBadge");
        if (badge) {
          badge.style.color = "#b91c1c";
          badge.textContent = `❌ ${msg}`;
        }
        showToast(msg, "error");
        gpsBtn.disabled = false;
        gpsBtn.textContent = "📍 GPS";
      }
    );
  });

  // Real Backend AI Image Assessment (no random/dummy moisture)
  testAiBtn?.addEventListener("click", async () => {
    if (typeof ensureRoleAccess === "function" && !ensureRoleAccess("generator", "AI Quality Verification")) return;
    const wasteType = document.getElementById("wasteType")?.value;
    const photo = (activePhotoData || document.getElementById("finalPhotoData")?.value || document.getElementById("imageUrl")?.value || "").trim();

    if (!photo) {
      showToast("Please upload or capture a batch photo first for real moisture & quality analysis.", "error");
      return;
    }

    testAiBtn.disabled = true;
    testAiBtn.textContent = "Analyzing uploaded batch photo via AI service...";
    if (aiProgressBar) aiProgressBar.style.width = "40%";

    try {
      const resp = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/analyze-image`, {
        method: "POST",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({
          imageBase64: photo.startsWith("data:") ? photo : "",
          imageUrl: photo.startsWith("data:") ? "" : photo
        })
      });

      if (aiProgressBar) aiProgressBar.style.width = "85%";
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok || !body?.success || !body?.analysis) {
        throw new Error(body?.message || "AI analysis failed.");
      }

      const analysis = body.analysis;
      const vq = analysis.visual_quality || {};
      const prelim = vq.preliminary_grade || "Pending";
      const mappedGrade = prelim === "A" ? "Grade A (High)" : prelim === "B" ? "Grade B (Medium)" : prelim === "C" ? "Grade C (Low)" : "Pending Assessment";
      const detectedMoist = analysis.moisture_percentage ?? analysis.estimated_moisture ?? analysis.visual_observations?.moisture_percentage ?? null;
      const numericMoist = detectedMoist !== null && detectedMoist !== undefined && Number.isFinite(Number(detectedMoist))
        ? Number(detectedMoist)
        : null;
      const confPct = Number(((analysis.identification_confidence || vq.confidence || 0) * 100).toFixed(1));

      aiVerifiedResult = {
        verified: prelim === "A" || prelim === "B" || prelim === "C",
        grade: mappedGrade,
        moisture: numericMoist,
        confidence: confPct
      };

      if (aiProgressBar) aiProgressBar.style.width = "100%";
      if (aiGradeText) aiGradeText.textContent = aiVerifiedResult.grade;
      if (aiMoistureText) {
        aiMoistureText.textContent = numericMoist !== null
          ? `${numericMoist}% (AI Detected)`
          : "Not detected from image (use AI Quality Assessment to enter measured moisture)";
      }
      if (aiConfidenceText) aiConfidenceText.textContent = confPct > 0 ? `${confPct}%` : "N/A";
      if (aiResultPanel) aiResultPanel.classList.remove("hidden");
      testAiBtn.textContent = "✓ Analysis Complete";
      showToast(`AI Analysis complete (${analysis.analysis_source || "Backend AI"})`, "success");
    } catch (err) {
      if (aiProgressBar) aiProgressBar.style.width = "0%";
      testAiBtn.textContent = "Run AI Verification";
      aiVerifiedResult = { verified: false, grade: "Pending Assessment", moisture: null, confidence: 0 };
      showToast(err?.message || "AI service unavailable. Moisture was not estimated.", "error");
    } finally {
      testAiBtn.disabled = false;
    }
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!ensureRoleAccess("generator", "Publishing Waste Listings")) return;

    const name = document.getElementById("wasteType").value;
    const type = document.getElementById("listingType").value;
    const quantity = Number(document.getElementById("quantity").value);
    const price = Number(document.getElementById("price")?.value || 0);
    const loc = locationInput.value.trim();
    const image = (document.getElementById("finalPhotoData")?.value || document.getElementById("imageUrl")?.value || "").trim();

    if (!name || !type || !quantity || !loc) {
      showToast("Please complete all required fields.", "error");
      return;
    }

    let districtVal = districtSelect?.value || "";
    if (districtVal === "Other") {
      const manDist = customDistrictInput?.value.trim();
      const manPlace = customPlaceInput?.value.trim();
      if (!manDist || !manPlace) {
        showToast("Please enter both your manual district and place name.", "error");
        return;
      }
      districtVal = `${manPlace}, ${manDist}`;
    }

    const latVal = document.getElementById("capturedLat")?.value ?? capturedGpsCoords.lat;
    const lngVal = document.getElementById("capturedLng")?.value ?? capturedGpsCoords.lng;
    if (!isValidGpsCoordPair(latVal, lngVal)) {
      showToast("GPS coordinates are required! Please click the 📍 GPS button to capture your device location before publishing.", "error");
      gpsBtn?.focus();
      return;
    }
    const lat = Number(latVal);
    const lng = Number(lngVal);

    let newListing = {
      id: `lst_00${listings.length + 1}`,
      name: name,
      cropCategory: name,
      quantity: quantity,
      availableQuantity: quantity,
      location: loc,
      state: "Karnataka",
      lat: lat,
      lng: lng,
      type: type,
      price: price,
      farmerName: currentUser.name,
      farmerContact: currentUser.phone,
      emoji: name.includes("Paddy") ? "🌾" : name.includes("Coconut") ? "🥥" : name.includes("Sugarcane") ? "🎋" : name.includes("Areca") ? "🍃" : "🌱",
      image: image || "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80",
      verified: aiVerifiedResult.verified,
      qualityGrade: aiVerifiedResult.grade,
      moisture: aiVerifiedResult.moisture,
      dateAdded: new Date().toISOString().split("T")[0]
    };

    const token = window.getValidAgriCycleToken();
    if (token) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/listings`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({
            title: `${newListing.name} Batch`,
            wasteType: newListing.name,
            quantityKg: quantity,
            pricePerKg: type === "Free" ? 0 : price,
            qualityGrade: aiVerifiedResult.grade,
            moisturePercentage: aiVerifiedResult.moisture,
            images: image ? [image] : [],
            location: { coordinates: [lng, lat], address: loc, city: districtVal || loc }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.message || "Could not publish listing to backend.", "error");
          return;
        }
        if (data?.data) {
          newListing = normalizeBackendListing(data.data);
        }
      } catch (_) {
        // Offline fallback below
      }
    }

    listings.unshift(newListing);
    saveData("agricycle_listings", listings);

    form.reset();
    setCapturedGps(null, null);
    if (typeof removePhoto === "function") removePhoto();
    showToast("Listing published to AgriCycle marketplace!", "success");

    setTimeout(() => {
      window.location.href = "browse.html";
    }, 600);
  });

  // Default harvest date to today
  const harvestDateInput = document.getElementById("farmerHarvestDateInput");
  if (harvestDateInput && !harvestDateInput.value) {
    harvestDateInput.value = new Date().toISOString().split("T")[0];
  }

  // 1. Mode Switcher
  window.switchListingMode = function(mode) {
    const tabAi = document.getElementById("tabAiAssessment");
    const tabQuick = document.getElementById("tabQuickListing");
    const aiWrap = document.getElementById("aiAssessmentContainer");
    const manualWrap = document.getElementById("manualListingContainer");

    if (mode === "ai") {
      tabAi?.classList.add("active");
      tabQuick?.classList.remove("active");
      aiWrap?.classList.remove("hidden");
      manualWrap?.classList.add("hidden");
    } else {
      tabQuick?.classList.add("active");
      tabAi?.classList.remove("active");
      manualWrap?.classList.remove("hidden");
      aiWrap?.classList.add("hidden");
    }
  };

  // 2. Toggle Moisture Unknown
  window.toggleMoistureUnknown = function(checkbox) {
    const input = document.getElementById("farmerMoistureInput");
    if (!input) return;
    if (checkbox && checkbox.checked) {
      input.value = "";
      input.disabled = true;
      input.placeholder = "Marked as Unknown (Assessment Completeness ~80%)";
      input.style.opacity = "0.6";
    } else {
      input.disabled = false;
      input.placeholder = "e.g. 14.0 (if known)";
      input.style.opacity = "1";
    }
  };

  // 3. Farmer GPS locator (Mandatory for AI listing publish)
  window.grabGpsForFarmer = function() {
    showToast("Detecting real GPS coordinates...", "info");
    requestCurrentDeviceGps(
      async pos => {
        const lat = Number(pos.coords.latitude);
        const lng = Number(pos.coords.longitude);
        if (!isValidGpsCoordPair(lat, lng)) {
          setCapturedGps(null, null, "aiGpsStatusBadge");
          showToast("Invalid GPS coordinates received. Click 📍 GPS to retry.", "error");
          return;
        }
        setCapturedGps(lat, lng, "aiGpsStatusBadge");
        const loc = document.getElementById("farmerLocationInput");
        if (loc) {
          loc.value = `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        }
        showToast("Location locked from device GPS!", "success");

        const placeName = await reverseGeocodePlaceName(lat, lng);
        if (placeName && isValidGpsCoordPair(window.capturedFarmerGps?.lat, window.capturedFarmerGps?.lng)) {
          if (loc) {
            loc.value = formatPlaceAndCoords(placeName, lat, lng);
          }
          const badge = document.getElementById("aiGpsStatusBadge");
          if (badge) {
            badge.style.color = "var(--green)";
            badge.textContent = `✓ GPS locked: ${placeName} | Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
          }
          showToast(`Location locked: ${placeName}`, "success");
        }
      },
      err => {
        setCapturedGps(null, null, "aiGpsStatusBadge");
        const msg = err?.code === 1
          ? (err?.message || "GPS permission denied. Please allow location access and click 📍 GPS to retry.")
          : (err?.message || "Unable to capture GPS location. Enable device location services and click 📍 GPS to retry.");
        const badge = document.getElementById("aiGpsStatusBadge");
        if (badge) {
          badge.style.color = "#b91c1c";
          badge.textContent = `❌ ${msg}`;
        }
        showToast(msg, "error");
      }
    );
  };

  // 4. Run AI Vision Analysis
  window.runAiVisionAnalysis = async function() {
    if (!ensureRoleAccess("generator", "AI Waste Vision Analysis")) return;
    const photo = window.activePhotoData || document.getElementById("imageUrlInput")?.value || "";
    const previewImg = document.getElementById("previewImageEl");
    const photoToUse = photo || (previewImg && previewImg.src && !previewImg.src.endsWith("#") ? previewImg.src : "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80");

    const loadingCard = document.getElementById("aiLoadingCard");
    const flowBar = document.getElementById("aiFlowProgressBar");
    const step3Card = document.getElementById("step3Card");
    const step4Card = document.getElementById("step4Card");
    const rejectionAlertInit = document.getElementById("aiRejectionAlert");

    if (step3Card) step3Card.classList.add("hidden");
    if (step4Card) step4Card.classList.add("hidden");
    if (rejectionAlertInit) rejectionAlertInit.classList.add("hidden");
    if (loadingCard) loadingCard.classList.remove("hidden");
    if (flowBar) flowBar.style.width = "30%";
    loadingCard?.scrollIntoView({ behavior: "smooth", block: "center" });

    let visionResult = null;

    try {
      if (flowBar) flowBar.style.width = "65%";
      const resp = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/analyze-image`, {
        method: "POST",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({
          imageBase64: photoToUse.startsWith("data:") ? photoToUse : "",
          imageUrl: photoToUse.startsWith("http") ? photoToUse : ""
        })
      });

      if (resp.ok) {
        const body = await resp.json();
        if (body.success && (body.data || body.analysis)) {
          if (body.data) {
            visionResult = body.data;
          } else {
            const a = body.analysis;
            visionResult = {
              verified: a.verified !== false && a.waste_type !== "Non-Agricultural / Invalid Image",
              wasteType: a.waste_type || "Rice Straw",
              confidence: a.identification_confidence || 0.9,
              visualObservations: {
                colour: a.visual_observations?.colour || "Natural",
                visibleCondition: a.visual_observations?.visible_condition || "Good",
                visibleDamage: a.visual_observations?.visible_damage || "Low",
                visibleContamination: a.visual_observations?.visible_contamination || "Low",
                visibleDeterioration: a.visual_observations?.visible_deterioration || "Not detected",
                fungalGrowth: a.visual_observations?.fungal_growth || "Not visibly detected",
              },
              visualQuality: {
                preliminaryGrade: a.visual_quality?.preliminary_grade || "A",
                description: a.visual_quality?.description || "",
                confidence: a.visual_quality?.confidence || 0.9,
              },
              warnings: a.warnings || [],
              recommendedNextSteps: a.recommended_next_steps || [],
              modelUsed: a.analysis_source || "AI Service",
            };
          }
        }
      }
    } catch (err) {
      console.warn("Backend vision API call offline, falling back to heuristic CV:", err);
    }

    if (!visionResult) {
      visionResult = evaluateHeuristicVisionObservations(photoToUse);
    }

    if (flowBar) flowBar.style.width = "100%";
    window.currentVisionObservations = visionResult;

    setTimeout(() => {
      if (loadingCard) loadingCard.classList.add("hidden");

      const isRejected = visionResult.verified === false || visionResult.wasteType === "Non-Agricultural / Invalid Image";
      const rejectionAlert = document.getElementById("aiRejectionAlert");
      const select = document.getElementById("aiDetectedCategorySelect");

      if (select) {
        if (!isRejected) {
          const target = visionResult.wasteType || "Rice Straw";
          for (let i = 0; i < select.options.length; i++) {
            if (select.options[i].value.toLowerCase() === target.toLowerCase() || target.toLowerCase().includes(select.options[i].value.toLowerCase())) {
              select.selectedIndex = i;
              break;
            }
          }
        }
      }

      if (rejectionAlert) {
        if (isRejected) {
          const warnMsg = (visionResult.warnings && visionResult.warnings[0]) || "Non-agricultural or unrelated object detected. Please upload a clear photograph of genuine crop residue.";
          rejectionAlert.innerHTML = `<strong>⚠️ Non-Agricultural / Invalid Image Rejected:</strong> ${escapeHtml(warnMsg)}`;
          rejectionAlert.classList.remove("hidden");
        } else {
          rejectionAlert.classList.add("hidden");
        }
      }

      const confBadge = document.getElementById("aiConfidenceBadge");
      if (confBadge) confBadge.textContent = `${Math.round((visionResult.confidence || 0.94) * 100)}%`;

      const sourceBadge = document.getElementById("aiModelSourceBadge");
      if (sourceBadge) sourceBadge.textContent = `Source: ${visionResult.modelUsed || "Gemini Vision"}`;

      const obs = visionResult.visualObservations || {};
      const obsColor = document.getElementById("obsColorText");
      if (obsColor) obsColor.textContent = obs.colour || "Light golden";

      const obsCond = document.getElementById("obsConditionText");
      if (obsCond) obsCond.textContent = obs.visibleCondition || "Good";

      const obsDam = document.getElementById("obsDamageText");
      if (obsDam) obsDam.textContent = obs.visibleDamage || "Low";

      const obsContam = document.getElementById("obsContaminationText");
      if (obsContam) obsContam.textContent = obs.visibleContamination || "Low";

      const obsGrade = document.getElementById("obsPreliminaryGradeBadge");
      if (obsGrade) {
        const pGrade = visionResult.visualQuality?.preliminaryGrade || "A";
        obsGrade.textContent = `Grade ${pGrade}`;
        obsGrade.className = `obs-badge grade-${pGrade.toLowerCase()}`;
      }

      const obsFungal = document.getElementById("obsFungalText");
      if (obsFungal) obsFungal.textContent = obs.fungalGrowth || "Not visibly detected";

      if (step3Card) step3Card.classList.remove("hidden");
      if (step4Card) {
        if (isRejected) step4Card.classList.add("hidden");
        else step4Card.classList.remove("hidden");
      }

      step3Card?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (isRejected) {
        showToast("Non-agricultural image detected — please upload genuine crop residue.", "error");
      } else {
        showToast(`AI Vision Analysis Complete: ${visionResult.wasteType} identified!`, "success");
      }
    }, 600);
  };

  function normalizeBackendAnalysisReport(payload, fallbackInputs) {
    const r = payload?.report || payload?.data || {};
    const a = payload?.assessment || {};
    const sb = r.score_breakdown || a.score_breakdown || {};
    const val = r.valuation || a.valuation || {};
    const rawGrade = r.preliminary_grade || a.grade_code || String(r.final_grade || a.quality_grade || "");
    const gradeMatch = rawGrade.match(/\b([ABC])\b/i);
    const gradeCode = gradeMatch ? gradeMatch[1].toUpperCase() : "B";
    const qtyVal = Number(r.farmer_details?.quantity_kg ?? fallbackInputs.quantityKg ?? 0);
    const pricePerKg = Number(val.estimated_price_per_kg ?? 0);
    const totalPrice = Number(val.estimated_total_value ?? (pricePerKg * qtyVal));
    const moistScoreRaw = sb.moisture_assessment?.score;
    const moistureScore = moistScoreRaw !== null && moistScoreRaw !== undefined && Number.isFinite(Number(moistScoreRaw))
      ? Number(moistScoreRaw)
      : null;

    return {
      _id: r._id || r.id,
      id: r._id || r.id,
      wasteCategory: r.farmer_selected_waste_type || r.detected_waste_type || a.waste_type || fallbackInputs.wasteCategory,
      quantityKg: qtyVal,
      qualityGrade: gradeCode,
      qualityScore: Number(r.quality_score ?? a.quality_score ?? 0),
      completenessPercentage: Number(r.assessment_completeness ?? a.assessment_completeness ?? (moistureScore === null ? 80 : 100)),
      rulesVersion: r.grading_rules_version || a.grading_rules_version || "1.0.0-provisional",
      createdAt: r.createdAt || new Date().toISOString(),
      scoreBreakdown: {
        visualScore: Number(sb.visual_condition?.score ?? 0),
        damageScore: Number(sb.damage_assessment?.score ?? 0),
        contaminationScore: Number(sb.contamination_assessment?.score ?? 0),
        moistureScore,
      },
      recommendations: (Array.isArray(r.recommendations) && r.recommendations.length ? r.recommendations : (a.recommendations || [])).map((rec, idx) => ({
        application: rec.application || "Industrial Biomass Use",
        priority: rec.priority || (idx === 0 ? "High" : "Medium"),
        description: rec.description || rec.suitability_explanation || "",
        suitable: rec.suitable !== undefined ? Boolean(rec.suitable) : gradeCode !== "C",
      })),
      valuation: {
        estimatedPricePerKg: pricePerKg,
        estimatedTotalPrice: totalPrice,
        valuationBasis: val.pricing_basis || `Calculated for Grade ${gradeCode}`,
        confidenceLevel: moistureScore === null ? "Medium" : "High",
      },
      farmerInputs: {
        quantityKg: qtyVal,
        moisturePercentage: r.farmer_details?.moisture_percentage ?? fallbackInputs.moisturePercentage ?? null,
        moistureUnknown: fallbackInputs.moistureUnknown,
        storageCondition: r.farmer_details?.storage_condition || fallbackInputs.storageCondition,
        harvestDate: r.farmer_details?.harvest_date || fallbackInputs.harvestDate,
        location: r.farmer_details?.location || fallbackInputs.location,
        notes: r.farmer_details?.additional_description || fallbackInputs.notes,
        isDried: r.farmer_details?.is_dried ?? fallbackInputs.isDried,
      },
      imageUrl: r.image_url || fallbackInputs.imageUrl,
    };
  }

  // 5. Submit Final Quality Assessment
  window.submitFinalQualityAssessment = async function() {
    if (!ensureRoleAccess("generator", "AI Quality Assessment & Valuation")) return;
    const category = document.getElementById("aiDetectedCategorySelect")?.value || "Rice Straw";
    const qty = Number(document.getElementById("farmerQtyInput")?.value || 0);
    const isUnknown = document.getElementById("moistureUnknownCheckbox")?.checked || false;
    const moistureRaw = document.getElementById("farmerMoistureInput")?.value;
    const moisture = isUnknown || !moistureRaw ? null : Number(moistureRaw);
    const storage = document.getElementById("farmerStorageSelect")?.value || "Covered storage";
    const harvestDate = document.getElementById("farmerHarvestDateInput")?.value || new Date().toISOString().split("T")[0];
    const location = document.getElementById("farmerLocationInput")?.value?.trim() || "";
    const notes = document.getElementById("farmerNotesInput")?.value?.trim() || "";
    const isDried = document.getElementById("farmerDriedCheckbox")?.checked ?? true;

    if (!qty || qty <= 0) {
      showToast("Please enter a valid residue quantity (kg).", "error");
      document.getElementById("farmerQtyInput")?.focus();
      return;
    }

    if (!isUnknown && (moisture === null || !Number.isFinite(moisture) || moisture < 0 || moisture > 100)) {
      showToast("Please enter a valid moisture percentage (0–100) or check 'Moisture Unknown'.", "error");
      document.getElementById("farmerMoistureInput")?.focus();
      return;
    }

    if (!location) {
      showToast("Please provide your district / location.", "error");
      document.getElementById("farmerLocationInput")?.focus();
      return;
    }

    const calcBtn = document.getElementById("btnCalculateReport");
    const defaultBtnText = "🔬 Calculate Quality Grade & Market Valuation ➔";
    if (calcBtn) {
      calcBtn.disabled = true;
      calcBtn.textContent = "Calculating certified grading...";
    }

    const previewImg = document.getElementById("previewImageEl");
    const photoToUse = window.activePhotoData || (previewImg && previewImg.src && !previewImg.src.endsWith("#") ? previewImg.src : "");

    const visualObs = window.currentVisionObservations?.visualObservations || {
      colour: document.getElementById("obsColorText")?.textContent || "Golden yellow",
      visibleCondition: document.getElementById("obsConditionText")?.textContent || "Good",
      visibleDamage: document.getElementById("obsDamageText")?.textContent || "Low",
      visibleContamination: document.getElementById("obsContaminationText")?.textContent || "Low",
      visibleDeterioration: "Not detected",
      fungalGrowth: document.getElementById("obsFungalText")?.textContent || "Not visibly detected"
    };

    const visualQual = window.currentVisionObservations?.visualQuality || {
      preliminaryGrade: document.getElementById("obsPreliminaryGradeBadge")?.textContent?.replace("Grade ", "") || "A",
      description: "Visual surface analysis",
      confidence: 0.90
    };

    const fallbackInputs = {
      wasteCategory: category,
      quantityKg: qty,
      moisturePercentage: moisture,
      moistureUnknown: isUnknown,
      storageCondition: storage,
      harvestDate,
      location,
      notes,
      isDried,
      visualObservations: visualObs,
      visualQuality: visualQual,
      imageUrl: photoToUse
    };

    let report = null;
    const token = window.getValidAgriCycleToken?.();

    try {
      if (token) {
        const resp = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/assess`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            wasteType: category,
            farmerSelectedWasteType: category,
            wasteCategory: category,
            quantityKg: qty,
            moisturePercentage: moisture,
            moistureUnknown: isUnknown,
            storageCondition: storage,
            harvestDate,
            location,
            additionalDescription: notes,
            isDried,
            visualObservations: visualObs,
            visualQuality: visualQual,
            imageUrl: photoToUse
          })
        });

        const body = await resp.json().catch(() => ({}));
        if (!resp.ok || !body?.success) {
          throw new Error(body?.message || `Grading calculation failed (HTTP ${resp.status}).`);
        }
        report = normalizeBackendAnalysisReport(body, fallbackInputs);
      } else {
        report = evaluateDeterministicQualityReport(fallbackInputs);
      }

      if (!report || !report.qualityGrade || !Number.isFinite(Number(report.qualityScore))) {
        throw new Error("Grading calculation returned incomplete results.");
      }

      if (calcBtn) {
        calcBtn.textContent = "✓ Report Generated";
      }
      window.currentAnalysisResult = report;
      renderFinalReportBox(report);
    } catch (err) {
      // Only fall back to deterministic local engine on network/offline failure, never on server 4xx validation error
      const isNetworkErr = err?.name === "TypeError" || err?.name === "TimeoutError" || err?.name === "AbortError";
      if (isNetworkErr && !token) {
        report = evaluateDeterministicQualityReport(fallbackInputs);
        window.currentAnalysisResult = report;
        renderFinalReportBox(report);
      } else if (isNetworkErr) {
        console.warn("Backend quality assessment unreachable, using deterministic local calculation:", err);
        report = evaluateDeterministicQualityReport(fallbackInputs);
        if (calcBtn) calcBtn.textContent = "✓ Report Generated (Offline)";
        window.currentAnalysisResult = report;
        renderFinalReportBox(report);
      } else {
        console.error("Quality grading error:", err);
        if (calcBtn) calcBtn.textContent = defaultBtnText;
        showToast(err?.message || "Failed to calculate quality grade. Please check your inputs and try again.", "error");
      }
    } finally {
      if (calcBtn) {
        calcBtn.disabled = false;
      }
    }
  };

  // 6. Render Final Report Box
  function renderFinalReportBox(report) {
    const box = document.getElementById("finalReportBox");
    if (!box) return;

    const rulesEl = document.getElementById("reportRulesVersionBadge");
    if (rulesEl) rulesEl.textContent = report.rulesVersion || "Rules v1.0.0-provisional";

    const dateEl = document.getElementById("reportDateText");
    if (dateEl) dateEl.textContent = new Date(report.createdAt || Date.now()).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });

    const stampEl = document.getElementById("reportGradeStamp");
    if (stampEl) {
      stampEl.textContent = report.qualityGrade;
      stampEl.className = `grade-stamp grade-${report.qualityGrade.toLowerCase()}`;
    }

    const titleEl = document.getElementById("reportGradeTitle");
    if (titleEl) {
      const gTitle = report.qualityGrade === "A" ? "High Quality" : report.qualityGrade === "B" ? "Medium Quality" : "Low Quality";
      titleEl.textContent = `Grade ${report.qualityGrade} (${gTitle})`;
    }

    const catEl = document.getElementById("reportCategoryText");
    if (catEl) catEl.textContent = `${report.wasteCategory} • Certified Agricultural Waste`;

    const scoreEl = document.getElementById("reportScoreText");
    if (scoreEl) scoreEl.innerHTML = `${report.qualityScore}<small style="font-size:14px">/100</small>`;

    const compEl = document.getElementById("reportCompletenessText");
    if (compEl) {
      compEl.textContent = `Assessment Completeness: ${report.completenessPercentage}% ${report.completenessPercentage < 100 ? '(Moisture unmeasured)' : '(All parameters verified)'}`;
    }

    // Breakdown bars
    const bd = report.scoreBreakdown || { visualScore: 30, damageScore: 25, contaminationScore: 25, moistureScore: 20 };
    const barV = document.getElementById("barVisual");
    const valV = document.getElementById("valVisual");
    if (barV) barV.style.width = `${Math.round((bd.visualScore / 30) * 100)}%`;
    if (valV) valV.textContent = `${bd.visualScore}/30`;

    const barD = document.getElementById("barDamage");
    const valD = document.getElementById("valDamage");
    if (barD) barD.style.width = `${Math.round((bd.damageScore / 25) * 100)}%`;
    if (valD) valD.textContent = `${bd.damageScore}/25`;

    const barC = document.getElementById("barContam");
    const valC = document.getElementById("valContam");
    if (barC) barC.style.width = `${Math.round((bd.contaminationScore / 25) * 100)}%`;
    if (valC) valC.textContent = `${bd.contaminationScore}/25`;

    const barM = document.getElementById("barMoist");
    const valM = document.getElementById("valMoist");
    if (barM) barM.style.width = bd.moistureScore !== null ? `${Math.round((bd.moistureScore / 20) * 100)}%` : "0%";
    if (valM) valM.textContent = bd.moistureScore !== null ? `${bd.moistureScore}/20` : "Unknown (N/A)";

    // Recommendations
    const recsBox = document.getElementById("reportRecsContainer");
    if (recsBox) {
      recsBox.innerHTML = (report.recommendations || []).map(r => `
        <div class="rec-card ${r.suitable ? '' : 'unsuitable'}">
          <div class="rec-title-row">
            <h4>${r.application}</h4>
            <span class="obs-badge ${r.priority === 'High' ? 'grade-a' : r.priority === 'Medium' ? 'grade-b' : 'grade-c'}">${r.priority} Priority</span>
          </div>
          <p>${r.description}</p>
          <div style="font-size:11.5px;color:var(--muted);margin-top:6px">
            ${r.suitable ? '✓ Recommended for this certified batch' : '⚠ Not recommended due to purity/moisture constraints'}
          </div>
        </div>
      `).join("");
    }

    // Valuation
    const valTotal = document.getElementById("reportValuationTotal");
    if (valTotal) valTotal.textContent = `₹${Number(report.valuation.estimatedTotalPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const valRate = document.getElementById("reportValuationRate");
    if (valRate) valRate.textContent = `₹${Number(report.valuation.estimatedPricePerKg).toFixed(2)} / kg`;

    const valQty = document.getElementById("reportValuationQty");
    if (valQty) valQty.textContent = `${Number(report.farmerInputs?.quantityKg || report.quantityKg).toLocaleString()} kg`;

    const valBasis = document.getElementById("reportValuationBasis");
    if (valBasis) valBasis.textContent = report.valuation.valuationBasis;

    const valRel = document.getElementById("reportReliabilityBadge");
    if (valRel) {
      valRel.textContent = `${report.valuation.confidenceLevel} Reliability`;
      valRel.className = `obs-badge grade-${report.valuation.confidenceLevel === 'High' ? 'a' : 'b'}`;
    }

    box.classList.remove("hidden");
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    showToast(`Quality Assessment Complete: Grade ${report.qualityGrade} (${report.qualityScore}/100)!`, "success");
  }

  // 7. Publish Report as Listing
  window.publishReportAsListing = async function() {
    if (!ensureRoleAccess("generator", "Publishing Waste Listings")) return;
    const report = window.currentAnalysisResult;
    if (!report) {
      showToast("Please calculate a quality assessment first.", "error");
      return;
    }

    const latVal = document.getElementById("capturedLat")?.value ?? window.capturedFarmerGps?.lat;
    const lngVal = document.getElementById("capturedLng")?.value ?? window.capturedFarmerGps?.lng;
    if (!isValidGpsCoordPair(latVal, lngVal)) {
      showToast("GPS coordinates are required! Please click 📍 GPS in Step 4 to capture your real location before publishing.", "error");
      return;
    }
    const lat = Number(latVal);
    const lng = Number(lngVal);

    const btn = document.getElementById("btnPublishListing");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Publishing to Marketplace...";
    }

    let newListing = {
      id: `lst_ai_${Date.now()}`,
      name: report.wasteCategory,
      cropCategory: report.wasteCategory,
      quantity: report.farmerInputs?.quantityKg || report.quantityKg,
      availableQuantity: report.farmerInputs?.quantityKg || report.quantityKg,
      location: report.farmerInputs?.location || report.location,
      state: "Karnataka",
      lat,
      lng,
      type: "Sell",
      price: report.valuation.estimatedPricePerKg,
      farmerName: currentUser.name || "AgriCycle Farmer",
      farmerContact: currentUser.phone || "+91 98765 43210",
      emoji: getCategoryEmoji(report.wasteCategory),
      image: report.imageUrl || window.activePhotoData || "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80",
      verified: true,
      qualityGrade: `Grade ${report.qualityGrade} (${report.qualityScore}/100)`,
      moisture: report.farmerInputs?.moisturePercentage,
      dateAdded: new Date().toISOString().split("T")[0]
    };

    if (report._id || report.id) {
      try {
        const res = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/${report._id || report.id}/publish-listing`, {
          method: "POST",
          headers: getJsonAuthHeaders(),
          body: JSON.stringify({
            pricePerKg: report.valuation.estimatedPricePerKg,
            type: "Sell",
            location: {
              coordinates: [lng, lat],
              address: report.farmerInputs?.location || report.location || "GPS Verified Location",
            }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "🚀 Publish Verified Listing to Marketplace ↗";
          }
          showToast(data.message || "Could not publish listing to backend.", "error");
          return;
        }
        if (data?.data) {
          newListing = normalizeBackendListing(data.data);
        }
      } catch (_) {}
    }

    listings.unshift(newListing);
    saveData("agricycle_listings", listings);

    report.publishedListingId = newListing.id;
    const existingIdx = analyses.findIndex(x => (x.id === report.id || x._id === report._id));
    if (existingIdx >= 0) {
      analyses[existingIdx] = report;
    } else {
      analyses.unshift(report);
    }
    saveData("agricycle_analyses", analyses);

    showToast(`✓ Certified ${report.wasteCategory} Grade ${report.qualityGrade} published to Marketplace!`, "success");

    setTimeout(() => {
      window.location.href = "browse.html";
    }, 1000);
  };

  // 8. Save Report Only
  window.saveReportOnly = function() {
    if (!ensureRoleAccess("generator", "Saving Farmer Quality Reports")) return;
    const report = window.currentAnalysisResult;
    if (!report) {
      showToast("Please calculate a quality assessment first.", "error");
      return;
    }

    const existingIdx = analyses.findIndex(x => (x.id === report.id || x._id === report._id));
    if (existingIdx >= 0) {
      analyses[existingIdx] = report;
    } else {
      analyses.unshift(report);
    }
    saveData("agricycle_analyses", analyses);

    showToast("✓ Assessment report saved to your dashboard!", "success");
    setTimeout(() => {
      window.location.href = "dashboard.html";
    }, 800);
  };

  // 9. Reset Assessment Workflow
  window.resetAssessmentWorkflow = function() {
    if (typeof removePhoto === "function") removePhoto();
    window.currentVisionObservations = null;
    window.currentAnalysisResult = null;

    document.getElementById("finalReportBox")?.classList.add("hidden");
    document.getElementById("step3Card")?.classList.add("hidden");
    document.getElementById("step4Card")?.classList.add("hidden");
    document.getElementById("aiRejectionAlert")?.classList.add("hidden");
    document.getElementById("aiLoadingCard")?.classList.add("hidden");

    const qtyInput = document.getElementById("farmerQtyInput");
    if (qtyInput) qtyInput.value = "1000";

    const moistInput = document.getElementById("farmerMoistureInput");
    if (moistInput) {
      moistInput.value = "";
      moistInput.disabled = false;
      moistInput.placeholder = "e.g. 14.0 (if known)";
      moistInput.style.opacity = "1";
    }

    const moistCheck = document.getElementById("moistureUnknownCheckbox");
    if (moistCheck) moistCheck.checked = false;

    const notesInput = document.getElementById("farmerNotesInput");
    if (notesInput) notesInput.value = "";

    document.getElementById("step1Card")?.scrollIntoView({ behavior: "smooth" });
    showToast("Ready for new batch assessment.", "info");
  };
}

// ==========================================================================
// Quality Assessment & Valuation Helpers (Category, Heuristics, Deterministic Engine)
// ==========================================================================
function getCategoryEmoji(cat) {
  const c = (cat || "").toLowerCase();
  if (c.includes("rice") || c.includes("paddy")) return "🌾";
  if (c.includes("wheat")) return "🌾";
  if (c.includes("sugarcane") || c.includes("bagasse")) return "🎋";
  if (c.includes("coconut") || c.includes("coir")) return "🥥";
  if (c.includes("groundnut") || c.includes("peanut")) return "🥜";
  if (c.includes("corn") || c.includes("maize")) return "🌽";
  if (c.includes("banana")) return "🍌";
  if (c.includes("areca")) return "🍃";
  if (c.includes("cotton")) return "☁️";
  return "🌱";
}

function evaluateHeuristicVisionObservations(photo) {
  const cat = (photo && photo.toLowerCase().includes("bagasse")) ? "Sugarcane Bagasse" :
              (photo && photo.toLowerCase().includes("coconut")) ? "Coconut Husk" :
              (photo && photo.toLowerCase().includes("areca")) ? "Areca Leaf" : "Rice Straw";

  return {
    wasteType: cat,
    confidence: 0.94,
    visualObservations: {
      colour: cat === "Rice Straw" ? "Light golden" : cat === "Coconut Husk" ? "Fibrous brown" : cat === "Sugarcane Bagasse" ? "Pale brownish-yellow" : "Natural dry tan",
      visibleCondition: "Good",
      visibleDamage: "Low",
      visibleContamination: "Low",
      visibleDeterioration: "Not detected",
      fungalGrowth: "Not visibly detected"
    },
    visualQuality: {
      preliminaryGrade: "A",
      description: "Clean, consistent surface fiber pattern with minimal visible foreign matter.",
      confidence: 0.91
    },
    warnings: [],
    recommendedNextSteps: ["Verify moisture content with calibrated meter or laboratory drying oven"],
    modelUsed: "Edge Heuristic CV"
  };
}

function evaluateDeterministicQualityReport(data) {
  const cat = data.wasteCategory || "Rice Straw";
  const qty = Number(data.quantityKg || 1000);
  const moist = data.moisturePercentage !== null && data.moisturePercentage !== undefined ? Number(data.moisturePercentage) : null;
  const isUnknown = data.moistureUnknown || moist === null;

  const categoryThresholds = {
    "Rice Straw": { optimalMoist: 14, basePrice: { A: 2.50, B: 1.80, C: 1.10 } },
    "Rice Husk": { optimalMoist: 12, basePrice: { A: 2.30, B: 1.70, C: 1.00 } },
    "Wheat Straw": { optimalMoist: 13, basePrice: { A: 2.60, B: 1.90, C: 1.20 } },
    "Sugarcane Bagasse": { optimalMoist: 25, basePrice: { A: 2.20, B: 1.60, C: 1.00 } },
    "Coconut Husk": { optimalMoist: 18, basePrice: { A: 3.00, B: 2.10, C: 1.30 } },
    "Groundnut Shells": { optimalMoist: 12, basePrice: { A: 2.40, B: 1.70, C: 1.10 } },
    "Corn Stalks": { optimalMoist: 15, basePrice: { A: 2.00, B: 1.50, C: 0.90 } },
    "Banana Waste": { optimalMoist: 30, basePrice: { A: 1.80, B: 1.30, C: 0.80 } },
    "Areca Leaf": { optimalMoist: 12, basePrice: { A: 3.50, B: 2.40, C: 1.50 } },
    "Cotton Stalk": { optimalMoist: 15, basePrice: { A: 2.20, B: 1.60, C: 1.00 } },
    "Other Agricultural Residues": { optimalMoist: 16, basePrice: { A: 1.80, B: 1.30, C: 0.80 } }
  };

  const meta = categoryThresholds[cat] || categoryThresholds["Other Agricultural Residues"];

  const visualCond = (data.visualObservations?.visibleCondition || "Good").toLowerCase();
  const visualScore = visualCond.includes("good") ? 30 : visualCond.includes("fair") ? 20 : 10;

  const damageLevel = (data.visualObservations?.visibleDamage || "Low").toLowerCase();
  const damageScore = damageLevel.includes("low") ? 25 : damageLevel.includes("medium") ? 15 : 5;

  const contamLevel = (data.visualObservations?.visibleContamination || "Low").toLowerCase();
  const contamScore = contamLevel.includes("low") ? 25 : contamLevel.includes("medium") ? 15 : 0;

  let moistureScore = null;
  let completeness = 80;

  if (!isUnknown && moist !== null) {
    completeness = 100;
    if (moist <= meta.optimalMoist) {
      moistureScore = 20;
    } else if (moist <= meta.optimalMoist + 5) {
      moistureScore = 14;
    } else {
      moistureScore = 5;
    }
  }

  let totalScore = 0;
  if (moistureScore !== null) {
    totalScore = visualScore + damageScore + contamScore + moistureScore;
  } else {
    const rawSum = visualScore + damageScore + contamScore;
    totalScore = Math.round((rawSum / 80) * 100);
  }

  const fungalDetected = (data.visualObservations?.fungalGrowth || "").toLowerCase().includes("detect") &&
                        !(data.visualObservations?.fungalGrowth || "").toLowerCase().includes("not");

  let grade = "A";
  if (fungalDetected || contamLevel.includes("high")) {
    grade = "C";
  } else if (totalScore >= 80) {
    grade = "A";
  } else if (totalScore >= 60) {
    grade = "B";
  } else {
    grade = "C";
  }

  const baseRate = meta.basePrice[grade] || 1.80;
  const bulkIncentive = qty >= 3000 ? 0.20 : qty >= 1000 ? 0.10 : 0;
  const qualityDelta = totalScore >= 90 ? 0.10 : totalScore < 55 ? -0.10 : 0;
  const pricePerKg = Number((baseRate + bulkIncentive + qualityDelta).toFixed(2));
  const totalPrice = Number((pricePerKg * qty).toFixed(2));

  const allRecs = {
    "Rice Straw": [
      { application: "Mushroom Cultivation Substrate", priority: "High", description: "Optimal cellulose structure for oyster and paddy straw mushroom mycelium growth.", suitable: grade !== "C" && !fungalDetected },
      { application: "Livestock Fodder & Bedding", priority: "High", description: "Clean dry golden straw for cattle fodder roughage and animal shed bedding.", suitable: grade === "A" && !fungalDetected },
      { application: "Biomass Briquetting & Pelleting", priority: "Medium", description: "High calorific density for industrial boiler fuels and solid biofuel briquettes.", suitable: true }
    ],
    "Sugarcane Bagasse": [
      { application: "Biofuel Boiler Feedstock", priority: "High", description: "High-yield calorific fuel for sugar mill co-generation and paper mills.", suitable: true },
      { application: "Biodegradable Tableware Moulding", priority: "High", description: "Thermoformed biodegradable tableware, plates, and takeaway boxes.", suitable: grade === "A" },
      { application: "Organic Soil Composting", priority: "Medium", description: "Enriched carbonaceous substrate for organic composting and mulching.", suitable: true }
    ],
    "Coconut Husk": [
      { application: "Coir Geotextile & Fiber Yarn", priority: "High", description: "Strong natural fibers for erosion control blankets and horticultural ropes.", suitable: grade !== "C" },
      { application: "Horticultural Coco Peat Substrate", priority: "High", description: "High water retention growing media for polyhouse floriculture and nurseries.", suitable: grade !== "C" },
      { application: "Activated Carbon Precursor", priority: "Medium", description: "Dense lignin matrix for industrial water and air filtration activated carbon.", suitable: true }
    ],
    "Areca Leaf": [
      { application: "Biodegradable Areca Dinnerware", priority: "High", description: "Hot-pressed eco-friendly plates, bowls, and cutlery replacing single-use plastics.", suitable: grade === "A" && !fungalDetected },
      { application: "Mushroom Substrate Amendment", priority: "Medium", description: "Sterilized lignified leaf sheaths for specialty mushroom cultures.", suitable: grade !== "C" },
      { application: "Organic Mulch & Compost", priority: "Low", description: "Shredded organic mulch for weed suppression and soil moisture retention.", suitable: true }
    ]
  };

  const recs = allRecs[cat] || [
    { application: "Biomass Briquetting & Pelleting", priority: "High", description: "Clean compressed bio-pellets for commercial and industrial thermal energy.", suitable: true },
    { application: "Enriched Microbial Compost", priority: "Medium", description: "Aerobic microbial composting converting crop residues into nutrient-rich humus.", suitable: true },
    { application: "Biochar Pyrolysis", priority: "Medium", description: "Slow-pyrolysis biochar for long-term carbon sequestration and soil health.", suitable: true }
  ];

  return {
    id: `ana_local_${Date.now()}`,
    wasteCategory: cat,
    quantityKg: qty,
    qualityGrade: grade,
    qualityScore: totalScore,
    completenessPercentage: completeness,
    scoreBreakdown: {
      visualScore,
      damageScore,
      contaminationScore,
      moistureScore
    },
    valuation: {
      estimatedPricePerKg: pricePerKg,
      estimatedTotalPrice: totalPrice,
      valuationBasis: `Base benchmark: ₹${baseRate.toFixed(2)}/kg for Grade ${grade} with +₹${bulkIncentive.toFixed(2)}/kg bulk incentive and ${qualityDelta >= 0 ? '+' : ''}₹${qualityDelta.toFixed(2)}/kg score adjustment`,
      confidenceLevel: completeness === 100 ? "High" : "Medium"
    },
    recommendations: recs,
    visualObservations: data.visualObservations,
    visualQuality: data.visualQuality,
    farmerInputs: {
      quantityKg: qty,
      moisturePercentage: moist,
      moistureUnknown: isUnknown,
      storageCondition: data.storageCondition,
      harvestDate: data.harvestDate,
      location: data.location,
      notes: data.notes,
      isDried: data.isDried
    },
    rulesVersion: "1.0.0-provisional",
    createdAt: new Date().toISOString(),
    imageUrl: data.imageUrl
  };
}

// ==========================================================================
// 9. Environmental Impact & Stubble Burning Calculator (`impact.html`)
// ==========================================================================
function initImpactCalculator() {
  const slider = document.getElementById("calcKgSlider");
  const sliderLabel = document.getElementById("calcKgValue");
  const cropSelect = document.getElementById("calcCropType");

  const co2El = document.getElementById("calcCo2Val");
  const pmEl = document.getElementById("calcPmVal");
  const compostEl = document.getElementById("calcCompostVal");
  const farmersEl = document.getElementById("calcFarmersVal");

  // Populate top public impact cards from completed exchanges only
  const divertedEl = document.getElementById("impactDivertedVal");
  const publicCo2El = document.getElementById("impactCo2Val");
  const revenueEl = document.getElementById("impactRevenueVal");
  const statusEl = document.getElementById("impactDataStatus");

  async function loadPublicImpactTotals() {
    if (!divertedEl && !publicCo2El && !revenueEl) return;
    try {
      const res = await fetch(`${window.getAgriCycleApiBase()}/api/exchanges/impact-summary`);
      if (res.ok) {
        const payload = await res.json();
        const d = payload?.data;
        if (payload?.success && d) {
          if (divertedEl) divertedEl.textContent = `${Number(d.totalBiomassDivertedKg || 0).toLocaleString()} kg`;
          if (publicCo2El) publicCo2El.textContent = `~${Number(d.totalCo2MitigatedKg || 0).toLocaleString()} kg`;
          if (revenueEl) revenueEl.textContent = `₹${Number(d.totalFarmerRevenueRs || 0).toLocaleString("en-IN")}`;
          if (statusEl) {
            const storageLabel = d.storageMode === "mongodb" ? "MongoDB" : "Persistent Store";
            statusEl.textContent = `🟢 Live Backend Totals (${storageLabel} · ${d.totalExchangesCompleted || 0} completed exchange${d.totalExchangesCompleted === 1 ? "" : "s"})`;
          }
          return;
        }
      }
    } catch (_) {}

    // Offline fallback: compute strictly from completed sample/cached exchanges
    const completedLocal = requests.filter(r => r.status === "completed");
    const localKg = completedLocal.reduce((s, r) => s + Number(r.quantity || 0), 0);
    const localCo2 = Math.round(localKg * 1.45);
    const localRev = completedLocal.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
    if (divertedEl) divertedEl.textContent = `${localKg.toLocaleString()} kg`;
    if (publicCo2El) publicCo2El.textContent = `~${localCo2.toLocaleString()} kg`;
    if (revenueEl) revenueEl.textContent = `₹${localRev.toLocaleString("en-IN")}`;
    if (statusEl) {
      statusEl.textContent = `🟡 Sample / Offline Demo Totals (${completedLocal.length} completed sample exchange${completedLocal.length === 1 ? "" : "s"})`;
    }
  }
  loadPublicImpactTotals();

  if (!slider) return;

  function updateCalc() {
    const kg = Number(slider.value);
    if (sliderLabel) sliderLabel.textContent = `${kg.toLocaleString()} kg`;

    const crop = cropSelect?.value || "paddy";
    let co2Factor = 1.45; // 1.45 kg CO2e per kg burnt
    let pmFactor = 0.008; // 8g particulate matter per kg
    let compostRatio = 0.65;

    if (crop === "bagasse") {
      co2Factor = 1.25;
      pmFactor = 0.006;
      compostRatio = 0.75;
    } else if (crop === "coconut") {
      co2Factor = 1.1;
      pmFactor = 0.004;
      compostRatio = 0.85;
    }

    const co2Saved = Math.round(kg * co2Factor);
    const pmSavedKg = (kg * pmFactor).toFixed(1);
    const compostGenerated = Math.round(kg * compostRatio);
    const farmersSupported = Math.max(1, Math.round(kg / 800));

    if (co2El) co2El.textContent = `${co2Saved.toLocaleString()} kg`;
    if (pmEl) pmEl.textContent = `${pmSavedKg} kg`;
    if (compostEl) compostEl.textContent = `${compostGenerated.toLocaleString()} kg`;
    if (farmersEl) farmersEl.textContent = farmersSupported;
  }

  slider.addEventListener("input", updateCalc);
  cropSelect?.addEventListener("change", updateCalc);
  updateCalc();
}

// ==========================================================================
// ==========================================================================
// 10. AI Chatbot Assistant ("AgriBot") - Powered by Real Generative AI LLM
// ==========================================================================
function setupAgriBot() {
  const bubble = document.getElementById("agriBotBubble");
  const windowEl = document.getElementById("agriBotWindow");
  if (!windowEl) return;

  // 1. Augment Chat Header with Controls if not already present
  const header = windowEl.querySelector(".chatbot-header");
  if (header && !header.querySelector(".chat-header-actions")) {
    header.innerHTML = `
      <div class="chat-header-title">
        <h4><span class="chat-status-dot"></span>🤖 AgriBot Assistant</h4>
        <span class="chat-ai-badge">AI Powered</span>
      </div>
      <div class="chat-header-actions">
        <button id="agriBotNewChat" class="chat-hdr-btn" type="button" title="Start new conversation">➕</button>
        <button id="agriBotHistoryBtn" class="chat-hdr-btn" type="button" title="Conversation history">🕒</button>
        <button id="agriBotLangBtn" class="chat-hdr-btn" type="button" title="Language (EN / ಕನ್ನಡ / हिंदी)">🌐</button>
        <button id="agriBotClear" class="chat-hdr-btn" type="button" title="Clear conversation">🗑️</button>
        <button id="agriBotMaximize" class="chat-hdr-btn" type="button" title="Maximize/Restore window">⤢</button>
        <button id="agriBotClose" class="chat-hdr-btn" type="button" title="Close">✕</button>
      </div>
    `;
  }

  // 1.1 Inject History Drawer and Language Menu if not present
  let historyDrawer = document.getElementById("agriBotHistoryDrawer");
  if (!historyDrawer) {
    historyDrawer = document.createElement("div");
    historyDrawer.id = "agriBotHistoryDrawer";
    historyDrawer.className = "chat-history-drawer hidden";
    historyDrawer.innerHTML = `
      <div class="history-drawer-header">
        <h5>🕒 Saved Conversations</h5>
        <button id="agriBotCloseHistory" class="chat-hdr-btn" type="button" title="Close history">✕</button>
      </div>
      <div id="agriBotHistoryList" class="history-list"></div>
    `;
    windowEl.insertBefore(historyDrawer, header.nextSibling);
  }

  let langMenu = document.getElementById("agriBotLangMenu");
  if (!langMenu) {
    langMenu = document.createElement("div");
    langMenu.id = "agriBotLangMenu";
    langMenu.className = "chat-lang-menu hidden";
    langMenu.innerHTML = `
      <button type="button" class="lang-opt-btn active" data-lang="auto">🌐 Auto-detect</button>
      <button type="button" class="lang-opt-btn" data-lang="en">🇬🇧 English</button>
      <button type="button" class="lang-opt-btn" data-lang="kn">🇮🇳 ಕನ್ನಡ (Kannada)</button>
      <button type="button" class="lang-opt-btn" data-lang="hi">🇮🇳 हिंदी (Hindi)</button>
    `;
    windowEl.insertBefore(langMenu, header.nextSibling);
  }

  const closeBtn = document.getElementById("agriBotClose");
  const maxBtn = document.getElementById("agriBotMaximize");
  const clearBtn = document.getElementById("agriBotClear");
  const newChatBtn = document.getElementById("agriBotNewChat");
  const historyBtn = document.getElementById("agriBotHistoryBtn");
  const closeHistoryBtn = document.getElementById("agriBotCloseHistory");
  const langBtn = document.getElementById("agriBotLangBtn");
  const sendBtn = document.getElementById("agriBotSend");
  const input = document.getElementById("agriBotInput");
  const msgContainer = document.getElementById("agriBotMessages");
  const pills = document.querySelectorAll(".chat-pill");
  const inputBar = windowEl.querySelector(".chatbot-input-bar");

  // 1.2 Inject Attachment Preview Bar and Buttons into Input Bar
  let attachedPreview = document.getElementById("agriBotAttachedPreview");
  if (!attachedPreview && inputBar) {
    attachedPreview = document.createElement("div");
    attachedPreview.id = "agriBotAttachedPreview";
    attachedPreview.className = "chat-attached-preview";
    attachedPreview.style.display = "none";
    inputBar.parentNode.insertBefore(attachedPreview, inputBar);
  }

  let fileInput = document.getElementById("agriBotFileInput");
  let attachBtn = document.getElementById("agriBotAttach");
  if (inputBar && !attachBtn) {
    fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.id = "agriBotFileInput";
    fileInput.style.display = "none";
    fileInput.accept = ".pdf,.txt,.csv,.docx,.xlsx,.doc,.xls,.json,.md";

    attachBtn = document.createElement("button");
    attachBtn.id = "agriBotAttach";
    attachBtn.className = "bot-attach-btn";
    attachBtn.type = "button";
    attachBtn.title = "Attach document (PDF, TXT, CSV, DOCX, XLSX)";
    attachBtn.innerHTML = "📎";

    inputBar.insertBefore(attachBtn, input);
    inputBar.appendChild(fileInput);
  }

  let pauseBtn = document.getElementById("agriBotPause");
  let stopBtn = document.getElementById("agriBotStop");
  if (inputBar && !stopBtn) {
    pauseBtn = document.createElement("button");
    pauseBtn.id = "agriBotPause";
    pauseBtn.className = "bot-pause-btn";
    pauseBtn.type = "button";
    pauseBtn.title = "Pause generation";
    pauseBtn.style.display = "none";
    pauseBtn.innerHTML = "⏸️";

    stopBtn = document.createElement("button");
    stopBtn.id = "agriBotStop";
    stopBtn.className = "bot-stop-btn";
    stopBtn.type = "button";
    stopBtn.title = "Stop generation";
    stopBtn.style.display = "none";
    stopBtn.innerHTML = "⏹️";

    inputBar.appendChild(pauseBtn);
    inputBar.appendChild(stopBtn);
  }

  // 2. Window Visibility and Sizing Handlers
  window.openAgriBot = function() {
    windowEl.classList.remove("hidden");
    if (input) setTimeout(() => input.focus(), 150);
  };

  window.toggleAgriBot = function() {
    windowEl.classList.toggle("hidden");
    if (!windowEl.classList.contains("hidden") && input) {
      setTimeout(() => input.focus(), 150);
    }
  };

  window.toggleAgriBotMaximize = function() {
    windowEl.classList.toggle("maximized");
    const isMax = windowEl.classList.contains("maximized");
    if (maxBtn) {
      maxBtn.textContent = isMax ? "🗗" : "⤢";
      maxBtn.title = isMax ? "Restore window size" : "Expand window";
    }
  };

  bubble?.addEventListener("click", window.toggleAgriBot);
  closeBtn?.addEventListener("click", () => windowEl.classList.add("hidden"));
  maxBtn?.addEventListener("click", window.toggleAgriBotMaximize);

  document.querySelectorAll("#topbarChatbotBtn, [data-open-chatbot]").forEach(btn => {
    btn.addEventListener("click", window.openAgriBot);
  });

  // 3. Multi-Conversation Management & Persistence
  let conversations = [];
  let currentConvId = null;

  try {
    const savedConvs = localStorage.getItem("agricycle_conversations");
    if (savedConvs) {
      conversations = JSON.parse(savedConvs);
      if (!Array.isArray(conversations)) conversations = [];
    }
  } catch (_) {
    conversations = [];
  }

  // Migration from legacy single-history format
  if (conversations.length === 0) {
    let legacyHistory = [];
    try {
      const saved = localStorage.getItem("agricycle_chat_history");
      if (saved) legacyHistory = JSON.parse(saved) || [];
    } catch (_) {}

    const firstConv = {
      id: "conv-" + Date.now(),
      title: legacyHistory.length > 0 && legacyHistory[0]?.content ? legacyHistory[0].content.slice(0, 32) : "Welcome Conversation",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: legacyHistory
    };
    conversations = [firstConv];
    currentConvId = firstConv.id;
    saveConversations();
  } else {
    currentConvId = localStorage.getItem("agricycle_active_conv_id") || conversations[0].id;
  }

  function getActiveConversation() {
    let conv = conversations.find(c => c.id === currentConvId);
    if (!conv) {
      conv = conversations[0] || {
        id: "conv-" + Date.now(),
        title: "New Conversation",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: []
      };
      currentConvId = conv.id;
    }
    return conv;
  }

  function saveConversations() {
    try {
      localStorage.setItem("agricycle_conversations", JSON.stringify(conversations.slice(0, 30)));
      localStorage.setItem("agricycle_active_conv_id", currentConvId);
      // Keep legacy key in sync for backwards compatibility
      const active = getActiveConversation();
      localStorage.setItem("agricycle_chat_history", JSON.stringify(active.messages.slice(-20)));
    } catch (_) {}
  }

  function renderHistoryList() {
    const listEl = document.getElementById("agriBotHistoryList");
    if (!listEl) return;
    listEl.innerHTML = "";

    if (conversations.length === 0) {
      listEl.innerHTML = '<div style="padding:14px;font-size:11px;color:var(--text-light);text-align:center;">No saved conversations</div>';
      return;
    }

    conversations.forEach(conv => {
      const itemEl = document.createElement("div");
      itemEl.className = "history-item" + (conv.id === currentConvId ? " active" : "");
      const timeStr = new Date(conv.updatedAt).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      const msgCount = (conv.messages || []).length;

      itemEl.innerHTML = `
        <div class="history-item-info">
          <div class="history-item-title">${escapeHtml(conv.title || "Conversation")}</div>
          <div class="history-item-meta">${timeStr} • ${msgCount} msgs</div>
        </div>
        <button type="button" class="history-item-delete" title="Delete conversation">🗑️</button>
      `;

      itemEl.addEventListener("click", (e) => {
        if (e.target.closest(".history-item-delete")) return;
        switchConversation(conv.id);
        historyDrawer.classList.add("hidden");
      });

      const delBtn = itemEl.querySelector(".history-item-delete");
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteConversation(conv.id);
      });

      listEl.appendChild(itemEl);
    });
  }

  function switchConversation(convId) {
    if (isGenerating) stopAgriBotGeneration();
    currentConvId = convId;
    saveConversations();
    rehydrateActiveConversation();
  }

  function startNewConversation() {
    if (isGenerating) stopAgriBotGeneration();
    const newConv = {
      id: "conv-" + Date.now(),
      title: "New Conversation",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: []
    };
    conversations.unshift(newConv);
    currentConvId = newConv.id;
    saveConversations();
    rehydrateActiveConversation();
    historyDrawer.classList.add("hidden");
    if (typeof showToast === "function") showToast("Started new conversation", "info");
  }

  function deleteConversation(convId) {
    conversations = conversations.filter(c => c.id !== convId);
    if (conversations.length === 0) {
      startNewConversation();
      return;
    }
    if (currentConvId === convId) {
      currentConvId = conversations[0].id;
    }
    saveConversations();
    renderHistoryList();
    rehydrateActiveConversation();
  }

  newChatBtn?.addEventListener("click", startNewConversation);
  historyBtn?.addEventListener("click", () => {
    historyDrawer.classList.toggle("hidden");
    langMenu.classList.add("hidden");
    if (!historyDrawer.classList.contains("hidden")) {
      renderHistoryList();
    }
  });
  closeHistoryBtn?.addEventListener("click", () => historyDrawer.classList.add("hidden"));

  // 4. Multilingual Selection Handling
  let selectedLanguage = localStorage.getItem("agricycle_chat_lang") || "auto";

  function updateLangUI() {
    if (langMenu) {
      langMenu.querySelectorAll(".lang-opt-btn").forEach(btn => {
        const lang = btn.dataset.lang;
        btn.classList.toggle("active", lang === selectedLanguage);
      });
    }
    if (langBtn) {
      const labels = { auto: "🌐", en: "🇬🇧", kn: "ಕನ್ನಡ", hi: "हिंदी" };
      langBtn.innerHTML = labels[selectedLanguage] || "🌐";
    }
  }
  updateLangUI();

  langBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    langMenu.classList.toggle("hidden");
    historyDrawer.classList.add("hidden");
  });

  langMenu?.querySelectorAll(".lang-opt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedLanguage = btn.dataset.lang || "auto";
      localStorage.setItem("agricycle_chat_lang", selectedLanguage);
      updateLangUI();
      langMenu.classList.add("hidden");
      if (typeof showToast === "function") {
        const names = { auto: "Auto-detect", en: "English", kn: "Kannada (ಕನ್ನಡ)", hi: "Hindi (हिंदी)" };
        showToast(`Language: ${names[selectedLanguage]}`, "info");
      }
    });
  });

  document.addEventListener("click", (e) => {
    if (langMenu && !langMenu.contains(e.target) && e.target !== langBtn) {
      langMenu.classList.add("hidden");
    }
  });

  // 5. Document File Attachment Handling
  let activeAttachedFile = null;

  function setAttachedFile(file) {
    activeAttachedFile = file;
    if (!attachedPreview) return;
    if (file) {
      const sizeKb = Math.round(file.size / 1024);
      attachedPreview.style.display = "flex";
      attachedPreview.innerHTML = `
        <span class="chat-attached-badge">📄 ${escapeHtml(file.name)} (${sizeKb} KB)</span>
        <button type="button" class="remove-attach-btn" title="Remove attachment">✕</button>
      `;
      attachedPreview.querySelector(".remove-attach-btn")?.addEventListener("click", () => {
        setAttachedFile(null);
      });
    } else {
      attachedPreview.style.display = "none";
      attachedPreview.innerHTML = "";
      if (fileInput) fileInput.value = "";
    }
  }

  attachBtn?.addEventListener("click", () => {
    if (isGenerating) return;
    fileInput?.click();
  });

  fileInput?.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      if (file.size > 10 * 1024 * 1024) {
        if (typeof showToast === "function") showToast("File size limit is 10MB", "error");
        return;
      }
      setAttachedFile(file);
      if (typeof showToast === "function") showToast(`Attached ${file.name}`, "info");
    }
  });

  // 6. Active Generation Controller State
  let activeAbortController = null;
  let activeReader = null;
  let isGenerating = false;
  let isGenerationPaused = false;
  let pauseBuffer = [];
  let currentBotContentEl = null;
  let currentBotMsgEl = null;
  let currentBotRawText = "";

  function setGeneratingState(generating, paused = false) {
    isGenerating = generating;
    isGenerationPaused = paused;

    if (generating) {
      if (sendBtn) sendBtn.style.display = "none";
      if (pauseBtn) {
        pauseBtn.style.display = "inline-flex";
        pauseBtn.innerHTML = paused ? "▶️" : "⏸️";
        pauseBtn.title = paused ? "Resume generation" : "Pause generation";
      }
      if (stopBtn) {
        stopBtn.style.display = "inline-flex";
      }
      if (input) {
        input.disabled = true;
        input.placeholder = paused ? "Generation paused..." : "AgriBot is responding...";
      }
    } else {
      if (sendBtn) {
        sendBtn.style.display = "inline-flex";
        sendBtn.disabled = false;
      }
      if (pauseBtn) pauseBtn.style.display = "none";
      if (stopBtn) stopBtn.style.display = "none";
      if (input) {
        input.disabled = false;
        input.placeholder = "Ask AgriBot a question...";
      }
    }
  }

  window.clearAgriBotHistory = function() {
    if (isGenerating) stopAgriBotGeneration();
    const active = getActiveConversation();
    active.messages = [];
    active.updatedAt = new Date().toISOString();
    saveConversations();
    rehydrateActiveConversation();
    if (typeof showToast === "function") showToast("Conversation cleared", "info");
  };
  clearBtn?.addEventListener("click", window.clearAgriBotHistory);

  // 7. Markdown Formatter with Code Syntax Wrappers & Tables
  function formatChatMarkdown(raw) {
    if (!raw) return "";

    let text = String(raw);

    // 7.1 Extract code blocks first (preserving raw unescaped code)
    const codeBlocks = [];
    text = text.replace(/```([a-zA-Z0-9_\-\+]*)\n?([\s\S]*?)```/g, (match, lang, code) => {
      const ph = `@@AGRI_CODE_BLOCK_${codeBlocks.length}@@`;
      codeBlocks.push({ lang: (lang || "code").trim(), code: code.trim() });
      return ph;
    });

    // 7.2 Extract inline code BEFORE HTML escaping (prevents double escaping of quotes and brackets)
    const inlineCodes = [];
    text = text.replace(/`([^`\n]+)`/g, (match, code) => {
      const ph = `@@AGRI_INLINE_CODE_${inlineCodes.length}@@`;
      inlineCodes.push(code);
      return ph;
    });

    // 7.3 Escape HTML on prose text ONLY (protects raw user text without double-escaping code contents)
    text = escapeHtml(text);

    // 7.4 Markdown tables
    text = text.replace(/((?:\|[^\n]+\|\r?\n)+)/g, match => {
      const lines = match.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) return match;
      const headers = lines[0].split("|").slice(1, -1).map(h => h.trim());
      if (!lines[1].includes("-")) return match;
      let table = '<div class="chat-table-wrap"><table class="chat-table"><thead><tr>';
      headers.forEach(h => { table += `<th>${h}</th>`; });
      table += '</tr></thead><tbody>';
      for (let i = 2; i < lines.length; i++) {
        const cells = lines[i].split("|").slice(1, -1).map(c => c.trim());
        table += '<tr>';
        cells.forEach(c => { table += `<td>${c}</td>`; });
        table += '</tr>';
      }
      table += '</tbody></table></div>';
      return table;
    });

    // 7.4.1 Markdown Links [text](url)
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, linkText, url) => {
      const isExternal = url.startsWith('http://') || url.startsWith('https://');
      const targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${url}"${targetAttr} class="chat-inline-link">${linkText} ↗</a>`;
    });

    // 7.5 Headings
    text = text.replace(/^#### (.*?)$/gm, '<h4>$1</h4>');
    text = text.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    text = text.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    text = text.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // 7.6 Blockquotes
    text = text.replace(/^> (.*?)$/gm, '<blockquote>$1</blockquote>');

    // 7.7 Bold & Italics
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^\*\n]+?)\*/g, '<em>$1</em>');
    text = text.replace(/(^|\s)_([^_ \n]+?)_(\s|$)/g, '$1<em>$2</em>$3');

    // 7.8 Restore inline code (escaped exactly once)
    inlineCodes.forEach((ic, idx) => {
      text = text.replaceAll(`@@AGRI_INLINE_CODE_${idx}@@`, `<code>${escapeHtml(ic)}</code>`);
    });

    // 7.9 Unordered lists
    text = text.replace(/(?:^|\n)([\*\-] [^\n]+(?:\n[\*\-] [^\n]+)*)/g, (m, list) => {
      const items = list.split(/\n[\*\-] /).map((it, idx) => {
        const clean = idx === 0 ? it.replace(/^[\*\-] /, "") : it;
        return `<li>${clean.trim()}</li>`;
      }).join("");
      return `<ul>${items}</ul>`;
    });

    // 7.10 Ordered lists
    text = text.replace(/(?:^|\n)(\d+\. [^\n]+(?:\n\d+\. [^\n]+)*)/g, (m, list) => {
      const items = list.split(/\n\d+\. /).map((it, idx) => {
        const clean = idx === 0 ? it.replace(/^\d+\. /, "") : it;
        return `<li>${clean.trim()}</li>`;
      }).join("");
      return `<ol>${items}</ol>`;
    });

    // 7.11 Paragraphs and line breaks
    const paragraphs = text.split(/\n\s*\n/);
    text = paragraphs.map(p => {
      p = p.trim();
      if (!p) return "";
      if (/^<(h[1-4]|ul|ol|blockquote|div|table)/i.test(p)) return p;
      return `<p>${p.replace(/\n/g, "<br>")}</p>`;
    }).filter(Boolean).join("");

    // 7.12 Restore code blocks (escaped exactly once)
    codeBlocks.forEach((cb, idx) => {
      const ph = `@@AGRI_CODE_BLOCK_${idx}@@`;
      const escaped = escapeHtml(cb.code);
      const langLabel = (cb.lang || "code").toUpperCase();
      const blockHtml = `
        <div class="code-block-wrap">
          <div class="code-block-header">
            <span class="code-lang-badge">${langLabel}</span>
            <button type="button" class="copy-code-btn" onclick="window.copyChatCode(this)">📋 Copy Code</button>
          </div>
          <pre><code class="language-${cb.lang}">${escaped}</code></pre>
        </div>
      `.trim();
      text = text.replaceAll(ph, blockHtml);
    });

    // 7.13 Clean any residual or legacy malformed placeholders
    text = text.replace(/__(?:CODE_BLOCK|INLINE_CODE)_\d+__/g, "");
    text = text.replace(/\b(?:CODE_BLOCK|INLINE_CODE)_\d+\b/g, "");

    return text;
  }

  // 8. Global Action Handlers: Copy Code, Copy Response, Regenerate
  window.copyChatCode = function(btn) {
    const codeEl = btn.closest(".code-block-wrap")?.querySelector("pre code");
    if (!codeEl) return;
    const codeText = codeEl.textContent || "";
    navigator.clipboard.writeText(codeText).then(() => {
      const orig = btn.innerHTML;
      btn.innerHTML = "✓ Copied!";
      setTimeout(() => { btn.innerHTML = orig; }, 1800);
    }).catch(() => {
      if (typeof showToast === "function") showToast("Failed to copy code", "error");
    });
  };

  window.copyChatResponse = function(btn) {
    const msg = btn.closest(".chat-msg.bot");
    if (!msg) return;
    const raw = msg.dataset.rawText || msg.innerText || "";
    navigator.clipboard.writeText(raw).then(() => {
      const orig = btn.innerHTML;
      btn.innerHTML = "✓ Copied";
      setTimeout(() => { btn.innerHTML = orig; }, 1800);
    }).catch(() => {
      if (typeof showToast === "function") showToast("Failed to copy response", "error");
    });
  };

  // 9. UI Helpers: Typing Indicator & Message Rendering
  function showTypingIndicator(customText) {
    hideTypingIndicator();
    const indicator = document.createElement("div");
    indicator.className = "typing-bubble";
    indicator.id = "agriBotTypingIndicator";
    const label = customText || "AgriBot is thinking...";
    indicator.innerHTML = `
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span style="margin-left: 4px;">${escapeHtml(label)}</span>
    `;
    msgContainer.appendChild(indicator);
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  function hideTypingIndicator() {
    const el = document.getElementById("agriBotTypingIndicator");
    if (el) el.remove();
  }

  function appendBotFooter(botEl) {
    if (botEl.querySelector(".msg-footer")) return;

    const footer = document.createElement("div");
    footer.className = "msg-footer";
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    footer.innerHTML = `
      <span class="msg-time">${timeStr} • AgriBot</span>
      <div class="msg-actions">
        <button type="button" class="msg-btn copy-msg-btn" onclick="window.copyChatResponse(this)" title="Copy response">📋 Copy</button>
        <button type="button" class="msg-btn regen-msg-btn" onclick="window.regenerateChatResponse(this)" title="Regenerate response">🔄 Regenerate</button>
      </div>
    `;
    botEl.appendChild(footer);
  }

  // 10. Interactive Controls: Render User Message with Edit & Rerun
  function renderUserMessage(text, turnIndex) {
    const userEl = document.createElement("div");
    userEl.className = "chat-msg user";
    userEl.dataset.turnIndex = turnIndex;

    const textEl = document.createElement("div");
    textEl.className = "user-msg-text";
    textEl.textContent = text;
    userEl.appendChild(textEl);

    const actionsEl = document.createElement("div");
    actionsEl.className = "user-msg-actions";
    actionsEl.innerHTML = `
      <button type="button" class="user-action-btn edit-msg-btn" title="Edit question">✏️ Edit</button>
      <button type="button" class="user-action-btn rerun-msg-btn" title="Rerun question">🔁 Rerun</button>
    `;

    actionsEl.querySelector(".edit-msg-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (isGenerating) return;
      startEditingUserMessage(userEl, turnIndex);
    });

    actionsEl.querySelector(".rerun-msg-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (isGenerating) return;
      rerunUserQuestion(turnIndex);
    });

    userEl.appendChild(actionsEl);
    return userEl;
  }

  function startEditingUserMessage(userEl, turnIndex) {
    if (isGenerating) return;

    const active = getActiveConversation();
    // Restore any other open edit box
    msgContainer.querySelectorAll(".msg-edit-box").forEach(box => {
      const parent = box.closest(".chat-msg.user");
      const idx = parseInt(parent?.dataset.turnIndex, 10);
      if (!isNaN(idx) && active.messages[idx]) {
        const origEl = renderUserMessage(active.messages[idx].content, idx);
        parent.replaceWith(origEl);
      }
    });

    const currentText = active.messages[turnIndex]?.content || userEl.querySelector(".user-msg-text")?.textContent || "";

    userEl.innerHTML = `
      <div class="msg-edit-box">
        <textarea class="msg-edit-textarea" rows="2" aria-label="Edit question">${escapeHtml(currentText)}</textarea>
        <div class="msg-edit-actions">
          <button type="button" class="edit-btn edit-cancel-btn">Cancel</button>
          <button type="button" class="edit-btn edit-save-btn">Save & Submit</button>
        </div>
      </div>
    `;

    const textarea = userEl.querySelector(".msg-edit-textarea");
    const cancelBtn = userEl.querySelector(".edit-cancel-btn");
    const saveBtn = userEl.querySelector(".edit-save-btn");

    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      textarea.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          saveBtn.click();
        } else if (e.key === "Escape") {
          cancelBtn.click();
        }
      });
    }

    cancelBtn.addEventListener("click", () => {
      const restoredEl = renderUserMessage(currentText, turnIndex);
      userEl.replaceWith(restoredEl);
    });

    saveBtn.addEventListener("click", () => {
      const newText = textarea.value.trim();
      if (!newText) return;
      saveAndResubmitEdit(turnIndex, newText);
    });
  }

  function saveAndResubmitEdit(turnIndex, newText) {
    if (isGenerating) return;
    const active = getActiveConversation();
    active.messages = active.messages.slice(0, turnIndex);
    active.updatedAt = new Date().toISOString();
    saveConversations();

    const allMsgs = Array.from(msgContainer.querySelectorAll(".chat-msg"));
    allMsgs.forEach(m => {
      const idx = parseInt(m.dataset.turnIndex, 10);
      if (!isNaN(idx) && idx >= turnIndex) {
        m.remove();
      }
    });

    handleUserQuery(newText);
  }

  function rerunUserQuestion(turnIndex) {
    if (isGenerating) return;
    const active = getActiveConversation();
    const question = active.messages[turnIndex]?.content;
    if (!question) return;

    active.messages = active.messages.slice(0, turnIndex);
    active.updatedAt = new Date().toISOString();
    saveConversations();

    const allMsgs = Array.from(msgContainer.querySelectorAll(".chat-msg"));
    allMsgs.forEach(m => {
      const idx = parseInt(m.dataset.turnIndex, 10);
      if (!isNaN(idx) && idx >= turnIndex) {
        m.remove();
      }
    });

    handleUserQuery(question);
  }

  window.regenerateChatResponse = function(btn) {
    if (isGenerating) return;
    const active = getActiveConversation();

    let botTurnIdx = NaN;
    if (btn) {
      const targetBotEl = btn.closest(".chat-msg.bot");
      if (targetBotEl) botTurnIdx = parseInt(targetBotEl.dataset.turnIndex, 10);
    }

    if (isNaN(botTurnIdx)) {
      for (let i = active.messages.length - 1; i >= 0; i--) {
        if (active.messages[i].role === "assistant") {
          botTurnIdx = i;
          break;
        }
      }
    }

    if (isNaN(botTurnIdx) || botTurnIdx < 1) {
      if (typeof showToast === "function") showToast("No previous response to regenerate", "info");
      return;
    }

    const userTurnIdx = botTurnIdx - 1;
    const userQuestion = active.messages[userTurnIdx]?.content;
    if (!userQuestion) return;

    active.messages = active.messages.slice(0, botTurnIdx);
    active.updatedAt = new Date().toISOString();
    saveConversations();

    const allMsgs = Array.from(msgContainer.querySelectorAll(".chat-msg"));
    allMsgs.forEach(m => {
      const idx = parseInt(m.dataset.turnIndex, 10);
      if (!isNaN(idx) && idx >= botTurnIdx) {
        m.remove();
      }
    });

    handleUserQuery(userQuestion, true);
  };

  // 11. Stop / Cancel Generation Handler
  function stopAgriBotGeneration() {
    if (!isGenerating) return;

    isGenerating = false;
    isGenerationPaused = false;
    pauseBuffer = [];

    if (activeAbortController) {
      try { activeAbortController.abort(); } catch (_) {}
      activeAbortController = null;
    }
    if (activeReader) {
      try { activeReader.cancel().catch(() => {}); } catch (_) {}
      activeReader = null;
    }

    hideTypingIndicator();

    if (currentBotMsgEl) {
      currentBotMsgEl.classList.remove("generating");
      const pBadge = currentBotMsgEl.querySelector(".generation-paused-indicator");
      if (pBadge) pBadge.remove();

      if (currentBotRawText.trim().length === 0) {
        if (currentBotContentEl) {
          currentBotContentEl.innerHTML = `<p class="msg-interrupted"><em>⏹️ Generation cancelled.</em></p>`;
        }
        currentBotRawText = "Generation cancelled.";
      } else {
        if (!currentBotMsgEl.querySelector(".msg-interrupted-tag")) {
          const stopTag = document.createElement("div");
          stopTag.className = "msg-interrupted-tag";
          stopTag.innerHTML = "⏹️ Generation stopped";
          currentBotMsgEl.appendChild(stopTag);
        }
      }

      currentBotMsgEl.dataset.rawText = currentBotRawText;
      appendBotFooter(currentBotMsgEl);

      const active = getActiveConversation();
      const botTurnIndex = active.messages.length;
      currentBotMsgEl.dataset.turnIndex = botTurnIndex;
      active.messages.push({ role: "assistant", content: currentBotRawText });
      active.updatedAt = new Date().toISOString();
      saveConversations();
    }

    setGeneratingState(false);
    if (input) setTimeout(() => input.focus(), 100);
  }

  stopBtn?.addEventListener("click", stopAgriBotGeneration);

  // 12. Pause / Resume Handler
  function flushPauseBuffer() {
    if (pauseBuffer.length > 0 && currentBotContentEl) {
      while (pauseBuffer.length > 0) {
        currentBotRawText += pauseBuffer.shift();
      }
      currentBotContentEl.innerHTML = formatChatMarkdown(currentBotRawText);
      msgContainer.scrollTop = msgContainer.scrollHeight;
    }
  }

  pauseBtn?.addEventListener("click", () => {
    if (!isGenerating) return;
    isGenerationPaused = !isGenerationPaused;

    if (isGenerationPaused) {
      pauseBtn.innerHTML = "▶️";
      pauseBtn.title = "Resume generation";
      if (input) input.placeholder = "Generation paused...";
      if (currentBotMsgEl && !currentBotMsgEl.querySelector(".generation-paused-indicator")) {
        const pBadge = document.createElement("div");
        pBadge.className = "generation-paused-indicator";
        pBadge.innerHTML = "⏸️ Generation paused";
        currentBotMsgEl.appendChild(pBadge);
      }
    } else {
      pauseBtn.innerHTML = "⏸️";
      pauseBtn.title = "Pause generation";
      if (input) input.placeholder = "AgriBot is responding...";
      const pBadge = currentBotMsgEl?.querySelector(".generation-paused-indicator");
      if (pBadge) pBadge.remove();

      flushPauseBuffer();
    }
  });

  // 13. Core Dispatcher with Streaming, Document Upload & Multilingual
  async function handleUserQuery(query, isRegen = false) {
    const cleanQuery = String(query || "").trim();
    const hasAttachment = Boolean(activeAttachedFile);

    if (!cleanQuery && !hasAttachment) return;

    const active = getActiveConversation();
    const API_BASE = typeof window.getAgriCycleAiApiBase === "function"
      ? window.getAgriCycleAiApiBase()
      : window.getAgriCycleApiBase();

    // 13.1 Handle Document Upload Analysis
    if (hasAttachment) {
      const file = activeAttachedFile;
      setAttachedFile(null); // Clear attachment preview

      const displayText = cleanQuery ? `📄 **Attached Document**: \`${file.name}\`\n\n${cleanQuery}` : `📄 **Attached Document**: \`${file.name}\` (Analyze Document)`;
      const userTurnIndex = active.messages.length;
      const userEl = renderUserMessage(displayText, userTurnIndex);
      msgContainer.appendChild(userEl);
      msgContainer.scrollTop = msgContainer.scrollHeight;
      active.messages.push({ role: "user", content: displayText });
      if (active.messages.length <= 2) {
        active.title = `Document: ${file.name.slice(0, 24)}`;
      }
      active.updatedAt = new Date().toISOString();
      saveConversations();

      showTypingIndicator(`Analyzing document '${file.name}'...`);
      setGeneratingState(true, false);

      try {
        const formData = new FormData();
        formData.append("file", file);
        if (cleanQuery) formData.append("message", cleanQuery);
        formData.append("sessionId", active.id);

        const docRes = await fetch(`${API_BASE}/api/ai/document/analyze`, {
          method: "POST",
          headers: {
            "X-Session-Id": active.id
          },
          body: formData,
        });

        hideTypingIndicator();
        setGeneratingState(false);

        if (!docRes.ok) throw new Error(`HTTP ${docRes.status}`);
        const data = await docRes.json();
        const reply = data.reply || "Document processed successfully.";

        const botMsgEl = document.createElement("div");
        botMsgEl.className = "chat-msg bot";
        const botContentEl = document.createElement("div");
        botContentEl.className = "msg-content";
        botContentEl.innerHTML = formatChatMarkdown(reply);
        botMsgEl.appendChild(botContentEl);

        botMsgEl.dataset.rawText = reply;
        const botTurnIndex = active.messages.length;
        botMsgEl.dataset.turnIndex = botTurnIndex;
        appendBotFooter(botMsgEl);
        msgContainer.appendChild(botMsgEl);

        active.messages.push({ role: "assistant", content: reply });
        active.updatedAt = new Date().toISOString();
        saveConversations();
      } catch (docErr) {
        hideTypingIndicator();
        setGeneratingState(false);
        const errEl = document.createElement("div");
        errEl.className = "chat-msg bot";
        errEl.innerHTML = `<p style="color:var(--rose);">⚠️ <strong>Document Analysis Notice:</strong> Failed to analyze document (${escapeHtml(docErr.message)}). Please verify document format and backend connection.</p>`;
        msgContainer.appendChild(errEl);
      }

      msgContainer.scrollTop = msgContainer.scrollHeight;
      if (input) {
        input.value = "";
        setTimeout(() => input.focus(), 100);
      }
      return;
    }

    // 13.2 Multilingual Query Augmentation
    let queryPayload = cleanQuery;
    if (selectedLanguage === "kn") {
      queryPayload = `[Respond in Kannada / ಕನ್ನಡ]: ${cleanQuery}`;
    } else if (selectedLanguage === "hi") {
      queryPayload = `[Respond in Hindi / हिंदी]: ${cleanQuery}`;
    }

    if (!isRegen) {
      const userTurnIndex = active.messages.length;
      const userEl = renderUserMessage(cleanQuery, userTurnIndex);
      msgContainer.appendChild(userEl);
      msgContainer.scrollTop = msgContainer.scrollHeight;
      active.messages.push({ role: "user", content: cleanQuery });

      // Auto-generate conversation title from first user query
      if (active.messages.length <= 2) {
        active.title = cleanQuery.slice(0, 32);
      }
      active.updatedAt = new Date().toISOString();
      saveConversations();
    }

    showTypingIndicator();
    setGeneratingState(true, false);

    activeAbortController = new AbortController();
    activeReader = null;
    isGenerationPaused = false;
    pauseBuffer = [];
    currentBotRawText = "";

    const historyPayload = active.messages.slice(-10);
    let streamSuccess = false;
    currentBotMsgEl = null;
    currentBotContentEl = null;

    // 13.3 SSE Streaming
    try {
      const streamRes = await fetch(`${API_BASE}/api/ai/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Id": active.id
        },
        signal: activeAbortController.signal,
        body: JSON.stringify({
          message: queryPayload,
          history: historyPayload,
          sessionId: active.id
        })
      });

      if (streamRes.ok && streamRes.body) {
        hideTypingIndicator();
        currentBotMsgEl = document.createElement("div");
        currentBotMsgEl.className = "chat-msg bot generating";
        currentBotContentEl = document.createElement("div");
        currentBotContentEl.className = "msg-content";
        currentBotMsgEl.appendChild(currentBotContentEl);
        msgContainer.appendChild(currentBotMsgEl);

        const reader = streamRes.body.getReader();
        activeReader = reader;
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          if (!isGenerating || activeAbortController?.signal.aborted) {
            break;
          }

          let readRes;
          try {
            readRes = await reader.read();
          } catch (rErr) {
            if (activeAbortController?.signal.aborted || rErr.name === "AbortError") {
              break;
            }
            throw rErr;
          }

          const { done, value } = readRes;
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";

          for (const part of parts) {
            const line = part.trim();
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6));
                if (data.chunk) {
                  if (isGenerationPaused) {
                    pauseBuffer.push(data.chunk);
                  } else {
                    flushPauseBuffer();
                    currentBotRawText += data.chunk;
                    currentBotContentEl.innerHTML = formatChatMarkdown(currentBotRawText);
                    msgContainer.scrollTop = msgContainer.scrollHeight;
                  }
                }
              } catch (_) {}
            }
          }
        }

        // Wait if paused at finish
        while (isGenerationPaused && isGenerating && !activeAbortController?.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, 150));
        }

        if (isGenerating && !activeAbortController?.signal.aborted) {
          if (buffer.trim().startsWith("data: ")) {
            try {
              const data = JSON.parse(buffer.trim().slice(6));
              if (data.chunk) {
                if (isGenerationPaused) {
                  pauseBuffer.push(data.chunk);
                } else {
                  currentBotRawText += data.chunk;
                  currentBotContentEl.innerHTML = formatChatMarkdown(currentBotRawText);
                }
              }
            } catch (_) {}
          }

          flushPauseBuffer();

          if (currentBotRawText.trim().length > 0) {
            streamSuccess = true;
            currentBotMsgEl.classList.remove("generating");
            const pBadge = currentBotMsgEl.querySelector(".generation-paused-indicator");
            if (pBadge) pBadge.remove();

            currentBotMsgEl.dataset.rawText = currentBotRawText;
            const botTurnIndex = active.messages.length;
            currentBotMsgEl.dataset.turnIndex = botTurnIndex;
            appendBotFooter(currentBotMsgEl);
            active.messages.push({ role: "assistant", content: currentBotRawText });
            active.updatedAt = new Date().toISOString();
            saveConversations();
          }
        }
      }
    } catch (streamErr) {
      if (activeAbortController?.signal.aborted || streamErr.name === "AbortError") {
        return;
      }
      console.warn("AgriBot streaming unavailable, falling back to standard endpoint:", streamErr);
    }

    if (!isGenerating || activeAbortController?.signal.aborted) {
      return;
    }

    // 13.4 Standard Fallback
    if (!streamSuccess && isGenerating) {
      try {
        const fbRes = await fetch(`${API_BASE}/api/ai/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Session-Id": active.id
          },
          signal: activeAbortController.signal,
          body: JSON.stringify({
            message: queryPayload,
            history: historyPayload,
            sessionId: active.id
          })
        });

        hideTypingIndicator();
        if (!fbRes.ok) throw new Error(`HTTP ${fbRes.status}`);
        const data = await fbRes.json();
        const reply = data.reply || data.response || "I apologize, but I could not generate a response.";

        if (!currentBotMsgEl) {
          currentBotMsgEl = document.createElement("div");
          currentBotMsgEl.className = "chat-msg bot";
          currentBotContentEl = document.createElement("div");
          currentBotContentEl.className = "msg-content";
          currentBotMsgEl.appendChild(currentBotContentEl);
          msgContainer.appendChild(currentBotMsgEl);
        }

        currentBotMsgEl.classList.remove("generating");
        currentBotContentEl.innerHTML = formatChatMarkdown(reply);
        currentBotMsgEl.dataset.rawText = reply;
        const botTurnIndex = active.messages.length;
        currentBotMsgEl.dataset.turnIndex = botTurnIndex;
        appendBotFooter(currentBotMsgEl);
        active.messages.push({ role: "assistant", content: reply });
        active.updatedAt = new Date().toISOString();
        saveConversations();
      } catch (err) {
        if (activeAbortController?.signal.aborted || err.name === "AbortError") {
          return;
        }
        hideTypingIndicator();
        const errEl = document.createElement("div");
        errEl.className = "chat-msg bot";
        const isRemoteShared = API_BASE.startsWith("http") && !API_BASE.includes("localhost") && !API_BASE.includes("127.0.0.1");
        const connectionAdvice = isRemoteShared
          ? `Could not reach the shared AgriCycle AI backend (<code>${escapeHtml(API_BASE)}</code>). The service may be starting up from a free-tier sleep state or experiencing a temporary network issue. Please wait a few moments and try again.`
          : `Could not connect to the local AgriCycle backend (<code>${escapeHtml(API_BASE || window.location.origin)}</code>). Please ensure your local backend is running (<code>npm start</code> in <code>server/</code>).`;

        errEl.innerHTML = `
          <p style="color:var(--rose);">⚠️ <strong>Service Notice:</strong> ${connectionAdvice}</p>
        `;
        msgContainer.appendChild(errEl);
      }
    }

    hideTypingIndicator();
    setGeneratingState(false);
    activeAbortController = null;
    activeReader = null;
    currentBotMsgEl = null;
    currentBotContentEl = null;
    if (input) {
      input.value = "";
      setTimeout(() => input.focus(), 100);
    }
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  // 14. Rehydrate active conversation
  function rehydrateActiveConversation() {
    if (!msgContainer) return;
    const active = getActiveConversation();
    msgContainer.innerHTML = "";

    if (!active.messages || active.messages.length === 0) {
      msgContainer.innerHTML = `
        <div class="chat-msg bot" data-raw-text="Hello! I am AgriBot, your intelligent assistant powered by generative AI.">
          <p>👋 Hello! I am <strong>AgriBot</strong>, your intelligent assistant powered by generative AI.</p>
          <p>I can help you with <strong>agricultural waste valuation</strong>, <strong>crop residue recycling</strong>, <strong>document analysis (PDF, CSV, DOCX)</strong>, and any open-ended questions across <strong>technology, science, mathematics, coding, business, and writing</strong> in <strong>English, ಕನ್ನಡ, or हिंदी</strong>.</p>
          <p>How can I help you today?</p>
        </div>
      `;
      return;
    }

    active.messages.forEach((item, idx) => {
      if (item.role === "user") {
        msgContainer.appendChild(renderUserMessage(item.content, idx));
      } else {
        const botEl = document.createElement("div");
        botEl.className = "chat-msg bot";
        botEl.dataset.turnIndex = idx;
        botEl.dataset.rawText = item.content;
        const cEl = document.createElement("div");
        cEl.className = "msg-content";
        cEl.innerHTML = formatChatMarkdown(item.content);
        botEl.appendChild(cEl);
        appendBotFooter(botEl);
        msgContainer.appendChild(botEl);
      }
    });
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  rehydrateActiveConversation();

  // 15. Event Bindings: Input Submit & Quick Action Pills
  sendBtn?.addEventListener("click", () => {
    if (isGenerating) return;
    const val = input.value.trim();
    if (!val && !activeAttachedFile) return;
    handleUserQuery(val);
  });

  input?.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isGenerating) return;
      const val = input.value.trim();
      if (!val && !activeAttachedFile) return;
      handleUserQuery(val);
    }
  });

  pills.forEach(p => {
    p.addEventListener("click", () => {
      if (isGenerating) return;
      const q = p.dataset.query || p.textContent.replace(/^[^\w]+/, "").trim();
      handleUserQuery(q);
    });
  });
}

function initHomeMetrics() {
  const biomassEl = document.getElementById("homeBiomassListed");
  const districtsEl = document.getElementById("homeDistrictsCount");
  const badgeEl = document.getElementById("homeMetricsBadge");
  if (!biomassEl && !districtsEl) return;

  function renderHomeStats() {
    const totalKg = listings.reduce((sum, l) => sum + Number(l.availableQuantity ?? l.quantity ?? 0), 0);
    const districtCount = new Set(listings.map(l => (l.location || "").split(",")[0].trim()).filter(Boolean)).size;
    if (biomassEl) biomassEl.textContent = `${totalKg.toLocaleString()} kg`;
    if (districtsEl) districtsEl.textContent = `${districtCount} District${districtCount === 1 ? "" : "s"}`;
    if (badgeEl) badgeEl.textContent = window.agricycleDataMode.listingsLive ? "(Live)" : "(Sample)";
  }

  renderHomeStats();
  syncListingsFromBackend(renderHomeStats);
}

// ==========================================================================
// 11. Page Initialization Router
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  initHomeMetrics();
  initBrowsePage();
  initDashboard();
  initRequestsPage();
  initListWasteForm();
  initImpactCalculator();
  initAdminPage();
  initGlobalEnhancements();
  setupAgriBot();
});


// ==========================================================================
// Theme Management (Light / Dark) & Options Menu
// ==========================================================================
function initTheme() {
  const savedTheme = localStorage.getItem("agricycle_theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
  updateThemeUI(savedTheme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute("data-theme") || "light";
  const newTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", newTheme);
  localStorage.setItem("agricycle_theme", newTheme);
  updateThemeUI(newTheme);
  if (typeof showToast === "function") {
    showToast(`Switched to ${newTheme === "dark" ? "Dark Mode 🌙" : "Light Mode ☀️"}`, "info");
  }
}

function updateThemeUI(theme) {
  const themeText = document.getElementById("themeText");
  const themeIcon = document.getElementById("themeIcon");
  if (themeText && themeIcon) {
    if (theme === "dark") {
      themeText.textContent = "Light Mode";
      themeIcon.textContent = "☀️";
    } else {
      themeText.textContent = "Dark Mode";
      themeIcon.textContent = "🌙";
    }
  }
}

function initOptionsMenu() {
  const optionsBtn = document.getElementById("optionsBtn");
  const optionsMenu = document.getElementById("optionsMenu");
  const themeToggleBtn = document.getElementById("themeToggleBtn");

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTheme();
    });
  }

  if (optionsBtn && optionsMenu) {
    optionsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = optionsMenu.classList.toggle("open");
      optionsBtn.classList.toggle("active", isOpen);
      optionsBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    document.addEventListener("click", (e) => {
      if (!optionsMenu.contains(e.target) && !optionsBtn.contains(e.target)) {
        optionsMenu.classList.remove("open");
        optionsBtn.classList.remove("active");
        optionsBtn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && optionsMenu.classList.contains("open")) {
        optionsMenu.classList.remove("open");
        optionsBtn.classList.remove("active");
        optionsBtn.setAttribute("aria-expanded", "false");
      }
    });
  }
}

initTheme();
initOptionsMenu();

// ==========================================================================
// 12. Admin Console (`admin.html`)
// ==========================================================================
function initAdminPage() {
  const root = document.getElementById("adminConsoleRoot");
  const notice = document.getElementById("adminAccessNotice");
  const kpiGrid = document.getElementById("adminKpiGrid");
  const tabContent = document.getElementById("adminTabContent");
  if (!root || !tabContent) return;

  const token = window.getValidAgriCycleToken();
  if (!token || currentUser.role !== "admin") {
    root.classList.add("hidden");
    notice?.classList.remove("hidden");
    return;
  }

  let activeTab = "users";
  let adminState = { overview: null, users: [], listings: [], exchanges: [], analyses: [], pricing: [] };

  document.querySelectorAll(".admin-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      activeTab = btn.dataset.tab;
      renderAdminView();
    });
  });

  window.refreshAdminData = async function() {
    const base = window.getAgriCycleApiBase();
    const headers = getJsonAuthHeaders();
    try {
      const [ovRes, uRes, lRes, eRes, aRes, pRes] = await Promise.all([
        fetch(`${base}/api/admin/overview`, { headers }).then(r => r.json()).catch(() => ({})),
        fetch(`${base}/api/admin/users`, { headers }).then(r => r.json()).catch(() => ({})),
        fetch(`${base}/api/admin/listings`, { headers }).then(r => r.json()).catch(() => ({})),
        fetch(`${base}/api/admin/exchanges`, { headers }).then(r => r.json()).catch(() => ({})),
        fetch(`${base}/api/waste-analysis/admin/all`, { headers }).then(r => r.json()).catch(() => ({})),
        fetch(`${base}/api/waste-analysis/pricing/catalog`).then(r => r.json()).catch(() => ({}))
      ]);
      adminState.overview = ovRes.data || {};
      adminState.users = uRes.data || [];
      adminState.listings = lRes.data || [];
      adminState.exchanges = eRes.data || [];
      adminState.analyses = aRes.data || [];
      const rawCatalog = pRes.catalog;
      if (Array.isArray(rawCatalog)) {
        adminState.pricing = rawCatalog;
      } else if (rawCatalog && typeof rawCatalog === "object") {
        adminState.pricing = Object.entries(rawCatalog).map(([category, grades]) => ({
          waste_category: category,
          grade_a_price: grades?.A ?? grades?.grade_a_price ?? 0,
          grade_b_price: grades?.B ?? grades?.grade_b_price ?? 0,
          grade_c_price: grades?.C ?? grades?.grade_c_price ?? 0
        }));
      } else {
        adminState.pricing = [];
      }
      renderAdminView();
    } catch (_) {
      showToast("Failed to load admin console data.", "error");
    }
  };

  window.adminToggleUserStatus = async function(id, payload) {
    try {
      const res = await fetch(`${window.getAgriCycleApiBase()}/api/admin/users/${id}/status`, {
        method: "PATCH",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) return showToast(data.message || "Update failed", "error");
      showToast("User status updated!", "success");
      refreshAdminData();
    } catch (_) {
      showToast("Could not update user status.", "error");
    }
  };

  window.adminToggleListingFlag = async function(id, flag) {
    const reason = flag ? (prompt("Reason for flagging this listing:", "Suspicious or inaccurate details") || "Flagged by admin") : "";
    try {
      const res = await fetch(`${window.getAgriCycleApiBase()}/api/admin/listings/${id}/flag`, {
        method: "PATCH",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({ isFlagged: flag, flagReason: reason })
      });
      const data = await res.json();
      if (!res.ok) return showToast(data.message || "Moderation failed", "error");
      showToast(flag ? "Listing flagged." : "Listing restored.", "success");
      refreshAdminData();
    } catch (_) {
      showToast("Could not moderate listing.", "error");
    }
  };

  window.adminReviewAnalysis = async function(id, grade) {
    try {
      const res = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/admin/${id}/review`, {
        method: "PUT",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({ verifiedGrade: grade, notes: "Audited via Admin Console" })
      });
      if (!res.ok) return showToast("Review update failed.", "error");
      showToast(`Report certified as ${grade}`, "success");
      refreshAdminData();
    } catch (_) {
      showToast("Could not review report.", "error");
    }
  };

  window.adminUpdatePrice = async function(category, grade) {
    const val = prompt(`New ₹/kg benchmark price for ${category} (Grade ${grade}):`);
    if (val === null || val === "" || isNaN(Number(val))) return;
    try {
      const res = await fetch(`${window.getAgriCycleApiBase()}/api/waste-analysis/admin/pricing`, {
        method: "PUT",
        headers: getJsonAuthHeaders(),
        body: JSON.stringify({ category, grade, price: Number(val) })
      });
      if (!res.ok) return showToast("Price update failed.", "error");
      showToast(`Updated ${category} Grade ${grade} to ₹${val}/kg`, "success");
      refreshAdminData();
    } catch (_) {
      showToast("Could not update pricing.", "error");
    }
  };

  function renderAdminView() {
    const o = adminState.overview || {};
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="kpi-card emerald"><div class="kpi-icon">👥</div><div class="kpi-value">${o.usersTotal ?? 0}</div><div class="kpi-label">Registered Users (${o.farmersCount ?? 0} Farmers / ${o.buyersCount ?? 0} Buyers)</div></div>
        <div class="kpi-card"><div class="kpi-icon">🌾</div><div class="kpi-value">${o.listingsTotal ?? 0}</div><div class="kpi-label">Marketplace Listings (${o.flaggedListings ?? 0} Flagged)</div></div>
        <div class="kpi-card amber"><div class="kpi-icon">📦</div><div class="kpi-value">${o.exchangesTotal ?? 0}</div><div class="kpi-label">Total Exchanges (${o.completedExchanges ?? 0} Completed)</div></div>
        <div class="kpi-card sky"><div class="kpi-icon">🔬</div><div class="kpi-value">${o.analysesTotal ?? 0}</div><div class="kpi-label">AI Quality Reports</div></div>
      `;
    }

    if (activeTab === "users") {
      tabContent.innerHTML = `
        <table class="table">
          <thead><tr><th>Name & Org</th><th>Email / Phone</th><th>Role</th><th>Verification</th><th>Actions</th></tr></thead>
          <tbody>
            ${adminState.users.map(u => `
              <tr>
                <td><b>${u.name}</b><br><small class="muted">${u.organization || "—"}</small></td>
                <td>${u.email}<br><small class="muted">${u.phone || "—"}</small></td>
                <td><span class="pill">${u.role}</span></td>
                <td>${u.isSuspended ? '<span class="status rejected">SUSPENDED</span>' : (u.isVerified ? '<span class="status done">VERIFIED</span>' : '<span class="status">UNVERIFIED</span>')}</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap">
                  <button class="btn btn-outline btn-sm" onclick="adminToggleUserStatus('${u._id}', { isVerified: ${!u.isVerified} })">${u.isVerified ? "Unverify" : "✓ Verify"}</button>
                  <button class="btn btn-danger btn-sm" onclick="adminToggleUserStatus('${u._id}', { isSuspended: ${!u.isSuspended} })">${u.isSuspended ? "Restore" : "Suspend"}</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>`;
    } else if (activeTab === "listings") {
      tabContent.innerHTML = `
        <table class="table">
          <thead><tr><th>Listing</th><th>Farmer</th><th>Qty / Price</th><th>Status</th><th>Moderation</th></tr></thead>
          <tbody>
            ${adminState.listings.map(l => `
              <tr>
                <td><b>${l.title || l.wasteType}</b><br><small class="muted">${l.location?.address || "Karnataka"}</small></td>
                <td>${l.generator?.name || "Farmer"}</td>
                <td>${l.availableQuantityKg}/${l.quantityKg} kg • ₹${l.pricePerKg}/kg</td>
                <td><span class="status ${l.isFlagged ? "rejected" : "done"}">${(l.status || "available").toUpperCase()}</span></td>
                <td>
                  <button class="btn ${l.isFlagged ? "btn-green" : "btn-danger"} btn-sm" onclick="adminToggleListingFlag('${l._id}', ${!l.isFlagged})">
                    ${l.isFlagged ? "Restore Listing" : "🚩 Flag Listing"}
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>`;
    } else if (activeTab === "exchanges") {
      tabContent.innerHTML = `
        <table class="table">
          <thead><tr><th>Order</th><th>Material</th><th>Parties</th><th>Qty / Total</th><th>Status</th></tr></thead>
          <tbody>
            ${adminState.exchanges.map(e => `
              <tr>
                <td><b>${e._id}</b></td>
                <td>${e.listing?.title || e.listing?.wasteType || "Residue"}</td>
                <td>${e.generator?.name || "Farmer"} → ${e.utilizer?.name || "Buyer"}</td>
                <td>${e.quantityKg} kg • ₹${Number(e.totalAmount || 0).toLocaleString("en-IN")}</td>
                <td><span class="status ${e.status === "completed" ? "done" : ""}">${String(e.status || "").toUpperCase()}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>`;
    } else if (activeTab === "analyses") {
      tabContent.innerHTML = `
        <table class="table">
          <thead><tr><th>Category</th><th>Score / Grade</th><th>Verified By</th><th>Actions</th></tr></thead>
          <tbody>
            ${adminState.analyses.map(a => `
              <tr>
                <td><b>${a.detected_waste_type || a.farmer_selected_waste_type || "Residue"}</b></td>
                <td>${a.quality_score ?? "-"}/100 • ${a.final_grade || a.preliminary_grade || "-"}</td>
                <td>${a.verified_by || "AI"}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn btn-green btn-sm" onclick="adminReviewAnalysis('${a._id}', 'Grade A (Admin Verified)')">Certify A</button>
                  <button class="btn btn-outline btn-sm" onclick="adminReviewAnalysis('${a._id}', 'Grade B (Admin Verified)')">Certify B</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>`;
    } else {
      tabContent.innerHTML = `
        <table class="table">
          <thead><tr><th>Waste Category</th><th>Grade A (₹/kg)</th><th>Grade B (₹/kg)</th><th>Grade C (₹/kg)</th><th>Edit</th></tr></thead>
          <tbody>
            ${adminState.pricing.map(p => `
              <tr>
                <td><b>${p.waste_category}</b></td>
                <td>₹${p.grade_a_price}</td>
                <td>₹${p.grade_b_price}</td>
                <td>₹${p.grade_c_price}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn btn-outline btn-sm" onclick="adminUpdatePrice('${p.waste_category}', 'A')">Edit A</button>
                  <button class="btn btn-outline btn-sm" onclick="adminUpdatePrice('${p.waste_category}', 'B')">Edit B</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>`;
    }
  }

  refreshAdminData();
}

// ==========================================================================
// 13. Global Notifications, Profile Modal & Options Controls
// ==========================================================================
function initGlobalEnhancements() {
  document.documentElement.removeAttribute("data-simple");
  localStorage.removeItem("agricycle_simple_mode");

  // Inject Notifications Bell & Language Selector into topbar-actions
  const actionsBar = document.querySelector(".topbar .topbar-actions");
  const optionsWrapper = document.getElementById("optionsWrapper");
  if (actionsBar && !document.getElementById("globalLangSelect")) {
    const langSelect = document.createElement("select");
    langSelect.id = "globalLangSelect";
    langSelect.setAttribute("aria-label", "Select Language");
    langSelect.style.cssText = "padding:5px 8px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:12px;font-weight:700;cursor:pointer";
    langSelect.innerHTML = `
      <option value="en">🌐 English</option>
      <option value="kn">🌐 ಕನ್ನಡ</option>
      <option value="hi">🌐 हिंदी</option>
    `;
    langSelect.value = localStorage.getItem("agricycle_lang") || "en";
    if (optionsWrapper) actionsBar.insertBefore(langSelect, optionsWrapper);
    else actionsBar.appendChild(langSelect);
  }
  if (actionsBar && optionsWrapper && !document.getElementById("notifWrapper")) {
    const pendingReqs = (requests || []).filter(r => r.status === "pending");
    const msgReqs = (requests || []).filter(r => Array.isArray(r.messages) && r.messages.length > 0);
    const notifCount = pendingReqs.length + msgReqs.length;

    const notifWrap = document.createElement("div");
    notifWrap.className = "notif-wrapper";
    notifWrap.id = "notifWrapper";
    notifWrap.innerHTML = `
      <button type="button" class="notif-btn" id="notifBtn" title="Notifications">🔔${notifCount > 0 ? `<span class="notif-badge">${notifCount}</span>` : ""}</button>
      <div class="notif-menu" id="notifMenu">
        <div style="font-size:12px;font-weight:800;padding:4px 6px;border-bottom:1px solid var(--line);margin-bottom:4px">Notifications (${notifCount})</div>
        ${notifCount === 0 ? `<div class="muted" style="padding:10px;font-size:12px">No new alerts right now.</div>` : `
          ${pendingReqs.map(r => `<a class="notif-item" href="requests.html">⏳ Pending request: <b>${r.material}</b> (${r.quantity} kg)</a>`).join("")}
          ${msgReqs.map(r => `<a class="notif-item" href="requests.html">💬 ${r.messages.length} chat/offer message(s) on <b>${r.material}</b></a>`).join("")}
        `}
      </div>
    `;
    actionsBar.insertBefore(notifWrap, optionsWrapper);

    const nBtn = document.getElementById("notifBtn");
    const nMenu = document.getElementById("notifMenu");
    nBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      nMenu?.classList.toggle("open");
    });
    document.addEventListener("click", (e) => {
      if (!notifWrap.contains(e.target)) nMenu?.classList.remove("open");
    });
  }

  // Inject Profile Modal + Extra Options Menu Items (Admin link, Edit Profile, Language, Contact Info)
  const optionsMenu = document.getElementById("optionsMenu");
  if (optionsMenu && !document.getElementById("optEditProfileBtn")) {
    const divider = document.createElement("div");
    divider.className = "options-divider";
    optionsMenu.insertBefore(divider, optionsMenu.lastElementChild?.previousElementSibling || null);

    if (currentUser.role === "admin") {
      const adminLink = document.createElement("a");
      adminLink.href = "admin.html";
      adminLink.className = "options-link";
      adminLink.innerHTML = `<span class="opt-icon">🛡️</span> <span>Admin Console</span>`;
      optionsMenu.insertBefore(adminLink, divider);
    }

    const profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.id = "optEditProfileBtn";
    profileBtn.className = "options-link";
    profileBtn.innerHTML = `<span class="opt-icon">👤</span> <span>Edit Profile</span>`;
    profileBtn.onclick = () => {
      optionsMenu.classList.remove("open");
      window.openProfileModal?.();
    };
    optionsMenu.insertBefore(profileBtn, divider);

    const langs = ["en", "kn", "hi"];
    const langLabels = { en: "🌐 Lang: English", kn: "🌐 ಭಾಷೆ: ಕನ್ನಡ", hi: "🌐 भाषा: हिंदी" };
    const langBtn = document.createElement("button");
    langBtn.type = "button";
    langBtn.className = "options-link";
    const curLang = localStorage.getItem("agricycle_lang") || "en";
    langBtn.innerHTML = `<span class="opt-icon">🗣️</span> <span>${langLabels[curLang] || langLabels.en}</span>`;
    langBtn.onclick = () => {
      const idx = langs.indexOf(localStorage.getItem("agricycle_lang") || "en");
      const nextLang = langs[(idx + 1) % langs.length];
      localStorage.setItem("agricycle_lang", nextLang);
      langBtn.querySelector("span:last-child").textContent = langLabels[nextLang];
      const sel = document.getElementById("globalLangSelect");
      if (sel) sel.value = nextLang;
      applyUiLanguage(nextLang);
    };
    optionsMenu.insertBefore(langBtn, divider);

    const contactBtn = document.createElement("button");
    contactBtn.type = "button";
    contactBtn.id = "optContactInfoBtn";
    contactBtn.className = "options-link";
    contactBtn.innerHTML = `<span class="opt-icon">✉️</span> <span>Contact Info</span>`;
    contactBtn.onclick = () => {
      optionsMenu.classList.remove("open");
      document.getElementById("optionsToggle")?.setAttribute("aria-expanded", "false");
      window.openContactInfoModal?.();
    };
    optionsMenu.insertBefore(contactBtn, divider);
  }

  // Wire #globalLangSelect (on both interior pages and login/index)
  const globalLangSelect = document.getElementById("globalLangSelect");
  if (globalLangSelect) {
    globalLangSelect.value = localStorage.getItem("agricycle_lang") || "en";
    globalLangSelect.addEventListener("change", () => {
      const nextLang = globalLangSelect.value || "en";
      localStorage.setItem("agricycle_lang", nextLang);
      applyUiLanguage(nextLang);
    });
  }

  const I18N_PHRASES = {
    kn: {
      "Overview": "ಮುಖಪುಟ",
      "Home": "ಮುಖಪುಟ",
      "Browse & Map": "ಮಾರುಕಟ್ಟೆ ಮತ್ತು ನಕ್ಷೆ",
      "List Waste": "ತ್ಯಾಜ್ಯ ಸೇರಿಸಿ",
      "+ List Waste": "+ ತ್ಯಾಜ್ಯ ಸೇರಿಸಿ",
      "Requests": "ವಿನಂತಿಗಳು",
      "Dashboard": "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
      "Impact": "ಪರಿಣಾಮ",
      "Contact": "ಸಂಪರ್ಕ",
      "Contact & Support": "ಸಂಪರ್ಕ ಮತ್ತು ಸಹಾಯ",
      "Sign Out": "ಸೈನ್ ಔಟ್",
      "Sign In ↗": "ಸೈನ್ ಇನ್ ↗",
      "Explore Platform as Guest ↗": "ಅತಿಥಿಯಾಗಿ ನೋಡಿ ↗",
      "My Dashboard": "ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
      "My Requests": "ನನ್ನ ವಿನಂತಿಗಳು",
      "Edit Profile": "ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ",
      "Dark Theme": "ಡಾರ್ಕ್ ಥೀಮ್",
      "Save Profile Changes": "ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ",
      "Publish Standard Residue Listing ↗": "ತ್ಯಾಜ್ಯ ಪಟ್ಟಿಯನ್ನು ಪ್ರಕಟಿಸಿ ↗",
      "Send Support Request ↗": "ಸಹಾಯ ವಿನಂತಿ ಕಳುಹಿಸಿ ↗",
      "📍 GPS": "📍 ಜಿಪಿಎಸ್",
      "📍 My GPS": "📍 ನನ್ನ ಜಿಪಿಎಸ್",
      "Request Material ↗": "ಸಾಮಗ್ರಿ ವಿನಂತಿಸಿ ↗",
      "Distance unavailable": "ದೂರ ಲಭ್ಯವಿಲ್ಲ",
      "Make every harvest count twice.": "ಪ್ರತಿ ಬೆಳೆಯೂ ಎರಡು ಪಟ್ಟು ಮೌಲ್ಯ ಪಡೆಯಲಿ.",
      "Contact & Support.": "ಸಂಪರ್ಕ ಮತ್ತು ಸಹಾಯ.",
      "AgriCycle Admin Console.": "ಅಗ್ರಿಸೈಕಲ್ ನಿರ್ವಾಹಕ ಕನ್ಸೋಲ್.",
      "Profile updated successfully!": "ಪ್ರೊಫೈಲ್ ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ!",
      "Location locked from device GPS!": "ಸಾಧನದ ಜಿಪಿಎಸ್ ಸ್ಥಳ ಲಾಕ್ ಆಗಿದೆ!",
      "Listing published to AgriCycle marketplace!": "ಅಗ್ರಿಸೈಕಲ್ ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!"
    },
    hi: {
      "Overview": "अवलोकन",
      "Home": "होम",
      "Browse & Map": "बाज़ार और मानचित्र",
      "List Waste": "कचरा सूचीबद्ध करें",
      "+ List Waste": "+ कचरा जोड़ें",
      "Requests": "अनुरोध",
      "Dashboard": "डैशबोर्ड",
      "Impact": "प्रभाव",
      "Contact": "संपर्क",
      "Contact & Support": "संपर्क और सहायता",
      "Sign Out": "साइन आउट",
      "Sign In ↗": "साइन इन ↗",
      "Explore Platform as Guest ↗": "अतिथि के रूप में देखें ↗",
      "My Dashboard": "मेरा डैशबोर्ड",
      "My Requests": "मेरे अनुरोध",
      "Edit Profile": "प्रोफ़ाइल संपादित करें",
      "Dark Theme": "डार्क थीम",
      "Save Profile Changes": "बदलाव सहेजें",
      "Publish Standard Residue Listing ↗": "अवशेष लिस्टिंग प्रकाशित करें ↗",
      "Send Support Request ↗": "सहायता अनुरोध भेजें ↗",
      "📍 GPS": "📍 जीपीएस",
      "📍 My GPS": "📍 मेरा जीपीएस",
      "Request Material ↗": "सामग्री का अनुरोध करें ↗",
      "Distance unavailable": "दूरी उपलब्ध नहीं",
      "Make every harvest count twice.": "हर फसल को दोगुना उपयोगी बनाएं।",
      "Contact & Support.": "संपर्क और सहायता।",
      "AgriCycle Admin Console.": "एग्रीसाइकिल एडमिन कंसोल।",
      "Profile updated successfully!": "प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई!",
      "Location locked from device GPS!": "डिवाइस जीपीएस स्थान लॉक हो गया!",
      "Listing published to AgriCycle marketplace!": "एग्रीसाइकिल मार्केटप्लेस पर लिस्टिंग प्रकाशित!"
    }
  };

  window.translateAgriCycleMessage = function(msg) {
    if (window.AgriCycleI18n && typeof window.AgriCycleI18n.translateText === "function") {
      return window.AgriCycleI18n.translateText(msg);
    }
    const lang = localStorage.getItem("agricycle_lang") || "en";
    const map = I18N_PHRASES[lang];
    if (!map) return msg;
    return map[String(msg || "").trim()] || msg;
  };

  function applyUiLanguage(lang) {
    if (window.AgriCycleI18n && typeof window.AgriCycleI18n.setLang === "function") {
      window.AgriCycleI18n.setLang(lang);
      return;
    }
    const navDict = {
      en: { overview: "Overview", home: "Home", browse: "Browse & Map", list: "List Waste", requests: "Requests", dashboard: "Dashboard", impact: "Impact", contact: "Contact" },
      kn: { overview: "ಮುಖಪುಟ", home: "ಮುಖಪುಟ", browse: "ಮಾರುಕಟ್ಟೆ", list: "ತ್ಯಾಜ್ಯ ಸೇರಿಸಿ", requests: "ವಿನಂತಿಗಳು", dashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", impact: "ಪರಿಣಾಮ", contact: "ಸಂಪರ್ಕ" },
      hi: { overview: "अवलोकन", home: "होम", browse: "बाज़ार", list: "कचरा सूची", requests: "अनुरोध", dashboard: "डैशबोर्ड", impact: "प्रभाव", contact: "संपर्क" }
    };
    const t = navDict[lang] || navDict.en;
    document.documentElement.lang = lang;

    document.querySelectorAll(".topbar .nav a").forEach(a => {
      const href = a.getAttribute("href") || "";
      if (href.includes("home.html")) a.textContent = a.textContent.trim() === "Home" ? t.home : t.overview;
      else if (href.includes("browse.html")) a.textContent = t.browse;
      else if (href.includes("list-waste.html")) a.textContent = t.list;
      else if (href.includes("requests.html")) a.textContent = t.requests;
      else if (href.includes("dashboard.html")) a.textContent = t.dashboard;
      else if (href.includes("impact.html")) a.textContent = t.impact;
      else if (href.includes("contact.html")) a.textContent = t.contact;
    });

    const phraseMap = I18N_PHRASES[lang] || {};
    const reverseEn = {};
    Object.values(I18N_PHRASES).forEach(m => {
      Object.entries(m).forEach(([enKey, trVal]) => {
        reverseEn[trVal] = enKey;
      });
    });

    document.querySelectorAll("button, a.btn, .options-link span:last-child, .page-hero h1, .form label, th").forEach(el => {
      if (el.children.length > 0 && el.tagName !== "H1") return;
      const raw = el.textContent.replace(/\s+/g, " ").trim();
      const baseEn = reverseEn[raw] || raw;
      if (lang === "en") {
        if (reverseEn[raw]) el.textContent = reverseEn[raw];
      } else if (phraseMap[baseEn]) {
        el.textContent = phraseMap[baseEn];
      }
    });
  }
  window.applyUiLanguage = applyUiLanguage;
  const savedLang = localStorage.getItem("agricycle_lang");
  if (savedLang && savedLang !== "en") applyUiLanguage(savedLang);

  // Inject Edit Profile Modal
  if (!document.getElementById("profileEditModal") && document.querySelector(".topbar")) {
    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    modal.id = "profileEditModal";
    modal.innerHTML = `
      <div class="modal-card" style="max-width:440px">
        <button class="modal-close" onclick="closeProfileModal()">&times;</button>
        <h3 style="margin-bottom:4px">👤 Edit Profile</h3>
        <p class="muted" style="font-size:12px;margin-bottom:14px">Update your AgriCycle contact & farm/industry location.</p>
        <form id="profileEditForm" style="display:grid;gap:10px">
          <label style="font-size:12.5px;font-weight:700">Full Name<input type="text" id="profName" required style="width:100%;margin-top:4px;padding:9px;border:1px solid var(--line);border-radius:8px"></label>
          <label style="font-size:12.5px;font-weight:700">Phone<input type="text" id="profPhone" style="width:100%;margin-top:4px;padding:9px;border:1px solid var(--line);border-radius:8px"></label>
          <label style="font-size:12.5px;font-weight:700">Organization / Farm Name<input type="text" id="profOrg" style="width:100%;margin-top:4px;padding:9px;border:1px solid var(--line);border-radius:8px"></label>
          <label style="font-size:12.5px;font-weight:700">Location / District<input type="text" id="profLoc" style="width:100%;margin-top:4px;padding:9px;border:1px solid var(--line);border-radius:8px"></label>
          <button type="submit" class="btn btn-green" style="width:100%;margin-top:6px">Save Profile Changes</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    window.openProfileModal = function() {
      document.getElementById("profName").value = currentUser.name || "";
      document.getElementById("profPhone").value = currentUser.phone || "";
      document.getElementById("profOrg").value = currentUser.organization || "";
      document.getElementById("profLoc").value = currentUser.location || "";
      modal.classList.add("active");
    };
    window.closeProfileModal = function() {
      modal.classList.remove("active");
    };

    document.getElementById("profileEditForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("profName").value.trim();
      const phone = document.getElementById("profPhone").value.trim();
      const organization = document.getElementById("profOrg").value.trim();
      const address = document.getElementById("profLoc").value.trim();
      const token = window.getValidAgriCycleToken();

      if (token) {
        try {
          const res = await fetch(`${window.getAgriCycleApiBase()}/api/auth/profile`, {
            method: "PUT",
            headers: getJsonAuthHeaders(),
            body: JSON.stringify({ name, phone, organization, location: { address, lat: currentUser.lat, lng: currentUser.lng } })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) return showToast(data.message || "Profile update failed.", "error");
        } catch (_) {
          showToast("Backend unreachable for profile save.", "error");
          return;
        }
      }

      currentUser.name = name || currentUser.name;
      currentUser.phone = phone;
      currentUser.organization = organization;
      currentUser.location = address || currentUser.location;
      saveData("agricycle_active_user", currentUser);
      window.refreshRoleBadgeDisplay?.();
      closeProfileModal();
      showToast("Profile updated successfully!", "success");
    });
  }

  if (!document.getElementById("contactInfoModal")) {
    const adminEmail = "agricycle.project26@gmail.com";
    const contactModalHtml = `
      <div class="modal-overlay" id="contactInfoModal" role="dialog" aria-modal="true" aria-labelledby="contactInfoModalTitle">
        <div class="modal-card" style="max-width: 440px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
            <h3 id="contactInfoModalTitle" style="margin:0;">✉️ Contact Info</h3>
            <button type="button" class="modal-close" id="closeContactInfoModalBtn" aria-label="Close contact info">&times;</button>
          </div>
          <p class="small" style="color:var(--muted); margin:0 0 14px;">Need help or support? Contact the AgriCycle Admin via Gmail:</p>
          <div style="background:var(--paper); border:1px solid var(--line); border-radius:var(--radius-sm); padding:14px 16px; margin-bottom:18px;">
            <div class="small" style="color:var(--muted); margin-bottom:4px;">Admin Gmail</div>
            <a href="mailto:${adminEmail}" style="font-weight:700; font-size:1rem; color:var(--green); word-break:break-all; text-decoration:none;">${adminEmail}</a>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary" id="copyAdminEmailBtn">📋 Copy Email</button>
            <a href="mailto:${adminEmail}" class="btn btn-primary" style="text-decoration:none;">✉️ Send Email</a>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", contactModalHtml);

    const contactModal = document.getElementById("contactInfoModal");
    const closeContactModal = () => contactModal?.classList.remove("active");
    window.openContactInfoModal = () => contactModal?.classList.add("active");
    window.closeContactInfoModal = closeContactModal;

    document.getElementById("closeContactInfoModalBtn")?.addEventListener("click", closeContactModal);
    contactModal?.addEventListener("click", (e) => {
      if (e.target === contactModal) closeContactModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && contactModal?.classList.contains("active")) {
        closeContactModal();
      }
    });

    document.getElementById("copyAdminEmailBtn")?.addEventListener("click", async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(adminEmail);
        } else {
          const tmp = document.createElement("textarea");
          tmp.value = adminEmail;
          tmp.setAttribute("readonly", "");
          tmp.style.position = "absolute";
          tmp.style.left = "-9999px";
          document.body.appendChild(tmp);
          tmp.select();
          document.execCommand("copy");
          tmp.remove();
        }
        showToast("Admin email copied to clipboard!", "success");
      } catch (_err) {
        showToast(`Admin Gmail: ${adminEmail}`, "info");
      }
    });
  }
}
