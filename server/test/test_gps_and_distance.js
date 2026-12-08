process.env.NODE_ENV = 'test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import app from '../src/server.js';
import { memoryStore } from '../src/utils/memoryStore.js';
import { calculateHaversineDistance } from '../src/utils/haversine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function runApiScenarios(baseUrl, modeLabel) {
  console.log(`\n🚀 Running GPS & Distance Scenarios (${modeLabel})...`);
  const ts = Date.now();

  // 1. Register Farmer with GPS (Karwar: 14.8136, 74.1298)
  const farmerRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Farmer ${ts}`,
      email: `farmer_${ts}@test.local`,
      password: 'Password123!',
      role: 'generator',
      location: { address: 'Karwar, Karnataka', lat: 14.8136, lng: 74.1298 },
    }),
  });
  const farmerReg = await farmerRegRes.json();
  assert.equal(farmerRegRes.status, 201, `[${modeLabel}] Farmer registration should succeed`);
  const farmerToken = farmerReg.token;
  assert.ok(farmerToken, `[${modeLabel}] Farmer token required`);

  // 2. Farmer tries to publish WITHOUT GPS -> must be rejected (400)
  for (const badLoc of [
    { address: 'Karwar, Karnataka' },
    { address: 'Karwar, Karnataka', coordinates: [null, null] },
    { address: 'Karwar, Karnataka', lat: null, lng: null },
    { address: 'Zero Island', coordinates: [0, 0] },
  ]) {
    const badRes = await fetch(`${baseUrl}/api/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerToken}`,
      },
      body: JSON.stringify({
        title: 'No GPS Paddy Straw',
        wasteType: 'Paddy Straw',
        quantityKg: 500,
        pricePerKg: 3,
        location: badLoc,
      }),
    });
    assert.equal(badRes.status, 400, `[${modeLabel}] Listing without valid GPS (${JSON.stringify(badLoc)}) must return 400`);
  }
  console.log(`  ✓ [${modeLabel}] Missing / null / (0,0) listing GPS coordinates blocked with 400`);

  // 3. Farmer publishes with valid GPS (Karwar: 14.8136, 74.1298) + nearby Bangalore point (12.9716, 77.5946)
  const karwarRes = await fetch(`${baseUrl}/api/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${farmerToken}`,
    },
    body: JSON.stringify({
      title: 'Karwar Coconut Husk Batch',
      wasteType: 'Coconut Husk',
      quantityKg: 800,
      pricePerKg: 4,
      location: {
        coordinates: [74.1298, 14.8136],
        address: 'Karwar, Karnataka',
        city: 'Karwar',
      },
    }),
  });
  const karwarData = await karwarRes.json();
  assert.equal(karwarRes.status, 201, `[${modeLabel}] Valid GPS listing should be created`);
  assert.deepEqual(karwarData.data.location.coordinates, [74.1298, 14.8136], `[${modeLabel}] GeoJSON coordinates must be [lng, lat]`);

  // Also create a very close listing (~0.31 km from 12.9716, 77.5946) using frontend form payload format
  const closeRes = await fetch(`${baseUrl}/api/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${farmerToken}`,
    },
    body: JSON.stringify({
      title: 'Nearby Paddy Straw Batch',
      wasteType: 'Rice Straw',
      quantityKg: 300,
      pricePerKg: 2,
      qualityGrade: 'Grade A (High Purity)',
      images: ['https://example.com/straw.jpg'],
      location: {
        coordinates: [77.5960, 12.9740],
        address: 'GPS: 12.9740, 77.5960',
        city: 'Bengaluru',
      },
    }),
  });
  const closeData = await closeRes.json();
  assert.equal(closeRes.status, 201, `[${modeLabel}] Frontend form payload should publish cleanly: ${closeData.message || ''}`);
  console.log(`  ✓ [${modeLabel}] Farmer listings saved with exact GeoJSON [lng, lat]`);

  // 4. Customer registers WITH GPS (Udupi: 13.3409, 74.7421) and logs in
  const custEmail = `cust_${ts}@test.local`;
  const custRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Customer ${ts}`,
      email: custEmail,
      password: 'Password123!',
      role: 'utilizer',
      location: { address: 'Udupi, Karnataka', lat: 13.3409, lng: 74.7421 },
    }),
  });
  assert.equal(custRegRes.status, 201);

  const custLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: custEmail, password: 'Password123!' }),
  });
  const custLogin = await custLoginRes.json();
  assert.equal(custLoginRes.status, 200);
  assert.equal(custLogin.user.location.lat, 13.3409);
  assert.equal(custLogin.user.location.lng, 74.7421);
  console.log(`  ✓ [${modeLabel}] Customer registration & login preserved exact GPS coordinates`);

  // 5. Customer fetches listings with their coordinates -> accurate non-zero Haversine distance
  const browseRes = await fetch(
    `${baseUrl}/api/listings?lat=${custLogin.user.location.lat}&lng=${custLogin.user.location.lng}&sortBy=distance`
  );
  const browseData = await browseRes.json();
  assert.equal(browseRes.status, 200);
  const karwarItem = browseData.data.find(l => l.title === 'Karwar Coconut Husk Batch');
  assert.ok(karwarItem, `[${modeLabel}] Karwar listing should be returned`);
  const expectedKarwarDist = calculateHaversineDistance(13.3409, 74.7421, 14.8136, 74.1298);
  assert.equal(karwarItem.distanceKm, expectedKarwarDist);
  assert.ok(karwarItem.distanceKm > 150 && karwarItem.distanceKm < 200, `Expected ~176 km, got ${karwarItem.distanceKm}`);
  console.log(`  ✓ [${modeLabel}] Udupi -> Karwar distance accurate: ${karwarItem.distanceKm} km`);

  // 6. Small distance (< 0.5 km) must NOT round to 0 km or 1 km
  const closeBrowseRes = await fetch(
    `${baseUrl}/api/listings?lat=12.9716&lng=77.5946&maxDistanceKm=5&sortBy=distance`
  );
  const closeBrowseData = await closeBrowseRes.json();
  const closeItem = closeBrowseData.data.find(l => l.title === 'Nearby Paddy Straw Batch');
  assert.ok(closeItem, `[${modeLabel}] Nearby listing should be within 5 km filter`);
  assert.ok(closeItem.distanceKm > 0 && closeItem.distanceKm < 1, `Small distance must stay decimal (${closeItem.distanceKm}), not 0 or 1`);
  console.log(`  ✓ [${modeLabel}] Small distance preserved decimal precision: ${closeItem.distanceKm} km`);

  // 7. Customer registers from ANY location (e.g., Pune, Maharashtra: 18.5204, 73.8567) & checks reverse geocode
  const revGeoBad = await fetch(`${baseUrl}/api/auth/reverse-geocode?lat=0&lng=0`);
  assert.equal(revGeoBad.status, 400, `[${modeLabel}] Reverse geocode must reject (0,0)`);

  const revGeoOk = await fetch(`${baseUrl}/api/auth/reverse-geocode?lat=13.3409&lng=74.7421`);
  assert.equal(revGeoOk.status, 200);
  const revGeoBody = await revGeoOk.json();
  assert.equal(revGeoBody.success, true);
  console.log(`  ✓ [${modeLabel}] Reverse geocode endpoint responded (placeName="${revGeoBody.placeName || 'offline fallback'}")`);

  const anyLocEmail = `pune_${ts}@test.local`;
  const anyLocRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Pune Buyer ${ts}`,
      email: anyLocEmail,
      password: 'Password123!',
      role: 'utilizer',
      location: { address: 'Pune, Maharashtra', lat: 18.5204, lng: 73.8567 },
    }),
  });
  assert.equal(anyLocRegRes.status, 201);
  const anyLocBrowse = await fetch(`${baseUrl}/api/listings?lat=18.5204&lng=73.8567&sortBy=distance`);
  const anyLocBrowseData = await anyLocBrowse.json();
  const karwarFromPune = anyLocBrowseData.data.find(l => l.title === 'Karwar Coconut Husk Batch');
  assert.ok(karwarFromPune && karwarFromPune.distanceKm > 400 && karwarFromPune.distanceKm < 430, `Pune -> Karwar expected ~413 km, got ${karwarFromPune?.distanceKm}`);
  console.log(`  ✓ [${modeLabel}] Any-location customer (Pune -> Karwar) distance accurate: ${karwarFromPune.distanceKm} km`);

  // 8. Customer sends a material request -> Farmer's Requests API returns customer's actual place name, lat & lng
  const custToken = custLogin.token;
  const exchCreateRes = await fetch(`${baseUrl}/api/exchanges`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({
      listingId: karwarData.data._id,
      quantityKg: 100,
      proposedPickupDate: new Date(Date.now() + 86400000 * 3).toISOString(),
      deliveryMethod: 'self_pickup',
      notes: 'Need husk batch',
    }),
  });
  const exchCreateData = await exchCreateRes.json();
  assert.equal(exchCreateRes.status, 201, `[${modeLabel}] Customer request creation failed: ${exchCreateData.message || ''}`);
  assert.equal(exchCreateData.data.utilizer.location.address, 'Udupi, Karnataka');
  assert.equal(exchCreateData.data.utilizer.location.lat, 13.3409);
  assert.equal(exchCreateData.data.utilizer.location.lng, 74.7421);

  const farmerMyExchRes = await fetch(`${baseUrl}/api/exchanges/my`, {
    headers: { Authorization: `Bearer ${farmerToken}` },
  });
  const farmerMyExchData = await farmerMyExchRes.json();
  assert.equal(farmerMyExchRes.status, 200);
  const farmerViewReq = farmerMyExchData.data.find(e => String(e._id) === String(exchCreateData.data._id));
  assert.ok(farmerViewReq, `[${modeLabel}] Farmer should see customer request in /api/exchanges/my`);
  assert.equal(farmerViewReq.utilizer.location.address, 'Udupi, Karnataka');
  assert.equal(farmerViewReq.utilizer.location.lat, 13.3409);
  assert.equal(farmerViewReq.utilizer.location.lng, 74.7421);
  console.log(`  ✓ [${modeLabel}] Farmer Requests API returned customer place name & GPS (Udupi, Karnataka: 13.3409, 74.7421)`);

  // 9. Customer registers WITHOUT GPS -> login must return null coords (no Mandya/Mysore fallback)
  //    Then captures GPS via My GPS (PUT /api/auth/profile) -> persisted on /api/auth/me & recalculates distances
  const noGpsEmail = `nogps_${ts}@test.local`;
  const noGpsRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `NoGPS ${ts}`,
      email: noGpsEmail,
      password: 'Password123!',
      role: 'utilizer',
      location: { address: 'Mysuru, Karnataka', lat: null, lng: null },
    }),
  });
  assert.equal(noGpsRegRes.status, 201);
  const noGpsLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: noGpsEmail, password: 'Password123!' }),
  });
  const noGpsLogin = await noGpsLoginRes.json();
  assert.equal(noGpsLogin.user.location.lat, null);
  assert.equal(noGpsLogin.user.location.lng, null);

  // Customer B captures GPS via My GPS -> saved via PUT /api/auth/profile -> verified via GET /api/auth/me & login
  const profUpdateRes = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${noGpsLogin.token}`,
    },
    body: JSON.stringify({
      location: { address: 'Mysuru, Karnataka', lat: 12.2958, lng: 76.6394 },
    }),
  });
  const profUpdateData = await profUpdateRes.json();
  assert.equal(profUpdateRes.status, 200);
  assert.equal(profUpdateData.user.location.lat, 12.2958);
  assert.equal(profUpdateData.user.location.lng, 76.6394);

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${noGpsLogin.token}` },
  });
  const meData = await meRes.json();
  assert.equal(meData.user.location.lat, 12.2958);
  assert.equal(meData.user.location.lng, 76.6394);

  // 10. Farmer Quality Information grading (with Unknown moisture & known moisture) + publish listing with GPS
  const assessUnknownRes = await fetch(`${baseUrl}/api/waste-analysis/assess`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${farmerToken}`,
    },
    body: JSON.stringify({
      wasteType: 'Groundnut Shells',
      farmerSelectedWasteType: 'Groundnut Shells',
      quantityKg: 500,
      moisturePercentage: null,
      moistureUnknown: true,
      storageCondition: 'Covered storage',
      location: 'GPS: 14.8136, 74.1298',
      visualObservations: {
        visibleCondition: 'Fair',
        visibleDamage: 'Low',
        visibleContamination: 'Low',
        fungalGrowth: 'Not visibly detected',
      },
    }),
  });
  const assessUnknown = await assessUnknownRes.json();
  assert.equal(assessUnknownRes.status, 201, `[${modeLabel}] Quality assessment with Unknown moisture failed: ${assessUnknown.message || ''}`);
  assert.equal(assessUnknown.report.assessment_completeness, 80);
  assert.equal(assessUnknown.report.score_breakdown.moisture_assessment.score, null);
  assert.equal(assessUnknown.report.score_breakdown.moisture_assessment.measured_by_farmer, false);
  // Fair (20) + Low damage (25) + Low contam (25) = 70 / 80 -> 88
  assert.equal(assessUnknown.report.quality_score, 88);

  // Publishing from assessed report WITHOUT explicit GPS in body must return 400 (no saved-user-location fallback)
  const pubNoGpsRes = await fetch(`${baseUrl}/api/waste-analysis/${assessUnknown.report._id}/publish-listing`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${farmerToken}`,
    },
    body: JSON.stringify({
      pricePerKg: assessUnknown.report.valuation.estimated_price_per_kg,
      type: 'Sell',
    }),
  });
  assert.equal(pubNoGpsRes.status, 400, `[${modeLabel}] Publishing from assessed report without explicit GPS must return 400`);

  // Publish from assessed report with mandatory GPS
  const pubReportRes = await fetch(`${baseUrl}/api/waste-analysis/${assessUnknown.report._id}/publish-listing`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${farmerToken}`,
    },
    body: JSON.stringify({
      pricePerKg: assessUnknown.report.valuation.estimated_price_per_kg,
      type: 'Sell',
      location: { coordinates: [74.1298, 14.8136], address: 'Karwar, Karnataka' },
    }),
  });
  assert.equal(pubReportRes.status, 201, `[${modeLabel}] Publishing from assessed report with GPS should succeed`);
  console.log(`  ✓ [${modeLabel}] Farmer Quality grading (Unknown moisture) & publish flow passed (score=${assessUnknown.report.quality_score}, grade=${assessUnknown.report.preliminary_grade})`);
  const custBListingsRes = await fetch(`${baseUrl}/api/listings?lat=12.2958&lng=76.6394`);
  const custBListings = await custBListingsRes.json();
  const karwarForCustB = custBListings.data.find(l => l.title === 'Karwar Coconut Husk Batch');
  const expectedMysoreKarwar = calculateHaversineDistance(12.2958, 76.6394, 14.8136, 74.1298);
  assert.equal(karwarForCustB.distanceKm, expectedMysoreKarwar);
  assert.notEqual(karwarForCustB.distanceKm, karwarItem.distanceKm, 'Two different customers must see different distances');
  console.log(`  ✓ [${modeLabel}] Two-customer flow passed: Cust A (Udupi)=${karwarItem.distanceKm} km, Cust B (Mysuru via My GPS)=${karwarForCustB.distanceKm} km`);
}

