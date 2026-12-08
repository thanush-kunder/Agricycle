/**
 * AgriCycle Global Internationalization (i18n) Engine
 * Supports English (en), Kannada (kn), and Hindi (hi) across all pages,
 * forms, placeholders, dropdowns, dynamic dashboards, tables, and messages.
 */
(function () {
  const STORAGE_KEY = "agricycle_lang";

  const KN = {
    // Navigation & Header
    "Overview": "ಮುಖಪುಟ",
    "Home": "ಮುಖಪುಟ",
    "Browse & Map": "ಮಾರುಕಟ್ಟೆ ಮತ್ತು ನಕ್ಷೆ",
    "List Waste": "ತ್ಯಾಜ್ಯ ಸೇರಿಸಿ",
    "+ List Waste": "+ ತ್ಯಾಜ್ಯ ಸೇರಿಸಿ",
    "Requests": "ವಿನಂತಿಗಳು",
    "Dashboard": "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Impact": "ಪರಿಣಾಮ",
    "Admin": "ನಿರ್ವಾಹಕ",
    "Admin Panel": "ನಿರ್ವಾಹಕ ಫಲಕ",
    "Contact": "ಸಂಪರ್ಕ",
    "Contact & Support": "ಸಂಪರ್ಕ ಮತ್ತು ಸಹಾಯ",
    "Navigation": "ನ್ಯಾವಿಗೇಷನ್",
    "Workspace": "ಕಾರ್ಯಕ್ಷೇತ್ರ",
    "Preferences": "ಆದ್ಯತೆಗಳು",
    "Options": "ಆಯ್ಕೆಗಳು",
    "⚙️ Options": "⚙️ ಆಯ್ಕೆಗಳು",
    "My Dashboard": "ನನ್ನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "My Requests": "ನನ್ನ ವಿನಂತಿಗಳು",
    "Edit Profile": "ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ",
    "👤 Edit Profile": "👤 ಪ್ರೊಫೈಲ್ ಸಂಪಾದಿಸಿ",
    "Dark Theme": "ಡಾರ್ಕ್ ಥೀಮ್",
    "Light Theme": "ಲೈಟ್ ಥೀಮ್",
    "Sign Out": "ಸೈನ್ ಔಟ್",
    "Sign In ↗": "ಸೈನ್ ಇನ್ ↗",
    "Go to Sign In ↗": "ಸೈನ್ ಇನ್‌ಗೆ ಹೋಗಿ ↗",
    "Explore Platform as Guest ↗": "ಅತಿಥಿಯಾಗಿ ನೋಡಿ ↗",
    "WASTE TO WORTH": "ತ್ಯಾಜ್ಯದಿಂದ ಮೌಲ್ಯ",
    "Turning Agricultural Waste into Valuable Resources": "ಕೃಷಿ ತ್ಯಾಜ್ಯವನ್ನು ಮೌಲ್ಯಯುತ ಸಂಪನ್ಮೂಲವಾಗಿ ಪರಿವರ್ತಿಸುವುದು",
    "Simple Mode: ON": "ಸರಳ ಮೋಡ್: ಆನ್",
    "Simple Mode: OFF": "ಸರಳ ಮೋಡ್: ಆಫ್",
    "🌾 Farmer": "🌾 ರೈತ",
    "🛒 Customer": "🛒 ಗ್ರಾಹಕ",
    "🛡️ Admin": "🛡️ ನಿರ್ವಾಹಕ",
    "AI Chatbot": "AI ಚಾಟ್‌ಬಾಟ್",
    "🌾 AgriBot Assistant": "🌾 ಅಗ್ರಿಬಾಟ್ ಸಹಾಯಕ",

    // Home Page
    "AgriCycle | Agricultural Waste to Resource Exchange": "ಅಗ್ರಿಸೈಕಲ್ | ಕೃಷಿ ತ್ಯಾಜ್ಯದಿಂದ ಸಂಪನ್ಮೂಲ ವಿನಿಮಯ",
    "A CIRCULAR FUTURE FOR KARNATAKA FARMING": "ಕರ್ನಾಟಕ ಕೃಷಿಗೆ ವೃತ್ತಾಕಾರದ ಭವಿಷ್ಯ",
    "Turn crop residue": "ಬೆಳೆ ತ್ಯಾಜ್ಯವನ್ನು",
    "into": "ಪರಿವರ್ತಿಸಿ",
    "real revenue.": "ನಿಜವಾದ ಆದಾಯವಾಗಿ.",
    "Connect agricultural waste generators with regional bio-industries, compost units, and nurseries. Stop stubble burning with proximity-based matching and AI quality verification.": "ಕೃಷಿ ತ್ಯಾಜ್ಯ ಉತ್ಪಾದಕರನ್ನು ಪ್ರಾದೇಶಿಕ ಜೈವಿಕ ಕೈಗಾರಿಕೆಗಳು, ಕಾಂಪೋಸ್ಟ್ ಘಟಕಗಳು ಮತ್ತು ನರ್ಸರಿಗಳೊಂದಿಗೆ ಸಂಪರ್ಕಿಸಿ. ಹತ್ತಿರದ ಹೊಂದಾಣಿಕೆ ಮತ್ತು AI ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆಯೊಂದಿಗೆ ಕೂಳೆ ಸುಡುವಿಕೆಯನ್ನು ನಿಲ್ಲಿಸಿ.",
    "Explore Biomass Marketplace ↗": "ಬಯೋಮಾಸ್ ಮಾರುಕಟ್ಟೆ ನೋಡಿ ↗",
    "Open Dashboard 📊": "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ 📊",
    "♻ Zero Stubble Burning": "♻ ಶೂನ್ಯ ಕೂಳೆ ಸುಡುವಿಕೆ",
    "Connecting 1,200+ kg of residue to local bio-refineries every week.": "ಪ್ರತಿ ವಾರ 1,200+ ಕೆಜಿ ತ್ಯಾಜ್ಯವನ್ನು ಸ್ಥಳೀಯ ಜೈವಿಕ ಸಂಸ್ಕರಣಾಗಾರಗಳಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ.",
    "Biomass Listed": "ಪಟ್ಟಿ ಮಾಡಿದ ಬಯೋಮಾಸ್",
    "Karnataka Coverage": "ಕರ್ನಾಟಕ ವ್ಯಾಪ್ತಿ",
    "Target Proximity Match": "ಗುರಿ ಹತ್ತಿರದ ಹೊಂದಾಣಿಕೆ",
    "FEATURED RESIDUE INVENTORIES": "ಪ್ರಮುಖ ತ್ಯಾಜ್ಯ ದಾಸ್ತಾನುಗಳು",
    "Explore available": "ಲಭ್ಯವಿರುವುದನ್ನು ನೋಡಿ",
    "biomass.": "ಬಯೋಮಾಸ್.",
    "View All on Interactive Map ↗": "ನಕ್ಷೆಯಲ್ಲಿ ಎಲ್ಲವನ್ನೂ ನೋಡಿ ↗",
    "THE CIRCULAR REVOLUTION": "ವೃತ್ತಾಕಾರದ ಕ್ರಾಂತಿ",
    "Engineered for": "ವಿನ್ಯಾಸಗೊಳಿಸಲಾಗಿದೆ",
    "measurable impact.": "ಅಳೆಯಬಹುದಾದ ಪರಿಣಾಮಕ್ಕಾಗಿ.",
    "📍 Proximity Matching (Haversine)": "📍 ಹತ್ತಿರದ ಹೊಂದಾಣಿಕೆ (ಹ್ಯಾವರ್ಸೈನ್)",
    "Minimizes biomass transport miles and vehicle emissions by automatically ranking nearby supply and demand hubs.": "ಹತ್ತಿರದ ಪೂರೈಕೆ ಮತ್ತು ಬೇಡಿಕೆ ಕೇಂದ್ರಗಳನ್ನು ಶ್ರೇಣೀಕರಿಸುವ ಮೂಲಕ ಸಾಗಣೆ ದೂರ ಮತ್ತು ವಾಹನ ಮಾಲಿನ್ಯವನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತದೆ.",
    "🔬 AI CNN Quality Assessment": "🔬 AI CNN ಗುಣಮಟ್ಟ ಮೌಲ್ಯಮಾಪನ",
    "Validates residue purity, moisture, and fiber density from simple smartphone photos before pickup.": "ಪಿಕಪ್ ಮೊದಲು ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಫೋಟೋಗಳಿಂದ ತ್ಯಾಜ್ಯ ಶುದ್ಧತೆ, ತೇವಾಂಶ ಮತ್ತು ನಾರಿನ ಗುಣಮಟ್ಟವನ್ನು ಪರಿಶೀಲಿಸುತ್ತದೆ.",
    "💰 Guaranteed Income for Farmers": "💰 ರೈತರಿಗೆ ಖಚಿತ ಆದಾಯ",
    "Converts stubble that used to cost money to burn or clear into a profitable secondary revenue stream.": "ಸುಡಲು ಅಥವಾ ಸ್ವಚ್ಛಗೊಳಿಸಲು ವೆಚ್ಚವಾಗುತ್ತಿದ್ದ ಕೂಳೆಯನ್ನು ಲಾಭದಾಯಕ ದ್ವಿತೀಯ ಆದಾಯವಾಗಿ ಪರಿವರ್ತಿಸುತ್ತದೆ.",
    "📊 Real-time Carbon Accounting": "📊 ನೈಜ-ಸಮಯದ ಕಾರ್ಬನ್ ಲೆಕ್ಕಾಚಾರ",
    "Track cumulative metric tons of CO₂ emissions prevented from open-field burning in your dashboard.": "ತೆರೆದ ಹೊಲದಲ್ಲಿ ಸುಡುವುದರಿಂದ ತಪ್ಪಿಸಿದ CO₂ ಹೊರಸೂಸುವಿಕೆಯನ್ನು ನಿಮ್ಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
    "Have agricultural residue ready for exchange?": "ವಿನಿಮಯಕ್ಕೆ ಕೃಷಿ ತ್ಯಾಜ್ಯ ಸಿದ್ಧವಿದೆಯೇ?",
    "List your crop waste in 2 minutes, get AI verification, and connect directly with verified industrial utilizers.": "2 ನಿಮಿಷಗಳಲ್ಲಿ ನಿಮ್ಮ ಬೆಳೆ ತ್ಯಾಜ್ಯವನ್ನು ಪಟ್ಟಿ ಮಾಡಿ, AI ಪರಿಶೀಲನೆ ಪಡೆಯಿರಿ ಮತ್ತು ಪರಿಶೀಲಿತ ಖರೀದಿದಾರರೊಂದಿಗೆ ಸಂಪರ್ಕ ಸಾಧಿಸಿ.",
    "Publish Waste Listing ↗": "ತ್ಯಾಜ್ಯ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಿ ↗",
    "Request ↗": "ವಿನಂತಿಸಿ ↗",

    // Login & Registration & Forgot Password
    "Sign In | AgriCycle - Turning Agricultural Waste into Worth": "ಸೈನ್ ಇನ್ | ಅಗ್ರಿಸೈಕಲ್",
    "AGRICYCLE WELCOME GATEWAY": "ಅಗ್ರಿಸೈಕಲ್ ಸ್ವಾಗತ ದ್ವಾರ",
    "Sign in to": "ಸೈನ್ ಇನ್ ಮಾಡಿ",
    "Connecting agricultural waste generators with bio-refineries, composters, and buyers across Karnataka.": "ಕರ್ನಾಟಕದಾದ್ಯಂತ ರೈತರನ್ನು ಜೈವಿಕ ಸಂಸ್ಕರಣಾಗಾರಗಳು ಮತ್ತು ಖರೀದಿದಾರರೊಂದಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ.",
    "First, choose your role:": "ಮೊದಲು ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ:",
    "I'm a Farmer": "ನಾನು ರೈತ",
    "Sell or share harvest waste & crop residue": "ಬೆಳೆ ತ್ಯಾಜ್ಯವನ್ನು ಮಾರಾಟ ಮಾಡಿ ಅಥವಾ ಹಂಚಿಕೊಳ್ಳಿ",
    "I'm a Customer": "ನಾನು ಗ್ರಾಹಕ",
    "Buy or reuse materials for business or compost": "ವ್ಯಾಪಾರ ಅಥವಾ ಕಾಂಪೋಸ್ಟ್‌ಗಾಗಿ ಸಾಮಗ್ರಿ ಖರೀದಿಸಿ",
    "Your Name or Farm Name (Optional)": "ನಿಮ್ಮ ಹೆಸರು ಅಥವಾ ತೋಟದ ಹೆಸರು (ಐಚ್ಛಿಕ)",
    "Optional on sign-in — your saved account name loads automatically from our database.": "ಸೈನ್ ಇನ್‌ನಲ್ಲಿ ಐಚ್ಛಿಕ — ನಿಮ್ಮ ಖಾತೆಯ ಹೆಸರು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಲೋಡ್ ಆಗುತ್ತದೆ.",
    "Email Address": "ಇಮೇಲ್ ವಿಳಾಸ",
    "Enter your registered email address.": "ನಿಮ್ಮ ನೋಂದಾಯಿತ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.",
    "Password": "ಪಾಸ್‌ವರ್ಡ್",
    "Remember me": "ನನ್ನನ್ನು ನೆನಪಿಡಿ",
    "Forgot password?": "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?",
    "Don't have an account yet?": "ಇನ್ನೂ ಖಾತೆ ಇಲ್ಲವೇ?",
    "Create account ↗": "ಖಾತೆ ರಚಿಸಿ ↗",
    "Farmer & Customer Gateway": "ರೈತ ಮತ್ತು ಗ್ರಾಹಕ ದ್ವಾರ",
    "Create AgriCycle Account": "ಅಗ್ರಿಸೈಕಲ್ ಖಾತೆ ರಚಿಸಿ",
    "Join Karnataka's Circular Biomass Network": "ಕರ್ನಾಟಕದ ವೃತ್ತಾಕಾರದ ಬಯೋಮಾಸ್ ಜಾಲಕ್ಕೆ ಸೇರಿ",
    "I am a Farmer": "ನಾನು ರೈತ",
    "I am a Customer": "ನಾನು ಗ್ರಾಹಕ",
    "Farmer / Farm Full Name *": "ರೈತ / ತೋಟದ ಪೂರ್ಣ ಹೆಸರು *",
    "Email Address *": "ಇಮೇಲ್ ವಿಳಾಸ *",
    "Used for receiving transaction alerts & account notifications": "ವಹಿವಾಟು ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಖಾತೆ ಸೂಚನೆಗಳನ್ನು ಪಡೆಯಲು ಬಳಸಲಾಗುತ್ತದೆ",
    "District / Region *": "ಜಿಲ್ಲೆ / ಪ್ರದೇಶ *",
    "Other (Enter manually)": "ಇತರೆ (ಕೈಯಾರೆ ನಮೂದಿಸಿ)",
    "Password *": "ಪಾಸ್‌ವರ್ಡ್ *",
    "District Name *": "ಜಿಲ್ಲೆಯ ಹೆಸರು *",
    "Place / Town / Village *": "ಸ್ಥಳ / ಪಟ್ಟಣ / ಗ್ರಾಮ *",
    "Device GPS Location (for accurate distance matching)": "ಸಾಧನದ ಜಿಪಿಎಸ್ ಸ್ಥಳ (ನಿಖರ ದೂರ ಹೊಂದಾಣಿಕೆಗೆ)",
    "📍 Capture My GPS": "📍 ನನ್ನ ಜಿಪಿಎಸ್ ಸೆರೆಹಿಡಿಯಿರಿ",
    "Optional now; required for distance calculation.": "ಈಗ ಐಚ್ಛಿಕ; ದೂರ ಲೆಕ್ಕಾಚಾರಕ್ಕೆ ಅಗತ್ಯವಿದೆ.",
    "Register & Continue ↗": "ನೋಂದಾಯಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ ↗",
    "Already have an account?": "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?",
    "Sign in here": "ಇಲ್ಲಿ ಸೈನ್ ಇನ್ ಮಾಡಿ",
    "Reset Your Password": "ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ",
    "We will send a 6-digit verification code to your registered email.": "ನಿಮ್ಮ ನೋಂದಾಯಿತ ಇಮೇಲ್‌ಗೆ 6-ಅಂಕಿಯ ಪರಿಶೀಲನಾ ಕೋಡ್ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.",
    "Registered Email *": "ನೋಂದಾಯಿತ ಇಮೇಲ್ *",
    "1. Send Verification Code": "1. ಪರಿಶೀಲನಾ ಕೋಡ್ ಕಳುಹಿಸಿ",
    "6-Digit Verification Code *": "6-ಅಂಕಿಯ ಪರಿಶೀಲನಾ ಕೋಡ್ *",
    "New Password (min 6 chars) *": "ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳು) *",
    "Confirm New Password *": "ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ *",
    "2. Verify Code & Reset Password ↗": "2. ಕೋಡ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಿ ↗",

    // Browse & Map
    "Browse Waste & Map | AgriCycle": "ತ್ಯಾಜ್ಯ ಮತ್ತು ನಕ್ಷೆ ಹುಡುಕಿ | ಅಗ್ರಿಸೈಕಲ್",
    "GEOSPATIAL BIOMASS EXCHANGE": "ಭೌಗೋಳಿಕ ಬಯೋಮಾಸ್ ವಿನಿಮಯ",
    "Browse & locate": "ಹುಡುಕಿ ಮತ್ತು ಗುರುತಿಸಿ",
    "agricultural waste.": "ಕೃಷಿ ತ್ಯಾಜ್ಯವನ್ನು.",
    "Explore crop residue across Karnataka. Filter by material type, transaction model, distance radius, or inspect listings on the interactive map.": "ಕರ್ನಾಟಕದಾದ್ಯಂತ ಬೆಳೆ ತ್ಯಾಜ್ಯವನ್ನು ಅನ್ವೇಷಿಸಿ. ವಸ್ತುವಿನ ಪ್ರಕಾರ, ವಹಿವಾಟು ಮಾದರಿ, ದೂರದ ವ್ಯಾಪ್ತಿ ಅಥವಾ ನಕ್ಷೆಯಲ್ಲಿ ಪಟ್ಟಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
    "Search Biomass": "ಬಯೋಮಾಸ್ ಹುಡುಕಿ",
    "Exchange Type:": "ವಿನಿಮಯ ಪ್ರಕಾರ:",
    "Sell": "ಮಾರಾಟ",
    "Exchange": "ವಿನಿಮಯ",
    "Free": "ಉಚಿತ",
    "✓ Only AI Verified": "✓ AI ಪರಿಶೀಲಿತ ಮಾತ್ರ",
    "Max Distance:": "ಗರಿಷ್ಠ ದೂರ:",
    "📍 My GPS": "📍 ನನ್ನ ಜಿಪಿಎಸ್",
    "Sort by:": "ವಿಂಗಡಿಸಿ:",
    "Recommended": "ಶಿಫಾರಸು ಮಾಡಿದವು",
    "Nearest First (Haversine)": "ಹತ್ತಿರದವು ಮೊದಲು (ಹ್ಯಾವರ್ಸೈನ್)",
    "Largest Quantity": "ಹೆಚ್ಚಿನ ಪ್ರಮಾಣ",
    "Lowest Price": "ಕಡಿಮೆ ಬೆಲೆ",
    "Verified First": "ಪರಿಶೀಲಿತವು ಮೊದಲು",
    "Cards": "ಕಾರ್ಡ್‌ಗಳು",
    "Split View": "ವಿಭಜಿತ ನೋಟ",
    "Map Only": "ನಕ್ಷೆ ಮಾತ್ರ",
    "📍 Interactive Residue Map": "📍 ಸಂವಾದಾತ್ಮಕ ತ್ಯಾಜ್ಯ ನಕ್ಷೆ",
    "Pins show active farm supply. Click any marker to view available kg and send an instant request.": "ಪಿನ್‌ಗಳು ಸಕ್ರಿಯ ಕೃಷಿ ಪೂರೈಕೆಯನ್ನು ತೋರಿಸುತ್ತವೆ. ಲಭ್ಯವಿರುವ ಕೆಜಿ ನೋಡಲು ಮತ್ತು ತಕ್ಷಣ ವಿನಂತಿಸಲು ಮಾರ್ಕರ್ ಕ್ಲಿಕ್ ಮಾಡಿ.",
    "Loading available materials...": "ಲಭ್ಯವಿರುವ ಸಾಮಗ್ರಿಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...",
    "No matching crop residue found.": "ಹೊಂದಾಣಿಕೆಯಾಗುವ ಬೆಳೆ ತ್ಯಾಜ್ಯ ಕಂಡುಬಂದಿಲ್ಲ.",
    "Try broadening your distance slider or resetting your search keywords.": "ನಿಮ್ಮ ದೂರ ಸ್ಲೈಡರ್ ಹೆಚ್ಚಿಸಿ ಅಥವಾ ಹುಡುಕಾಟ ಪದಗಳನ್ನು ಮರುಹೊಂದಿಸಿ.",
    "Request Material": "ಸಾಮಗ್ರಿ ವಿನಂತಿಸಿ",
    "Request Material ↗": "ಸಾಮಗ್ರಿ ವಿನಂತಿಸಿ ↗",
    "Instant Request ↗": "ತಕ್ಷಣ ವಿನಂತಿಸಿ ↗",
    "Requested Quantity (kg)": "ವಿನಂತಿಸಿದ ಪ್ರಮಾಣ (ಕೆಜಿ)",
    "Proposed Pickup Date": "ಪ್ರಸ್ತಾವಿತ ಪಿಕಪ್ ದಿನಾಂಕ",
    "Proposed Offer Price (₹/kg, optional)": "ಪ್ರಸ್ತಾವಿತ ಬೆಲೆ (₹/ಕೆಜಿ, ಐಚ್ಛಿಕ)",
    "Logistics / Delivery Method": "ಸಾಗಣೆ / ವಿತರಣಾ ವಿಧಾನ",
    "Self-Pickup (I will send my tractor/truck)": "ಸ್ವಯಂ ಪಿಕಪ್ (ನನ್ನ ವಾಹನ ಕಳುಹಿಸುತ್ತೇನೆ)",
    "Farmer Delivery (Farmer brings to my facility)": "ರೈತ ವಿತರಣೆ (ರೈತರು ತಲುಪಿಸುತ್ತಾರೆ)",
    "Third-Party Logistics (AgriCycle transport partner)": "ಮೂರನೇ ವ್ಯಕ್ತಿ ಸಾಗಣೆ (ಅಗ್ರಿಸೈಕಲ್ ಪಾಲುದಾರ)",
    "Unit Price:": "ಪ್ರತಿ ಘಟಕ ಬೆಲೆ:",
    "Estimated Total:": "ಅಂದಾಜು ಒಟ್ಟು:",
    "Notes for the Farmer (optional)": "ರೈತರಿಗೆ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)",
    "Submit Exchange Request ↗": "ವಿನಿಮಯ ವಿನಂತಿ ಸಲ್ಲಿಸಿ ↗",
    "Distance unavailable": "ದೂರ ಲಭ್ಯವಿಲ್ಲ",
    "GPS not saved — click 📍 My GPS for distances": "ಜಿಪಿಎಸ್ ಉಳಿಸಿಲ್ಲ — ದೂರ ನೋಡಲು 📍 ನನ್ನ ಜಿಪಿಎಸ್ ಕ್ಲಿಕ್ ಮಾಡಿ",

    // List Waste & AI Quality
    "List Waste & AI Verification | AgriCycle": "ತ್ಯಾಜ್ಯ ಪಟ್ಟಿ ಮತ್ತು AI ಪರಿಶೀಲನೆ | ಅಗ್ರಿಸೈಕಲ್",
    "FARMER RESIDUE PORTAL": "ರೈತ ತ್ಯಾಜ್ಯ ಪೋರ್ಟಲ್",
    "Register & verify your": "ನೋಂದಾಯಿಸಿ ಮತ್ತು ಪರಿಶೀಲಿಸಿ",
    "AI Quality Assessment & Intelligent Valuation (Recommended)": "AI ಗುಣಮಟ್ಟ ಮೌಲ್ಯಮಾಪನ ಮತ್ತು ಬೆಲೆ ನಿರ್ಧಾರ (ಶಿಫಾರಸು)",
    "Standard Listing Form": "ಸಾಮಾನ್ಯ ಪಟ್ಟಿ ಫಾರ್ಮ್",
    "Upload Agricultural Waste Image": "ಕೃಷಿ ತ್ಯಾಜ್ಯದ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
    "Choose from Device": "ಸಾಧನದಿಂದ ಆಯ್ಕೆಮಾಡಿ",
    "Take a Photo": "ಫೋಟೋ ತೆಗೆಯಿರಿ",
    "Add Image URL": "ಚಿತ್ರದ ಲಿಂಕ್ ಸೇರಿಸಿ",
    "Load Link": "ಲಿಂಕ್ ಲೋಡ್ ಮಾಡಿ",
    "⚡ Run AI Vision Analysis ➔": "⚡ AI ದೃಶ್ಯ ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ ➔",
    "Visual Observations & Crop Confirmation": "ದೃಶ್ಯ ಅವಲೋಕನ ಮತ್ತು ಬೆಳೆ ದೃಢೀಕರಣ",
    "Detected Waste Category:": "ಗುರುತಿಸಲಾದ ತ್ಯಾಜ್ಯ ವರ್ಗ:",
    "Farmer Quality Information": "ರೈತ ಗುಣಮಟ್ಟದ ಮಾಹಿತಿ",
    "Provide physical batch measurements to calculate your certified quality score and market valuation.": "ಪ್ರಮಾಣೀಕೃತ ಗುಣಮಟ್ಟದ ಅಂಕ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಮೌಲ್ಯವನ್ನು ಲೆಕ್ಕಹಾಕಲು ಬ್ಯಾಚ್ ಅಳತೆಗಳನ್ನು ನೀಡಿ.",
    "Available Quantity (kg) *": "ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣ (ಕೆಜಿ) *",
    "Moisture Percentage (%)": "ತೇವಾಂಶ ಶೇಕಡಾವಾರು (%)",
    "I don't have a moisture meter (Mark as Unknown)": "ನನ್ನ ಬಳಿ ತೇವಾಂಶ ಮೀಟರ್ ಇಲ್ಲ (ತಿಳಿದಿಲ್ಲ ಎಂದು ಗುರುತಿಸಿ)",
    "Storage Condition *": "ಸಂಗ್ರಹಣೆ ಸ್ಥಿತಿ *",
    "Harvest or Collection Date *": "ಕೊಯ್ಲು ಅಥವಾ ಸಂಗ್ರಹಣೆ ದಿನಾಂಕ *",
    "District & Village Location (GPS Required to Publish) *": "ಜಿಲ್ಲೆ ಮತ್ತು ಗ್ರಾಮದ ಸ್ಥಳ (ಪ್ರಕಟಿಸಲು ಜಿಪಿಎಸ್ ಅಗತ್ಯವಿದೆ) *",
    "📍 GPS": "📍 ಜಿಪಿಎಸ್",
    "Additional Description / Physical Measurements (Optional)": "ಹೆಚ್ಚುವರಿ ವಿವರಣೆ / ಭೌತಿಕ ಅಳತೆಗಳು (ಐಚ್ಛಿಕ)",
    "Residue has been thoroughly sun-dried prior to storage": "ಸಂಗ್ರಹಣೆಗೆ ಮೊದಲು ತ್ಯಾಜ್ಯವನ್ನು ಬಿಸಿಲಿನಲ್ಲಿ ಚೆನ್ನಾಗಿ ಒಣಗಿಸಲಾಗಿದೆ",
    "🔬 Calculate Quality Grade & Market Valuation ➔": "🔬 ಗುಣಮಟ್ಟದ ಗ್ರೇಡ್ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಮೌಲ್ಯ ಲೆಕ್ಕಹಾಕಿ ➔",
    "Calculating certified grading...": "ಪ್ರಮಾಣೀಕೃತ ಗ್ರೇಡಿಂಗ್ ಲೆಕ್ಕಾಚಾರ ನಡೆಯುತ್ತಿದೆ...",
    "✓ Report Generated": "✓ ವರದಿ ಸಿದ್ಧವಾಗಿದೆ",
    "Quality Score": "ಗುಣಮಟ್ಟದ ಅಂಕ",
    "Visible Appearance": "ಗೋಚರ ನೋಟ",
    "Damage Assessment": "ಹಾನಿ ಮೌಲ್ಯಮಾಪನ",
    "Contamination Cleanness": "ಕಲ್ಮಶ ಶುದ್ಧತೆ",
    "Moisture & Storage": "ತೇವಾಂಶ ಮತ್ತು ಸಂಗ್ರಹಣೆ",
    "🚀 Publish as Verified Listing to Marketplace": "🚀 ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಪರಿಶೀಲಿತ ಪಟ್ಟಿಯಾಗಿ ಪ್ರಕಟಿಸಿ",
    "💾 Save to Dashboard": "💾 ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಉಳಿಸಿ",
    "🔄 Assess Another Batch": "🔄 ಮತ್ತೊಂದು ಬ್ಯಾಚ್ ಮೌಲ್ಯಮಾಪನ ಮಾಡಿ",
    "Residue / Waste Type *": "ತ್ಯಾಜ್ಯ / ಅವಶೇಷ ಪ್ರಕಾರ *",
    "Exchange Model *": "ವಿನಿಮಯ ಮಾದರಿ *",
    "Total Available Quantity (kg) *": "ಒಟ್ಟು ಲಭ್ಯವಿರುವ ಪ್ರಮಾಣ (ಕೆಜಿ) *",
    "Price per kg (₹)": "ಪ್ರತಿ ಕೆಜಿ ಬೆಲೆ (₹)",
    "District Preset": "ಜಿಲ್ಲೆ ಪೂರ್ವನಿಗದಿ",
    "Other (Enter District & Place manually)": "ಇತರೆ (ಜಿಲ್ಲೆ ಮತ್ತು ಸ್ಥಳ ಕೈಯಾರೆ ನಮೂದಿಸಿ)",
    "Manual District Name *": "ಕೈಯಾರೆ ಜಿಲ್ಲೆಯ ಹೆಸರು *",
    "Manual Place / Village Name *": "ಕೈಯಾರೆ ಸ್ಥಳ / ಗ್ರಾಮದ ಹೆಸರು *",
    "Address / Village & Mandatory GPS *": "ವಿಳಾಸ / ಗ್ರಾಮ ಮತ್ತು ಕಡ್ಡಾಯ ಜಿಪಿಎಸ್ *",
    "Publish Standard Residue Listing ↗": "ಸಾಮಾನ್ಯ ತ್ಯಾಜ್ಯ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಿ ↗",
    "Cancel": "ರದ್ದುಮಾಡಿ",

    // Requests Page
    "Exchange Requests & Tracking | AgriCycle": "ವಿನಿಮಯ ವಿನಂತಿಗಳು ಮತ್ತು ಟ್ರ್ಯಾಕಿಂಗ್ | ಅಗ್ರಿಸೈಕಲ್",
    "CIRCULAR FULFILLMENT TRACKER": "ವೃತ್ತಾಕಾರದ ಪೂರೈಕೆ ಟ್ರ್ಯಾಕರ್",
    "Manage & track": "ನಿರ್ವಹಿಸಿ ಮತ್ತು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    "exchange requests.": "ವಿನಿಮಯ ವಿನಂತಿಗಳನ್ನು.",
    "All": "ಎಲ್ಲಾ",
    "Pending": "ಬಾಕಿ ಇರುವ",
    "Accepted": "ಅಂಗೀಕರಿಸಿದ",
    "In Transit": "ಸಾಗಣೆಯಲ್ಲಿ",
    "Completed": "ಪೂರ್ಣಗೊಂಡ",
    "Order ID": "ಆರ್ಡರ್ ಐಡಿ",
    "Material & Region": "ಸಾಮಗ್ರಿ ಮತ್ತು ಪ್ರದೇಶ",
    "Quantity": "ಪ್ರಮಾಣ",
    "Parties Involved": "ಭಾಗವಹಿಸಿದವರು",
    "Pickup / Logistics": "ಪಿಕಪ್ / ಸಾಗಣೆ",
    "Status": "ಸ್ಥಿತಿ",
    "Actions": "ಕ್ರಿಯೆಗಳು",
    "Accept": "ಅಂಗೀಕರಿಸಿ",
    "Reject": "ತಿರಸ್ಕರಿಸಿ",
    "Mark In-Transit": "ಸಾಗಣೆಯಲ್ಲಿದೆ ಎಂದು ಗುರುತಿಸಿ",
    "Complete ✓": "ಪೂರ್ಣಗೊಳಿಸಿ ✓",
    "Receipt 🖨": "ರಸೀದಿ 🖨",
    "Browse Regional Listings ↗": "ಪ್ರಾದೇಶಿಕ ಪಟ್ಟಿಗಳನ್ನು ನೋಡಿ ↗",
    "View Analytics": "ವಿಶ್ಲೇಷಣೆ ನೋಡಿ",
    "Submit Review ★": "ವಿಮರ್ಶೆ ಸಲ್ಲಿಸಿ ★",

    // Dashboard & Impact & Admin & Contact
    "Dashboard | AgriCycle": "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ | ಅಗ್ರಿಸೈಕಲ್",
    "RESPONSIVE ANALYTICS DASHBOARD": "ಪ್ರತಿಕ್ರಿಯಾತ್ಮಕ ವಿಶ್ಲೇಷಣಾ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Operations &": "ಕಾರ್ಯಾಚರಣೆ ಮತ್ತು",
    "Exchange Control.": "ವಿನಿಮಯ ನಿಯಂತ್ರಣ.",
    "🌾 Farmer Perspective": "🌾 ರೈತರ ನೋಟ",
    "🏭 Utilizer Perspective": "🏭 ಗ್ರಾಹಕರ ನೋಟ",
    "Environmental Impact & Carbon Metrics | AgriCycle": "ಪರಿಸರ ಪರಿಣಾಮ ಮತ್ತು ಕಾರ್ಬನ್ ಅಳತೆಗಳು | ಅಗ್ರಿಸೈಕಲ್",
    "ENVIRONMENTAL ACCOUNTING & CIRCULAR METRICS": "ಪರಿಸರ ಲೆಕ್ಕಪತ್ರ ಮತ್ತು ವೃತ್ತಾಕಾರದ ಅಳತೆಗಳು",
    "Make every harvest": "ಪ್ರತಿ ಬೆಳೆಯೂ",
    "count twice.": "ಎರಡು ಪಟ್ಟು ಮೌಲ್ಯ ಪಡೆಯಲಿ.",
    "ROLE IMPACT DASHBOARD": "ಪಾತ್ರದ ಪರಿಣಾಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "FARMER IMPACT DASHBOARD": "ರೈತರ ಪರಿಣಾಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "CUSTOMER IMPACT DASHBOARD": "ಗ್ರಾಹಕರ ಪರಿಣಾಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "Your Environmental & Economic Impact": "ನಿಮ್ಮ ಪರಿಸರ ಮತ್ತು ಆರ್ಥಿಕ ಪರಿಣಾಮ",
    "Farmer Residue Diversion & Earnings": "ರೈತರ ತ್ಯಾಜ್ಯ ತಿರುವು ಮತ್ತು ಆದಾಯ",
    "Customer Sustainable Sourcing & Carbon Offset": "ಗ್ರಾಹಕರ ಸುಸ್ಥಿರ ಖರೀದಿ ಮತ್ತು ಕಾರ್ಬನ್ ಉಳಿತಾಯ",
    "🌾 Farmer Impact": "🌾 ರೈತರ ಪರಿಣಾಮ",
    "🛒 Customer Impact": "🛒 ಗ್ರಾಹಕರ ಪರಿಣಾಮ",
    "Biomass Diverted (Completed Exchanges)": "ತಿರುವಿದ ಬಯೋಮಾಸ್ (ಪೂರ್ಣಗೊಂಡ ವಿನಿಮಯಗಳು)",
    "Estimated CO₂e Avoided (Fixed-Factor Estimate)": "ತಪ್ಪಿಸಿದ ಅಂದಾಜು CO₂e",
    "Completed Exchange Value for Farmers": "ರೈತರಿಗೆ ಪೂರ್ಣಗೊಂಡ ವಿನಿಮಯ ಮೌಲ್ಯ",
    "Crop Residue Diverted From Burning": "ಸುಡುವುದರಿಂದ ತಪ್ಪಿಸಿದ ಬೆಳೆ ತ್ಯಾಜ್ಯ",
    "Verified Farmer Revenue Earned": "ಗಳಿಸಿದ ಪರಿಶೀಲಿತ ರೈತ ಆದಾಯ",
    "Sustainable Biomass Procured": "ಖರೀದಿಸಿದ ಸುಸ್ಥಿರ ಬಯೋಮಾಸ್",
    "Total Circular Procurement Spend": "ಒಟ್ಟು ವೃತ್ತಾಕಾರದ ಖರೀದಿ ವೆಚ್ಚ",
    "Admin Governance Panel | AgriCycle": "ನಿರ್ವಾಹಕ ಆಡಳಿತ ಫಲಕ | ಅಗ್ರಿಸೈಕಲ್",
    "PLATFORM GOVERNANCE & MODERATION": "ವೇದಿಕೆ ಆಡಳಿತ ಮತ್ತು ನಿಯಂತ್ರಣ",
    "Admin Console.": "ನಿರ್ವಾಹಕ ಕನ್ಸೋಲ್.",
    "GOVERNANCE CHARTER": "ಆಡಳಿತ ನಿಯಮಾವಳಿ",
    "Admin Roles, Permissions & Responsibilities": "ನಿರ್ವಾಹಕರ ಪಾತ್ರಗಳು, ಅನುಮತಿಗಳು ಮತ್ತು ಜವಾಬ್ದಾರಿಗಳು",
    "👥 User Governance": "👥 ಬಳಕೆದಾರರ ಆಡಳಿತ",
    "🌾 Listing Moderation": "🌾 ಪಟ್ಟಿ ನಿಯಂತ್ರಣ",
    "📦 Exchange & Quality Oversight": "📦 ವಿನಿಮಯ ಮತ್ತು ಗುಣಮಟ್ಟ ಮೇಲ್ವಿಚಾರಣೆ",
    "🔒 Security Boundaries": "🔒 ಭದ್ರತಾ ಮಿತಿಗಳು",
    "👥 Users": "👥 ಬಳಕೆದಾರರು",
    "🌾 Listings": "🌾 ಪಟ್ಟಿಗಳು",
    "📦 Exchanges": "📦 ವಿನಿಮಯಗಳು",
    "🔬 Quality Reports": "🔬 ಗುಣಮಟ್ಟ ವರದಿಗಳು",
    "₹ Pricing Catalog": "₹ ಬೆಲೆ ಪಟ್ಟಿ",
    "↻ Refresh": "↻ ರಿಫ್ರೆಶ್",
    "Contact & Support | AgriCycle": "ಸಂಪರ್ಕ ಮತ್ತು ಸಹಾಯ | ಅಗ್ರಿಸೈಕಲ್",
    "FARMER & BUYER HELPDESK": "ರೈತ ಮತ್ತು ಗ್ರಾಹಕ ಸಹಾಯ ಕೇಂದ್ರ",
    "Contact &": "ಸಂಪರ್ಕ ಮತ್ತು",
    "Support.": "ಸಹಾಯ.",
    "DIRECT CHANNELS": "ನೇರ ಸಂಪರ್ಕ ಮಾರ್ಗಗಳು",
    "AgriCycle Support Desk": "ಅಗ್ರಿಸೈಕಲ್ ಸಹಾಯ ಕೇಂದ್ರ",
    "📧 Support Email": "📧 ಸಹಾಯ ಇಮೇಲ್",
    "📞 Farmer & Buyer Helpline": "📞 ರೈತ ಮತ್ತು ಗ್ರಾಹಕ ಸಹಾಯವಾಣಿ",
    "🕒 Support Hours": "🕒 ಸಹಾಯ ಸಮಯ",
    "📍 Regional Operations Hub": "📍 ಪ್ರಾದೇಶಿಕ ಕಾರ್ಯಾಚರಣೆ ಕೇಂದ್ರ",
    "SEND A MESSAGE": "ಸಂದೇಶ ಕಳುಹಿಸಿ",
    "Submit a Support Request": "ಸಹಾಯ ವಿನಂತಿ ಸಲ್ಲಿಸಿ",
    "Full Name *": "ಪೂರ್ಣ ಹೆಸರು *",
    "Your Role": "ನಿಮ್ಮ ಪಾತ್ರ",
    "Issue Category": "ಸಮಸ್ಯೆಯ ವರ್ಗ",
    "Message *": "ಸಂದೇಶ *",
    "Send Support Request ↗": "ಸಹಾಯ ವಿನಂತಿ ಕಳುಹಿಸಿ ↗",
    "Save Profile Changes": "ಪ್ರೊಫೈಲ್ ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ",

    // Common Placeholders & Messages
    "Search by crop residue (e.g. Paddy Straw, Coconut Husk, Bagasse)...": "ಬೆಳೆ ತ್ಯಾಜ್ಯದಿಂದ ಹುಡುಕಿ (ಉದಾ. ಭತ್ತದ ಹುಲ್ಲು, ತೆಂಗಿನ ಸಿಪ್ಪೆ)...",
    "District or city (e.g. Mandya, Udupi)...": "ಜಿಲ್ಲೆ ಅಥವಾ ನಗರ (ಉದಾ. ಮಂಡ್ಯ, ಉಡುಪಿ)...",
    "Your name": "ನಿಮ್ಮ ಹೆಸರು",
    "you@example.com": "you@example.com",
    "Describe your issue or question (at least 10 characters)...": "ನಿಮ್ಮ ಸಮಸ್ಯೆ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ವಿವರಿಸಿ (ಕನಿಷ್ಠ 10 ಅಕ್ಷರಗಳು)...",
    "Click 📍 GPS to capture real coordinates": "ನಿಜವಾದ ಜಿಪಿಎಸ್ ಪಡೆಯಲು 📍 ಜಿಪಿಎಸ್ ಕ್ಲಿಕ್ ಮಾಡಿ",
    "Click GPS to capture device coordinates": "ಸಾಧನದ ಜಿಪಿಎಸ್ ಪಡೆಯಲು ಜಿಪಿಎಸ್ ಕ್ಲಿಕ್ ಮಾಡಿ",
    "Profile updated successfully!": "ಪ್ರೊಫೈಲ್ ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ!",
    "Location locked from device GPS!": "ಸಾಧನದ ಜಿಪಿಎಸ್ ಸ್ಥಳ ಲಾಕ್ ಆಗಿದೆ!",
    "Listing published to AgriCycle marketplace!": "ಅಗ್ರಿಸೈಕಲ್ ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಪಟ್ಟಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!",
    "GPS coordinates are required! Please click the 📍 GPS button to capture your device location before publishing.": "ಜಿಪಿಎಸ್ ನಿರ್ದೇಶಾಂಕಗಳು ಅಗತ್ಯವಿದೆ! ಪ್ರಕಟಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು 📍 ಜಿಪಿಎಸ್ ಬಟನ್ ಕ್ಲಿಕ್ ಮಾಡಿ.",
    "Please complete all required fields.": "ದಯವಿಟ್ಟು ಎಲ್ಲಾ ಅಗತ್ಯ ಕ್ಷೇತ್ರಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ.",
    "Invalid email or password": "ತಪ್ಪಾದ ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್",
    "Passwords do not match. Please re-enter.": "ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಮರು-ನಮೂದಿಸಿ.",
    "Password updated! Sign in with your new password.": "ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಲಾಗಿದೆ! ನಿಮ್ಮ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್‌ನೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ."
  };

  const HI = {
    // Navigation & Header
    "Overview": "अवलोकन",
    "Home": "होम",
    "Browse & Map": "बाज़ार और मानचित्र",
    "List Waste": "कचरा सूचीबद्ध करें",
    "+ List Waste": "+ कचरा जोड़ें",
    "Requests": "अनुरोध",
    "Dashboard": "डैशबोर्ड",
    "Impact": "प्रभाव",
    "Admin": "एडमिन",
    "Admin Panel": "एडमिन पैनल",
    "Contact": "संपर्क",
    "Contact & Support": "संपर्क और सहायता",
    "Navigation": "नेविगेशन",
    "Workspace": "कार्यक्षेत्र",
    "Preferences": "प्राथमिकताएं",
    "Options": "विकल्प",
    "⚙️ Options": "⚙️ विकल्प",
    "My Dashboard": "मेरा डैशबोर्ड",
    "My Requests": "मेरे अनुरोध",
    "Edit Profile": "प्रोफ़ाइल संपादित करें",
    "👤 Edit Profile": "👤 प्रोफ़ाइल संपादित करें",
    "Dark Theme": "डार्क थीम",
    "Light Theme": "लाइट थीम",
    "Sign Out": "साइन आउट",
    "Sign In ↗": "साइन इन ↗",
    "Go to Sign In ↗": "साइन इन पर जाएं ↗",
    "Explore Platform as Guest ↗": "अतिथि के रूप में देखें ↗",
    "WASTE TO WORTH": "कचरे से मूल्य",
    "Turning Agricultural Waste into Valuable Resources": "कृषि अपशिष्ट को मूल्यवान संसाधनों में बदलना",
    "Simple Mode: ON": "सरल मोड: चालू",
    "Simple Mode: OFF": "सरल मोड: बंद",
    "🌾 Farmer": "🌾 किसान",
    "🛒 Customer": "🛒 ग्राहक",
    "🛡️ Admin": "🛡️ एडमिन",
    "AI Chatbot": "AI चैटबॉट",
    "🌾 AgriBot Assistant": "🌾 एग्रीबॉट सहायक",

    // Home Page
    "AgriCycle | Agricultural Waste to Resource Exchange": "एग्रीसाइकिल | कृषि अपशिष्ट से संसाधन विनिमय",
    "A CIRCULAR FUTURE FOR KARNATAKA FARMING": "कर्नाटक कृषि के लिए एक सर्कुलर भविष्य",
    "Turn crop residue": "फसल अवशेष को",
    "into": "बदलें",
    "real revenue.": "वास्तविक आय में।",
    "Connect agricultural waste generators with regional bio-industries, compost units, and nurseries. Stop stubble burning with proximity-based matching and AI quality verification.": "कृषि अपशिष्ट उत्पादकों को क्षेत्रीय जैव-उद्योगों, कम्पोस्ट इकाइयों और नर्सरियों से जोड़ें। नजदीकी मिलान और AI गुणवत्ता सत्यापन के साथ पराली जलाना बंद करें।",
    "Explore Biomass Marketplace ↗": "बायोमास बाज़ार देखें ↗",
    "Open Dashboard 📊": "डैशबोर्ड खोलें 📊",
    "♻ Zero Stubble Burning": "♻ शून्य पराली दहन",
    "Connecting 1,200+ kg of residue to local bio-refineries every week.": "हर सप्ताह 1,200+ किग्रा अवशेष को स्थानीय जैव-रिफाइनरियों से जोड़ा जा रहा है।",
    "Biomass Listed": "सूचीबद्ध बायोमास",
    "Karnataka Coverage": "कर्नाटक कवरेज",
    "Target Proximity Match": "लक्ष्य निकटता मिलान",
    "FEATURED RESIDUE INVENTORIES": "प्रमुख फसल अवशेष सूची",
    "Explore available": "उपलब्ध देखें",
    "biomass.": "बायोमास।",
    "View All on Interactive Map ↗": "मानचित्र पर सभी देखें ↗",
    "THE CIRCULAR REVOLUTION": "सर्कुलर क्रांति",
    "Engineered for": "के लिए निर्मित",
    "measurable impact.": "मापने योग्य प्रभाव।",
    "📍 Proximity Matching (Haversine)": "📍 निकटता मिलान (हैवरसाइन)",
    "Minimizes biomass transport miles and vehicle emissions by automatically ranking nearby supply and demand hubs.": "नजदीकी आपूर्ति और मांग केंद्रों को रैंक करके परिवहन दूरी और वाहन उत्सर्जन को कम करता है।",
    "🔬 AI CNN Quality Assessment": "🔬 AI CNN गुणवत्ता मूल्यांकन",
    "Validates residue purity, moisture, and fiber density from simple smartphone photos before pickup.": "पिकअप से पहले साधारण स्मार्टफोन फोटो से अवशेष की शुद्धता, नमी और फाइबर घनत्व को सत्यापित करता है।",
    "💰 Guaranteed Income for Farmers": "💰 किसानों के लिए निश्चित आय",
    "Converts stubble that used to cost money to burn or clear into a profitable secondary revenue stream.": "पराली जिसे जलाने या साफ करने में पैसे खर्च होते थे, उसे लाभदायक अतिरिक्त आय में बदलता है।",
    "📊 Real-time Carbon Accounting": "📊 रीयल-टाइम कार्बन लेखा",
    "Track cumulative metric tons of CO₂ emissions prevented from open-field burning in your dashboard.": "अपने डैशबोर्ड में खुले खेत में जलाने से रोके गए CO₂ उत्सर्जन को ट्रैक करें।",
    "Have agricultural residue ready for exchange?": "क्या आपके पास विनिमय के लिए कृषि अवशेष तैयार है?",
    "List your crop waste in 2 minutes, get AI verification, and connect directly with verified industrial utilizers.": "2 मिनट में अपना फसल अपशिष्ट सूचीबद्ध करें, AI सत्यापन प्राप्त करें और सत्यापित खरीदारों से जुड़ें।",
    "Publish Waste Listing ↗": "कचरा लिस्टिंग प्रकाशित करें ↗",
    "Request ↗": "अनुरोध करें ↗",

    // Login & Registration & Forgot Password
    "Sign In | AgriCycle - Turning Agricultural Waste into Worth": "साइन इन | एग्रीसाइकिल",
    "AGRICYCLE WELCOME GATEWAY": "एग्रीसाइकिल स्वागत प्रवेश द्वार",
    "Sign in to": "साइन इन करें",
    "Connecting agricultural waste generators with bio-refineries, composters, and buyers across Karnataka.": "कर्नाटक भर में किसानों को बायो-रिफाइनरियों और खरीदारों से जोड़ना।",
    "First, choose your role:": "सबसे पहले अपनी भूमिका चुनें:",
    "I'm a Farmer": "मैं किसान हूँ",
    "Sell or share harvest waste & crop residue": "फसल कचरा व अवशेष बेचें या साझा करें",
    "I'm a Customer": "मैं ग्राहक हूँ",
    "Buy or reuse materials for business or compost": "व्यापार या खाद के लिए सामग्री खरीदें",
    "Your Name or Farm Name (Optional)": "आपका नाम या खेत का नाम (वैकल्पिक)",
    "Optional on sign-in — your saved account name loads automatically from our database.": "साइन इन पर वैकल्पिक — आपका सहेजा गया नाम स्वचालित रूप से लोड हो जाएगा।",
    "Email Address": "ईमेल पता",
    "Enter your registered email address.": "अपना पंजीकृत ईमेल पता दर्ज करें।",
    "Password": "पासवर्ड",
    "Remember me": "मुझे याद रखें",
    "Forgot password?": "पासवर्ड भूल गए?",
    "Don't have an account yet?": "क्या अभी तक खाता नहीं है?",
    "Create account ↗": "खाता बनाएं ↗",
    "Farmer & Customer Gateway": "किसान और ग्राहक पोर्टल",
    "Create AgriCycle Account": "एग्रीसाइकिल खाता बनाएं",
    "Join Karnataka's Circular Biomass Network": "कर्नाटक के सर्कुलर बायोमास नेटवर्क से जुड़ें",
    "I am a Farmer": "मैं एक किसान हूँ",
    "I am a Customer": "मैं एक ग्राहक हूँ",
    "Farmer / Farm Full Name *": "किसान / खेत का पूरा नाम *",
    "Email Address *": "ईमेल पता *",
    "Used for receiving transaction alerts & account notifications": "लेन-देन अलर्ट और खाता सूचनाएं प्राप्त करने के लिए",
    "District / Region *": "जिला / क्षेत्र *",
    "Other (Enter manually)": "अन्य (मैन्युअल रूप से दर्ज करें)",
    "Password *": "पासवर्ड *",
    "District Name *": "जिले का नाम *",
    "Place / Town / Village *": "स्थान / शहर / गांव *",
    "Device GPS Location (for accurate distance matching)": "डिवाइस जीपीएस स्थान (सटीक दूरी मिलान के लिए)",
    "📍 Capture My GPS": "📍 मेरा जीपीएस कैप्चर करें",
    "Optional now; required for distance calculation.": "अभी वैकल्पिक; दूरी गणना के लिए आवश्यक।",
    "Register & Continue ↗": "पंजीकरण करें और आगे बढ़ें ↗",
    "Already have an account?": "क्या पहले से खाता है?",
    "Sign in here": "यहाँ साइन इन करें",
    "Reset Your Password": "अपना पासवर्ड रीसेट करें",
    "We will send a 6-digit verification code to your registered email.": "हम आपके पंजीकृत ईमेल पर 6-अंकीय सत्यापन कोड भेजेंगे।",
    "Registered Email *": "पंजीकृत ईमेल *",
    "1. Send Verification Code": "1. सत्यापन कोड भेजें",
    "6-Digit Verification Code *": "6-अंकीय सत्यापन कोड *",
    "New Password (min 6 chars) *": "नया पासवर्ड (कम से कम 6 अक्षर) *",
    "Confirm New Password *": "नए पासवर्ड की पुष्टि करें *",
    "2. Verify Code & Reset Password ↗": "2. कोड सत्यापित करें और पासवर्ड रीसेट करें ↗",

    // Browse & Map
    "Browse Waste & Map | AgriCycle": "कचरा और मानचित्र देखें | एग्रीसाइकिल",
    "GEOSPATIAL BIOMASS EXCHANGE": "भू-स्थानिक बायोमास विनिमय",
    "Browse & locate": "खोजें और पहचानें",
    "agricultural waste.": "कृषि अपशिष्ट।",
    "Explore crop residue across Karnataka. Filter by material type, transaction model, distance radius, or inspect listings on the interactive map.": "कर्नाटक भर में फसल अवशेष खोजें। सामग्री प्रकार, लेन-देन मॉडल, दूरी त्रिज्या से फ़िल्टर करें या मानचित्र पर देखें।",
    "Search Biomass": "बायोमास खोजें",
    "Exchange Type:": "विनिमय प्रकार:",
    "Sell": "बेचें",
    "Exchange": "विनिमय",
    "Free": "मुफ़्त",
    "✓ Only AI Verified": "✓ केवल AI सत्यापित",
    "Max Distance:": "अधिकतम दूरी:",
    "📍 My GPS": "📍 मेरा जीपीएस",
    "Sort by:": "क्रमबद्ध करें:",
    "Recommended": "अनुशंसित",
    "Nearest First (Haversine)": "सबसे नजदीकी पहले (हैवरसाइन)",
    "Largest Quantity": "सबसे बड़ी मात्रा",
    "Lowest Price": "सबसे कम कीमत",
    "Verified First": "सत्यापित पहले",
    "Cards": "कार्ड",
    "Split View": "विभाजित दृश्य",
    "Map Only": "केवल मानचित्र",
    "📍 Interactive Residue Map": "📍 इंटरैक्टिव अवशेष मानचित्र",
    "Pins show active farm supply. Click any marker to view available kg and send an instant request.": "पिन सक्रिय कृषि आपूर्ति दिखाते हैं। उपलब्ध मात्रा देखने और अनुरोध भेजने के लिए किसी भी मार्कर पर क्लिक करें।",
    "Loading available materials...": "उपलब्ध सामग्री लोड हो रही है...",
    "No matching crop residue found.": "कोई मिलता-जुलता फसल अवशेष नहीं मिला।",
    "Try broadening your distance slider or resetting your search keywords.": "अपना दूरी स्लाइडर बढ़ाएं या खोज शब्द रीसेट करें।",
    "Request Material": "सामग्री का अनुरोध करें",
    "Request Material ↗": "सामग्री का अनुरोध करें ↗",
    "Instant Request ↗": "तुरंत अनुरोध करें ↗",
    "Requested Quantity (kg)": "अनुरोधित मात्रा (किग्रा)",
    "Proposed Pickup Date": "प्रस्तावित पिकअप तिथि",
    "Proposed Offer Price (₹/kg, optional)": "प्रस्तावित मूल्य (₹/किग्रा, वैकल्पिक)",
    "Logistics / Delivery Method": "परिवहन / डिलीवरी विधि",
    "Self-Pickup (I will send my tractor/truck)": "स्वयं पिकअप (मैं अपना वाहन भेजूंगा)",
    "Farmer Delivery (Farmer brings to my facility)": "किसान डिलीवरी (किसान मेरे केंद्र पर लाएगा)",
    "Third-Party Logistics (AgriCycle transport partner)": "तृतीय-पक्ष परिवहन (एग्रीसाइकिल भागीदार)",
    "Unit Price:": "इकाई मूल्य:",
    "Estimated Total:": "अनुमानित कुल:",
    "Notes for the Farmer (optional)": "किसान के लिए नोट्स (वैकल्पिक)",
    "Submit Exchange Request ↗": "विनिमय अनुरोध सबमिट करें ↗",
    "Distance unavailable": "दूरी उपलब्ध नहीं",
    "GPS not saved — click 📍 My GPS for distances": "जीपीएस सहेजा नहीं गया — दूरी के लिए 📍 मेरा जीपीएस क्लिक करें",

    // List Waste & AI Quality
    "List Waste & AI Verification | AgriCycle": "कचरा सूची और AI सत्यापन | एग्रीसाइकिल",
    "FARMER RESIDUE PORTAL": "किसान अवशेष पोर्टल",
    "Register & verify your": "पंजीकृत व सत्यापित करें",
    "AI Quality Assessment & Intelligent Valuation (Recommended)": "AI गुणवत्ता मूल्यांकन और स्मार्ट मूल्यांकन (अनुशंसित)",
    "Standard Listing Form": "मानक लिस्टिंग फॉर्म",
    "Upload Agricultural Waste Image": "कृषि अपशिष्ट की छवि अपलोड करें",
    "Choose from Device": "डिवाइस से चुनें",
    "Take a Photo": "फ़ोटो लें",
    "Add Image URL": "छवि लिंक जोड़ें",
    "Load Link": "लिंक लोड करें",
    "⚡ Run AI Vision Analysis ➔": "⚡ AI विज़न विश्लेषण चलाएं ➔",
    "Visual Observations & Crop Confirmation": "दृश्य अवलोकन और फसल पुष्टि",
    "Detected Waste Category:": "पहचानी गई कचरा श्रेणी:",
    "Farmer Quality Information": "किसान गुणवत्ता जानकारी",
    "Provide physical batch measurements to calculate your certified quality score and market valuation.": "अपना प्रमाणित गुणवत्ता स्कोर और बाजार मूल्य निकालने के लिए बैच माप दर्ज करें।",
    "Available Quantity (kg) *": "उपलब्ध मात्रा (किग्रा) *",
    "Moisture Percentage (%)": "नमी प्रतिशत (%)",
    "I don't have a moisture meter (Mark as Unknown)": "मेरे पास नमी मीटर नहीं है (अज्ञात चिह्नित करें)",
    "Storage Condition *": "भंडारण स्थिति *",
    "Harvest or Collection Date *": "कटाई या संग्रह तिथि *",
    "District & Village Location (GPS Required to Publish) *": "जिला व गांव का स्थान (प्रकाशित करने के लिए जीपीएस आवश्यक) *",
    "📍 GPS": "📍 जीपीएस",
    "Additional Description / Physical Measurements (Optional)": "अतिरिक्त विवरण / भौतिक माप (वैकल्पिक)",
    "Residue has been thoroughly sun-dried prior to storage": "भंडारण से पहले अवशेष को धूप में अच्छी तरह सुखाया गया है",
    "🔬 Calculate Quality Grade & Market Valuation ➔": "🔬 गुणवत्ता ग्रेड और बाजार मूल्य की गणना करें ➔",
    "Calculating certified grading...": "प्रमाणित ग्रेडिंग की गणना हो रही है...",
    "✓ Report Generated": "✓ रिपोर्ट तैयार है",
    "Quality Score": "गुणवत्ता स्कोर",
    "Visible Appearance": "दिखावट",
    "Damage Assessment": "क्षति मूल्यांकन",
    "Contamination Cleanness": "संदूषण स्वच्छता",
    "Moisture & Storage": "नमी और भंडारण",
    "🚀 Publish as Verified Listing to Marketplace": "🚀 मार्केटप्लेस पर सत्यापित लिस्टिंग प्रकाशित करें",
    "💾 Save to Dashboard": "💾 डैशबोर्ड में सहेजें",
    "🔄 Assess Another Batch": "🔄 एक और बैच का मूल्यांकन करें",
    "Residue / Waste Type *": "अवशेष / कचरा प्रकार *",
    "Exchange Model *": "विनिमय मॉडल *",
    "Total Available Quantity (kg) *": "कुल उपलब्ध मात्रा (किग्रा) *",
    "Price per kg (₹)": "प्रति किग्रा मूल्य (₹)",
    "District Preset": "जिला प्रीसेट",
    "Other (Enter District & Place manually)": "अन्य (जिला और स्थान मैन्युअल दर्ज करें)",
    "Manual District Name *": "मैन्युअल जिला नाम *",
    "Manual Place / Village Name *": "मैन्युअल स्थान / गांव का नाम *",
    "Address / Village & Mandatory GPS *": "पता / गांव और अनिवार्य जीपीएस *",
    "Publish Standard Residue Listing ↗": "मानक अवशेष लिस्टिंग प्रकाशित करें ↗",
    "Cancel": "रद्द करें",

    // Requests Page
    "Exchange Requests & Tracking | AgriCycle": "विनिमय अनुरोध और ट्रैकिंग | एग्रीसाइकिल",
    "CIRCULAR FULFILLMENT TRACKER": "सर्कुलर पूर्ति ट्रैकर",
    "Manage & track": "प्रबंधित और ट्रैक करें",
    "exchange requests.": "विनिमय अनुरोध।",
    "All": "सभी",
    "Pending": "लंबित",
    "Accepted": "स्वीकृत",
    "In Transit": "रास्ते में",
    "Completed": "पूर्ण",
    "Order ID": "ऑर्डर आईडी",
    "Material & Region": "सामग्री और क्षेत्र",
    "Quantity": "मात्रा",
    "Parties Involved": "संबंधित पक्ष",
    "Pickup / Logistics": "पिकअप / लॉजिस्टिक्स",
    "Status": "स्थिति",
    "Actions": "कार्रवाई",
    "Accept": "स्वीकार करें",
    "Reject": "अस्वीकार करें",
    "Mark In-Transit": "रास्ते में चिह्नित करें",
    "Complete ✓": "पूर्ण करें ✓",
    "Receipt 🖨": "रसीद 🖨",
    "Browse Regional Listings ↗": "क्षेत्रीय लिस्टिंग देखें ↗",
    "View Analytics": "विश्लेषण देखें",
    "Submit Review ★": "समीक्षा सबमिट करें ★",

    // Dashboard & Impact & Admin & Contact
    "Dashboard | AgriCycle": "डैशबोर्ड | एग्रीसाइकिल",
    "RESPONSIVE ANALYTICS DASHBOARD": "रिस्पॉन्सिव एनालिटिक्स डैशबोर्ड",
    "Operations &": "संचालन और",
    "Exchange Control.": "विनिमय नियंत्रण।",
    "🌾 Farmer Perspective": "🌾 किसान दृष्टिकोण",
    "🏭 Utilizer Perspective": "🏭 ग्राहक दृष्टिकोण",
    "Environmental Impact & Carbon Metrics | AgriCycle": "पर्यावरण प्रभाव और कार्बन मेट्रिक्स | एग्रीसाइकिल",
    "ENVIRONMENTAL ACCOUNTING & CIRCULAR METRICS": "पर्यावरण लेखांकन और सर्कुलर मेट्रिक्स",
    "Make every harvest": "हर फसल को",
    "count twice.": "दोगुना उपयोगी बनाएं।",
    "ROLE IMPACT DASHBOARD": "भूमिका प्रभाव डैशबोर्ड",
    "FARMER IMPACT DASHBOARD": "किसान प्रभाव डैशबोर्ड",
    "CUSTOMER IMPACT DASHBOARD": "ग्राहक प्रभाव डैशबोर्ड",
    "Your Environmental & Economic Impact": "आपका पर्यावरणीय और आर्थिक प्रभाव",
    "Farmer Residue Diversion & Earnings": "किसान अवशेष उपयोग और आय",
    "Customer Sustainable Sourcing & Carbon Offset": "ग्राहक सतत खरीद और कार्बन बचत",
    "🌾 Farmer Impact": "🌾 किसान प्रभाव",
    "🛒 Customer Impact": "🛒 ग्राहक प्रभाव",
    "Biomass Diverted (Completed Exchanges)": "उपयोग किया गया बायोमास (पूर्ण विनिमय)",
    "Estimated CO₂e Avoided (Fixed-Factor Estimate)": "बचाया गया अनुमानित CO₂e",
    "Completed Exchange Value for Farmers": "किसानों के लिए पूर्ण विनिमय मूल्य",
    "Crop Residue Diverted From Burning": "जलाने से बचाया गया फसल अवशेष",
    "Verified Farmer Revenue Earned": "अर्जित सत्यापित किसान आय",
    "Sustainable Biomass Procured": "खरीदा गया सतत बायोमास",
    "Total Circular Procurement Spend": "कुल सर्कुलर खरीद खर्च",
    "Admin Governance Panel | AgriCycle": "एडमिन गवर्नेंस पैनल | एग्रीसाइकिल",
    "PLATFORM GOVERNANCE & MODERATION": "प्लेटफ़ॉर्म शासन और मॉडरेशन",
    "Admin Console.": "एडमिन कंसोल।",
    "GOVERNANCE CHARTER": "शासन चार्टर",
    "Admin Roles, Permissions & Responsibilities": "एडमिन भूमिकाएं, अनुमतियां और जिम्मेदारियां",
    "👥 User Governance": "👥 उपयोगकर्ता शासन",
    "🌾 Listing Moderation": "🌾 लिस्टिंग मॉडरेशन",
    "📦 Exchange & Quality Oversight": "📦 विनिमय और गुणवत्ता निगरानी",
    "🔒 Security Boundaries": "🔒 सुरक्षा सीमाएं",
    "👥 Users": "👥 उपयोगकर्ता",
    "🌾 Listings": "🌾 लिस्टिंग",
    "📦 Exchanges": "📦 विनिमय",
    "🔬 Quality Reports": "🔬 गुणवत्ता रिपोर्ट",
    "₹ Pricing Catalog": "₹ मूल्य सूची",
    "↻ Refresh": "↻ रीफ़्रेश",
    "Contact & Support | AgriCycle": "संपर्क और सहायता | एग्रीसाइकिल",
    "FARMER & BUYER HELPDESK": "किसान और खरीदार हेल्पडेस्क",
    "Contact &": "संपर्क और",
    "Support.": "सहायता।",
    "DIRECT CHANNELS": "सीधे संपर्क माध्यम",
    "AgriCycle Support Desk": "एग्रीसाइकिल सहायता डेस्क",
    "📧 Support Email": "📧 सहायता ईमेल",
    "📞 Farmer & Buyer Helpline": "📞 किसान और खरीदार हेल्पलाइन",
    "🕒 Support Hours": "🕒 सहायता समय",
    "📍 Regional Operations Hub": "📍 क्षेत्रीय संचालन केंद्र",
    "SEND A MESSAGE": "संदेश भेजें",
    "Submit a Support Request": "सहायता अनुरोध सबमिट करें",
    "Full Name *": "पूरा नाम *",
    "Your Role": "आपकी भूमिका",
    "Issue Category": "समस्या श्रेणी",
    "Message *": "संदेश *",
    "Send Support Request ↗": "सहायता अनुरोध भेजें ↗",
    "Save Profile Changes": "प्रोफ़ाइल बदलाव सहेजें",

    // Common Placeholders & Messages
    "Search by crop residue (e.g. Paddy Straw, Coconut Husk, Bagasse)...": "फसल अवशेष से खोजें (जैसे धान का पुआल, नारियल छिलका)...",
    "District or city (e.g. Mandya, Udupi)...": "जिला या शहर (जैसे मांड्या, उडुपी)...",
    "Your name": "आपका नाम",
    "you@example.com": "you@example.com",
    "Describe your issue or question (at least 10 characters)...": "अपनी समस्या या प्रश्न लिखें (कम से कम 10 अक्षर)...",
    "Click 📍 GPS to capture real coordinates": "सही निर्देशांक के लिए 📍 जीपीएस क्लिक करें",
    "Click GPS to capture device coordinates": "डिवाइस जीपीएस के लिए जीपीएस क्लिक करें",
    "Profile updated successfully!": "प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई!",
    "Location locked from device GPS!": "डिवाइस जीपीएस स्थान लॉक हो गया!",
    "Listing published to AgriCycle marketplace!": "एग्रीसाइकिल मार्केटप्लेस पर लिस्टिंग प्रकाशित!",
    "GPS coordinates are required! Please click the 📍 GPS button to capture your device location before publishing.": "जीपीएस निर्देशांक आवश्यक हैं! प्रकाशित करने से पहले कृपया 📍 जीपीएस बटन पर क्लिक करें।",
    "Please complete all required fields.": "कृपया सभी आवश्यक फ़ील्ड भरें।",
    "Invalid email or password": "अमान्य ईमेल या पासवर्ड",
    "Passwords do not match. Please re-enter.": "पासवर्ड मेल नहीं खाते। कृपया पुनः दर्ज करें।",
    "Password updated! Sign in with your new password.": "पासवर्ड अपडेट हो गया! अपने नए पासवर्ड से साइन इन करें।"
  };

  const DICTS = { kn: KN, hi: HI };
  const REVERSE_TO_EN = new Map();
  Object.values(DICTS).forEach(map => {
    Object.entries(map).forEach(([en, tr]) => {
      if (!REVERSE_TO_EN.has(tr)) REVERSE_TO_EN.set(tr, en);
    });
  });

  function getLang() {
    return localStorage.getItem(STORAGE_KEY) || "en";
  }

  function translateDynamic(enText, lang) {
    if (lang === "en") return enText;
    const map = DICTS[lang];
    if (!map) return enText;
    const trimmed = enText.trim();
    if (map[trimmed]) return map[trimmed];

    // Pattern-based dynamic translations (distances, quantities, counts, greetings, tickets)
    let m;
    if ((m = trimmed.match(/^([0-9.]+)\s+km\s+away$/i))) {
      return lang === "kn" ? `${m[1]} ಕಿ.ಮೀ ದೂರ` : `${m[1]} किमी दूर`;
    }
    if ((m = trimmed.match(/^Showing\s+(\d+)\s+material listings?\s+across Karnataka\s+\(([^)]+)\)$/i))) {
      return lang === "kn"
        ? `ಕರ್ನಾಟಕದಾದ್ಯಂತ ${m[1]} ತ್ಯಾಜ್ಯ ಪಟ್ಟಿಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ (${m[2]})`
        : `कर्नाटक भर में ${m[1]} सामग्री लिस्टिंग दिखाई जा रही हैं (${m[2]})`;
    }
    if ((m = trimmed.match(/^Authentication successful!\s+Welcome,\s+(.+)\.$/i))) {
      return lang === "kn"
        ? `ದೃಢೀಕರಣ ಯಶಸ್ವಿ! ಸ್ವಾಗತ, ${m[1]}.`
        : `प्रमाणीकरण सफल! स्वागत है, ${m[1]}।`;
    }
    if ((m = trimmed.match(/^Support ticket\s+([^\s]+)\s+submitted!$/i))) {
      return lang === "kn"
        ? `ಸಹಾಯ ಟಿಕೆಟ್ ${m[1]} ಸಲ್ಲಿಸಲಾಗಿದೆ!`
        : `सहायता टिकट ${m[1]} सबमिट किया गया!`;
    }
    if ((m = trimmed.match(/^Quality Assessment Complete:\s+Grade\s+([ABC])\s+\((\d+)\/100\)!$/i))) {
      return lang === "kn"
        ? `ಗುಣಮಟ್ಟ ಮೌಲ್ಯಮಾಪನ ಪೂರ್ಣ: ಗ್ರೇಡ್ ${m[1]} (${m[2]}/100)!`
        : `गुणवत्ता मूल्यांकन पूर्ण: ग्रेड ${m[1]} (${m[2]}/100)!`;
    }
    if ((m = trimmed.match(/^Customer GPS:\s+(.+)$/i))) {
      return lang === "kn" ? `ಗ್ರಾಹಕರ ಜಿಪಿಎಸ್: ${m[1]}` : `ग्राहक जीपीएस: ${m[1]}`;
    }
    if ((m = trimmed.match(/^Customer Location:\s+(.+)$/i))) {
      return lang === "kn" ? `ಗ್ರಾಹಕರ ಸ್ಥಳ: ${m[1]}` : `ग्राहक स्थान: ${m[1]}`;
    }
    return enText;
  }

  function translateText(raw, targetLang) {
    const lang = targetLang || getLang();
    if (!raw || typeof raw !== "string") return raw;
    const normalized = raw.replace(/\s+/g, " ").trim();
    if (!normalized) return raw;
    let baseEn = REVERSE_TO_EN.get(normalized) || normalized;
    if (baseEn === normalized) {
      const dm = normalized.match(/^([0-9.]+)\s+(?:ಕಿ\.ಮೀ ದೂರ|किमी दूर)$/);
      if (dm) baseEn = `${dm[1]} km away`;
      const sm = normalized.match(/^(?:ಸಹಾಯ ಟಿಕೆಟ್|सहायता टिकट)\s+([^\s]+)\s+(?:ಸಲ್ಲಿಸಲಾಗಿದೆ!|सबमिट किया गया!)$/);
      if (sm) baseEn = `Support ticket ${sm[1]} submitted!`;
    }
    if (lang === "en") return baseEn;
    return translateDynamic(baseEn, lang);
  }

  let isApplying = false;
  let observer = null;

  function applyLanguage(lang) {
    const targetLang = DICTS[lang] ? lang : "en";
    if (!document.body || isApplying) return;
    isApplying = true;
    try {
      document.documentElement.lang = targetLang;
      if (document.title) {
        if (!document.documentElement.dataset.i18nOrigTitle) {
          document.documentElement.dataset.i18nOrigTitle = document.title;
        }
        const origDocTitle = document.documentElement.dataset.i18nOrigTitle;
        document.title = targetLang === "en" ? origDocTitle : translateDynamic(origDocTitle, targetLang);
      }

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "TEXTAREA") {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest("#agriBotMessages")) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);

      for (const textNode of nodes) {
        if (textNode._i18nOrig === undefined) {
          textNode._i18nOrig = textNode.nodeValue;
        }
        const origRaw = textNode._i18nOrig;
        const origTrim = origRaw.replace(/\s+/g, " ").trim();
        if (!origTrim) continue;

        if (targetLang === "en") {
          textNode.nodeValue = origRaw;
        } else {
          const translated = translateDynamic(origTrim, targetLang);
          if (translated !== origTrim) {
            const lead = origRaw.match(/^\s*/)?.[0] || "";
            const trail = origRaw.match(/\s*$/)?.[0] || "";
            textNode.nodeValue = `${lead}${translated}${trail}`;
          }
        }
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach(el => {
        if (!el.dataset.i18nOrigPlaceholder) {
          el.dataset.i18nOrigPlaceholder = el.getAttribute("placeholder") || "";
        }
        const origPh = el.dataset.i18nOrigPlaceholder;
        el.setAttribute("placeholder", targetLang === "en" ? origPh : translateDynamic(origPh, targetLang));
      });

      const globalSel = document.getElementById("globalLangSelect");
      if (globalSel && globalSel.value !== targetLang) {
        globalSel.value = targetLang;
      }
    } finally {
      isApplying = false;
    }
  }

  function setLang(lang) {
    const next = DICTS[lang] ? lang : "en";
    localStorage.setItem(STORAGE_KEY, next);
    applyLanguage(next);
  }

  function initObserver() {
    if (!document.body || observer) return;
    let rafId = null;
    observer = new MutationObserver(() => {
      if (isApplying || getLang() === "en") return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        applyLanguage(getLang());
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.AgriCycleI18n = {
    getLang,
    setLang,
    applyLanguage,
    translateText,
    dicts: DICTS,
  };
  window.translateAgriCycleMessage = (msg) => translateText(msg, getLang());

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      initObserver();
      if (getLang() !== "en") applyLanguage(getLang());
    });
  } else {
    initObserver();
    if (getLang() !== "en") applyLanguage(getLang());
  }
})();