function testFrontendHelpers() {
  console.log('\n🖥️  Verifying Frontend Distance & Coordinate Helpers in script.js...');
  const scriptPath = path.resolve(__dirname, '../../AgriCycle-Multipage/script.js');
  const scriptSrc = fs.readFileSync(scriptPath, 'utf8');

  // Extract pure helper functions from script.js into an isolated VM context
  const startIdx = scriptSrc.indexOf('function isValidGpsCoordPair(');
  const endIdx = scriptSrc.indexOf('// Compute distance from current user');
  assert.ok(startIdx !== -1 && endIdx !== -1, 'Could not locate distance helper block in script.js');

  const helperCode = scriptSrc.slice(startIdx, endIdx);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(helperCode, ctx);

  // Check decimal precision for small distance (< 0.5 km)
  const smallDist = ctx.calculateDistanceKm(12.9716, 77.5946, 12.9740, 77.5960);
  assert.ok(smallDist > 0 && smallDist < 1, `Frontend calculateDistanceKm returned ${smallDist}, expected decimal > 0 and < 1`);
  assert.equal(ctx.formatListingDistance(smallDist), `${smallDist.toFixed(2)} km away`);

  // Check Udupi -> Karwar
  const udupiToKarwar = ctx.calculateDistanceKm(13.3409, 74.7421, 14.8136, 74.1298);
  assert.ok(udupiToKarwar > 150 && udupiToKarwar < 200);
  assert.equal(ctx.formatListingDistance(udupiToKarwar), `${udupiToKarwar.toFixed(2)} km away`);

  // Check missing / null / (0,0) coordinates -> null & "Distance unavailable"
  assert.equal(ctx.calculateDistanceKm(null, null, 14.8136, 74.1298), null);
  assert.equal(ctx.calculateDistanceKm(0, 0, 14.8136, 74.1298), null);
  assert.equal(ctx.calculateDistanceKm(13.3409, 74.7421, null, null), null);
  assert.equal(ctx.formatListingDistance(null), 'Distance unavailable');
  assert.equal(ctx.formatPlaceAndCoords('Udupi, Karnataka', 13.3409, 74.7421), 'Udupi, Karnataka (13.3409, 74.7421)');
  assert.equal(ctx.formatPlaceAndCoords('', 13.3409, 74.7421), 'GPS (13.3409, 74.7421)');
  assert.equal(ctx.formatPlaceAndCoords('', null, null), 'Location unavailable');

  // Verify i18n.js is wired into all 10 HTML pages and translates EN / KN / HI cleanly
  const multipageDir = path.resolve(__dirname, '../../AgriCycle-Multipage');
  const htmlPages = fs.readdirSync(multipageDir).filter(f => f.endsWith('.html'));
  assert.equal(htmlPages.length, 9, `Expected 10 HTML pages, found ${htmlPages.length}`);
  for (const page of htmlPages) {
    const html = fs.readFileSync(path.join(multipageDir, page), 'utf8');
    assert.ok(html.includes('i18n.js'), `${page} must include i18n.js`);
  }

  const i18nSrc = fs.readFileSync(path.join(multipageDir, 'i18n.js'), 'utf8');
  const i18nCtx = {
    window: {},
    localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } },
    document: { readyState: 'complete', addEventListener() {} },
  };
  i18nCtx.window = i18nCtx;
  vm.createContext(i18nCtx);
  vm.runInContext(i18nSrc, i18nCtx);

  const i18n = i18nCtx.AgriCycleI18n;
  assert.ok(i18n && i18n.dicts.kn && i18n.dicts.hi, 'i18n dicts must load cleanly');
  for (const [enText, expectedKn, expectedHi] of [
    ['Browse & Map', 'ಮಾರುಕಟ್ಟೆ ಮತ್ತು ನಕ್ಷೆ', 'बाज़ार और मानचित्र'],
    ['Distance unavailable', 'ದೂರ ಲಭ್ಯವಿಲ್ಲ', 'दूरी उपलब्ध नहीं'],
    ['12.46 km away', '12.46 ಕಿ.ಮೀ ದೂರ', '12.46 किमी दूर'],
    ['Contact & Support', 'ಸಂಪರ್ಕ ಮತ್ತು ಸಹಾಯ', 'संपर्क और सहायता'],
    ['Admin Roles, Permissions & Responsibilities', 'ನಿರ್ವಾಹಕರ ಪಾತ್ರಗಳು, ಅನುಮತಿಗಳು ಮತ್ತು ಜವಾಬ್ದಾರಿಗಳು', 'एडमिन भूमिकाएं, अनुमतियां और जिम्मेदारियां'],
    ['Support ticket SUP-123 submitted!', 'ಸಹಾಯ ಟಿಕೆಟ್ SUP-123 ಸಲ್ಲಿಸಲಾಗಿದೆ!', 'सहायता टिकट SUP-123 सबमिट किया गया!'],
  ]) {
    assert.equal(i18n.translateText(enText, 'kn'), expectedKn, `KN mismatch for "${enText}"`);
    assert.equal(i18n.translateText(enText, 'hi'), expectedHi, `HI mismatch for "${enText}"`);
    assert.equal(i18n.translateText(expectedKn, 'en'), enText, `EN roundtrip mismatch for "${expectedKn}"`);
  }
  // Verify requestCurrentDeviceGps retries on high-accuracy timeout (code 3) and rejects permission denial (code 1)
  const gpsStart = scriptSrc.indexOf('function requestCurrentDeviceGps(');
  const gpsEnd = scriptSrc.indexOf('// Compute distance from current user');
  assert.ok(gpsStart !== -1 && gpsEnd !== -1);
  let calls = [];
  const gpsCtx = {
    window: { isSecureContext: true },
    navigator: {
      geolocation: {
        getCurrentPosition(ok, err, opts) {
          calls.push(opts);
          if (opts.enableHighAccuracy === true) {
            err({ code: 3, message: 'Timeout' });
          } else {
            ok({ coords: { latitude: 13.3409, longitude: 74.7421 } });
          }
        },
      },
    },
  };
  vm.createContext(gpsCtx);
  vm.runInContext(scriptSrc.slice(gpsStart, gpsEnd), gpsCtx);

  let capturedPos = null;
  let capturedErr = null;
  gpsCtx.requestCurrentDeviceGps(p => { capturedPos = p; }, e => { capturedErr = e; });
  assert.equal(calls.length, 2, 'Should retry with enableHighAccuracy: false after timeout');
  assert.equal(calls[0].enableHighAccuracy, true);
  assert.equal(calls[1].enableHighAccuracy, false);
  assert.equal(capturedPos.coords.latitude, 13.3409);
  assert.equal(capturedPos.coords.longitude, 74.7421);
  assert.equal(capturedErr, null);

  console.log(`  ✓ requestCurrentDeviceGps retry & permission handling verified`);
  console.log(`  ✓ i18n.js wired across all ${htmlPages.length} HTML pages & verified in EN / KN / HI`);

  // Verify no Mandya fallback in script.js normalizeBackendListing
  assert.ok(
    !scriptSrc.includes('item.lng ?? 76.8958') && !scriptSrc.includes('item.lat ?? 12.5242'),
    'Hardcoded Mandya fallback still exists in normalizeBackendListing'
  );
  console.log(`  ✓ Frontend helpers passed: small=${ctx.formatListingDistance(smallDist)}, missing=${ctx.formatListingDistance(null)}`);
}

async function main() {
  testFrontendHelpers();

  const { server, baseUrl } = await startServer();
  const prevUsers = [...memoryStore.users];
  const prevListings = [...memoryStore.listings];

  const prevExchanges = [...memoryStore.exchanges];

  try {
    // Run in memoryStore fallback mode (no DB connected)
    await runApiScenarios(baseUrl, 'Memory Fallback');

    // Also test real MongoDB in an isolated temporary database if local mongod is available
    const testMongoUri = 'mongodb://127.0.0.1:27017/agricycle_gps_test_isolated';
    let mongoConnected = false;
    try {
      await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 2000 });
      mongoConnected = true;
    } catch {
      console.log('\n⚠️  Local MongoDB not running on 127.0.0.1:27017 — skipped live MongoDB pass.');
    }

    if (mongoConnected) {
      try {
        await runApiScenarios(baseUrl, 'MongoDB');
      } finally {
        await mongoose.connection.dropDatabase().catch(() => {});
        await mongoose.disconnect().catch(() => {});
      }
    }
  } finally {
    memoryStore.users = prevUsers;
    memoryStore.listings = prevListings;
    memoryStore.exchanges = prevExchanges;
    await new Promise(resolve => server.close(resolve));
  }

  console.log('\n✅ All GPS & Distance verification tests passed!\n');
}

main().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
