/**
 * Automated Test Suite for AgriCycle Backend
 * Tests:
 * 1. Health check & Express route registration
 * 2. Haversine geospatial proximity & coordinate validation (Member 2 - Shreya)
 * 3. Multi-criteria matching & ranking algorithm (Member 2 - Shreya)
 * 4. Image upload validation & Multer configuration (Member 4 - Samarth)
 * 5. AI integration & agricultural advisory engine (Member 4 - Samarth)
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// Set test environment
process.env.NODE_ENV = 'test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import application and modules
import app from '../src/server.js';
import { getJwtSecret } from '../src/config/auth.js';
import { isDBConnected } from '../src/config/db.js';
import { memoryStore } from '../src/utils/memoryStore.js';
import { isEmailConfigured, getHttpsEmailProvider, deliverEmail } from '../src/utils/emailService.js';
import { analyzeWasteImageWithGemini, parseGeminiVisionJson, normalizeVisionCategory } from '../src/utils/visionAnalyzer.js';
import { calculateHaversineDistance, isValidCoordinates, extractCoordinates, formatDistance } from '../src/utils/haversine.js';
import {
  calcDistanceScore,
  calcPriceScore,
  calcQuantityScore,
  calcQualityScore,
  calcFreshnessScore,
  computeMatchScore,
  rankListings,
} from '../src/utils/matchingAlgorithm.js';

let passed = 0;
let failed = 0;

function it(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

async function itAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

/**
 * Ephemeral HTTP dispatcher for Express
 * Runs complete end-to-end route tests over real Node HTTP (compatible with Node 18-24+).
 */
function dispatch(appInstance, { method = 'GET', url = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(appInstance);
    server.listen(0, '127.0.0.1', async () => {
      try {
        const { port } = server.address();
        const payload = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined;
        const reqHeaders = {
          ...(payload ? { 'content-type': 'application/json' } : {}),
          ...headers,
        };
        const response = await fetch(`http://127.0.0.1:${port}${url}`, {
          method,
          headers: reqHeaders,
          body: method === 'GET' || method === 'HEAD' ? undefined : payload,
        });
        const raw = await response.text();
        const resHeaders = {};
        response.headers.forEach((v, k) => {
          resHeaders[k.toLowerCase()] = v;
        });
        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          data = undefined;
        }
        server.close(() => {
          resolve(data !== undefined ? { status: response.status, data, headers: resHeaders } : { status: response.status, raw, headers: resHeaders });
        });
      } catch (err) {
        server.close(() => reject(err));
      }
    });
    server.on('error', reject);
  });
}

console.log('\n=============================================');
console.log('🧪 Running AgriCycle Test Suite');
console.log('=============================================\n');

// ── 1. Geospatial & Haversine Distance Tests ──
console.log('📐 [1/5] Testing Haversine Proximity & Coordinate Validation:');

it('should correctly calculate distance between Bangalore and Mangalore (~300-360 km)', () => {
  const dist = calculateHaversineDistance(12.9716, 77.5946, 12.9141, 74.856);
  assert.ok(dist >= 290 && dist <= 360, `Distance was ${dist} km, expected ~300-360 km`);
});

it('should return 0 km for identical coordinates', () => {
  const dist = calculateHaversineDistance(13.0827, 80.2707, 13.0827, 80.2707);
  assert.equal(dist, 0);
});

it('should validate geographical coordinates within bounds and handle numeric strings', () => {
  assert.equal(isValidCoordinates(12.9716, 77.5946), true);
  assert.equal(isValidCoordinates('12.9716', '77.5946'), true);
  assert.equal(isValidCoordinates(91, 77.5946), false);
  assert.equal(isValidCoordinates(-91, 77.5946), false);
  assert.equal(isValidCoordinates(12.9716, 185), false);
  assert.equal(isValidCoordinates('invalid', 77.5946), false);
  assert.equal(isValidCoordinates(null, 77.5946), false);
  assert.equal(isValidCoordinates(undefined, undefined), false);
});

it('should correctly extract coordinates from both GeoJSON and object formats', () => {
  const geoJson = { type: 'Point', coordinates: [77.5946, 12.9716] };
  const obj = { lat: 12.9716, lng: 77.5946 };
  assert.deepEqual(extractCoordinates(geoJson), { lat: 12.9716, lng: 77.5946 });
  assert.deepEqual(extractCoordinates(obj), { lat: 12.9716, lng: 77.5946 });
  assert.equal(extractCoordinates(null), null);
  assert.equal(extractCoordinates({ address: 'Karnataka' }), null);
  assert.equal(extractCoordinates({ coordinates: [null, null] }), null);
  assert.equal(extractCoordinates({ coordinates: ['', ''] }), null);
  assert.equal(extractCoordinates({ lat: null, lng: null }), null);
  assert.equal(extractCoordinates({ lat: '', lng: '' }), null);
});

it('should show Distance unavailable instead of 0 m for missing or invalid distances', () => {
  assert.equal(formatDistance(null), 'Distance unavailable');
  assert.equal(formatDistance(undefined), 'Distance unavailable');
  assert.equal(formatDistance(''), 'Distance unavailable');
  assert.equal(formatDistance(NaN), 'Distance unavailable');
  assert.equal(formatDistance(-5), 'Distance unavailable');
  assert.equal(formatDistance(0.45), '450 m');
  assert.equal(formatDistance(12.34), '12.3 km');
});

it('should throw when Haversine receives null or empty string coordinates instead of returning 0', () => {
  assert.throws(() => calculateHaversineDistance(null, null, 12.97, 77.59));
  assert.throws(() => calculateHaversineDistance('', '', '', ''));
});

// ── 2. Matching Algorithm Tests ──
console.log('\n🎯 [2/5] Testing Multi-Criteria Matching Algorithm:');

it('should score distance using exponential decay: 0 km -> 1.0, closer is higher', () => {
  assert.equal(calcDistanceScore(0, 50), 1.0);
  const score50 = calcDistanceScore(50, 50);
  const score100 = calcDistanceScore(100, 50);
  assert.ok(score50 > score100, 'Closer distance must produce higher score');
  assert.ok(score50 > 0.35 && score50 < 0.40, '50km decay should be approx 1/e (~0.37)');
});

it('should score prices appropriately (cheaper = higher score)', () => {
  assert.equal(calcPriceScore(0), 1.0);
  const scoreLow = calcPriceScore(5, 20);
  const scoreHigh = calcPriceScore(15, 20);
  assert.ok(scoreLow > scoreHigh, 'Lower price should have higher score');
});

it('should map quality grades according to standard hierarchy', () => {
  assert.equal(calcQualityScore('Grade A (High)'), 1.0);
  assert.equal(calcQualityScore('Grade B (Medium)'), 0.7);
  assert.equal(calcQualityScore('Grade C (Low)'), 0.4);
  assert.equal(calcQualityScore('Pending Assessment'), 0.2);
});

it('should compute composite match score and rank listings accurately', () => {
  const userPref = {
    lat: 12.9716,
    lng: 77.5946,
    neededKg: 1000,
    maxPricePerKg: 5,
    preferredWasteType: 'Paddy Straw',
  };

  const listings = [
    {
      _id: '1',
      title: 'Distant Straw',
      wasteType: 'Paddy Straw',
      pricePerKg: 2,
      availableQuantityKg: 1000,
      qualityGrade: 'Grade A (High)',
      location: { coordinates: [75.0, 13.0] },
      createdAt: new Date(),
    },
    {
      _id: '2',
      title: 'Nearby Straw',
      wasteType: 'Paddy Straw',
      pricePerKg: 2,
      availableQuantityKg: 1000,
      qualityGrade: 'Grade A (High)',
      location: { coordinates: [77.594, 12.971] },
      createdAt: new Date(),
    },
  ];

  const ranked = rankListings(listings, userPref);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0]._id, '2', 'Nearby listing must rank first');
  assert.ok(ranked[0].matchScore > ranked[1].matchScore);
});

it('should safely handle listings with missing fields without returning NaN', () => {
  const edgeListings = [
    { _id: 'edge1', title: 'Bare listing' },
    { _id: 'edge2', title: 'Listing with invalid date', createdAt: 'not-a-date', pricePerKg: null },
    { _id: 'edge3', title: 'Listing with object location', location: { lat: 12.97, lng: 77.59 } }
  ];
  const ranked = rankListings(edgeListings, { lat: 12.97, lng: 77.59 });
  assert.equal(ranked.length, 3);
  for (const item of ranked) {
    assert.equal(isNaN(item.matchScore), false, `Score for ${item._id} must not be NaN`);
    assert.ok(item.matchScore >= 0 && item.matchScore <= 1, 'Score must be between 0 and 1');
  }
});

// ── 3. Image Upload Middleware Tests ──
console.log('\n📸 [3/5] Testing Image Upload & Validation Infrastructure:');

it('should have uploads directory created on the filesystem', () => {
  const uploadDir = path.join(__dirname, '../uploads');
  assert.ok(fs.existsSync(uploadDir), 'Uploads directory must exist');
});

it('should ensure gitkeep file exists in uploads directory', () => {
  const gitkeepPath = path.join(__dirname, '../uploads/.gitkeep');
  assert.ok(fs.existsSync(gitkeepPath), '.gitkeep must be present');
});

// ── 4. Express Routes & Health Endpoint Tests ──
console.log('\n🌐 [4/5] Testing Express App & Health Endpoints:');

await itAsync('should return 200 OK from /api/health', async () => {
  const res = await dispatch(app, {
    url: '/api/health',
    method: 'GET',
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'ok');
  assert.equal(res.data.service, 'AgriCycle Backend API');
});

await itAsync('should return 200 OK from /api/ai/health', async () => {
  const res = await dispatch(app, {
    url: '/api/ai/health',
    method: 'GET',
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.success, true);
});

await itAsync('should reject empty message at /api/ai/chat with 400', async () => {
  const res = await dispatch(app, {
    url: '/api/ai/chat',
    method: 'POST',
    body: { message: '   ' },
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.success, false);
});

await itAsync('should handle /api/ai/chat cleanly (live advisory when configured or configuration_required fallback)', async () => {
  const res = await dispatch(app, {
    url: '/api/ai/chat',
    method: 'POST',
    body: { message: 'What can I do with surplus paddy straw?' },
  });
  assert.equal(res.status, 200);
  if (res.data.success) {
    assert.ok(res.data.reply.length > 20);
  } else {
    assert.equal(res.data.code, 'MISSING_API_KEY');
    assert.ok(res.data.reply.length > 20);
  }
});

await itAsync('should reject missing or empty coordinates at /api/match/recommendations with 400', async () => {
  const res = await dispatch(app, {
    url: '/api/match/recommendations',
    method: 'GET',
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.success, false);

  const emptyRes = await dispatch(app, {
    url: '/api/match/recommendations?lat=&lng=',
    method: 'GET',
  });
  assert.equal(emptyRes.status, 400);
  assert.equal(emptyRes.data.success, false);
});

await itAsync('should calculate non-zero distances and rank nearest-first in recommendations', async () => {
  const res = await dispatch(app, {
    url: '/api/match/recommendations?lat=12.2958&lng=76.6394&maxDistanceKm=500',
    method: 'GET',
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.success, true);
  assert.ok(res.data.data.length > 0);
  // Customer in Mysore (12.2958, 76.6394) should not get 0 km for Mandya/Udupi/Belagavi listings
  for (const item of res.data.data) {
    assert.ok(item.distanceKm > 0, `Expected > 0 km for ${item.title}, got ${item.distanceKm}`);
  }
});

await itAsync('should return 404 JSON for unknown routes', async () => {
  const res = await dispatch(app, {
    url: '/api/unknown-endpoint-xyz',
    method: 'GET',
  });
  assert.equal(res.status, 404);
  assert.equal(res.data.success, false);
});

// ── 5. AI Service Specification Verification ──
console.log('\n🤖 [5/6] Testing AI Microservice Specification:');

it('should verify that AI service main.py, gemini_vision.py, and quality engines exist', () => {
  const mainPy = path.join(__dirname, '../../ai-service/main.py');
  const geminiPy = path.join(__dirname, '../../ai-service/gemini_vision.py');
  const qualityPy = path.join(__dirname, '../../ai-service/quality_engine.py');
  const pricingPy = path.join(__dirname, '../../ai-service/pricing_engine.py');
  const recsPy = path.join(__dirname, '../../ai-service/recommendation_engine.py');
  assert.ok(fs.existsSync(mainPy), 'ai-service/main.py must exist');
  assert.ok(fs.existsSync(geminiPy), 'ai-service/gemini_vision.py must exist');
  assert.ok(fs.existsSync(qualityPy), 'ai-service/quality_engine.py must exist');
  assert.ok(fs.existsSync(pricingPy), 'ai-service/pricing_engine.py must exist');
  assert.ok(fs.existsSync(recsPy), 'ai-service/recommendation_engine.py must exist');
});

// ── 6. Waste Quality Assessment & Pricing API ──
console.log('\n🌾 [6/6] Testing Waste Quality Assessment & Pricing API Endpoints:');

await itAsync('should return reference pricing catalog from /api/waste-analysis/pricing/catalog', async () => {
  const res = await dispatch(app, {
    url: '/api/waste-analysis/pricing/catalog',
    method: 'GET',
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.success, true);
  assert.ok(res.data.catalog, 'catalog must be returned');
});

await itAsync('should reject analyze-image when no file or imagePath is provided', async () => {
  const res = await dispatch(app, {
    url: '/api/waste-analysis/analyze-image',
    method: 'POST',
    body: {},
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.success, false);
});

// ── 7. Security, Auth, CORS, Permissions & Key Marketplace Flows ──
console.log('\n🔐 [7/7] Testing Security Hardening, Permissions & Core Flows:');

it('should require a strong JWT_SECRET in production and allow fallback in test/dev', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);

    process.env.JWT_SECRET = 'agricycle_default_secret_dev';
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);

    process.env.JWT_SECRET = 'a_very_strong_production_secret_key_2026';
    assert.equal(getJwtSecret(), 'a_very_strong_production_secret_key_2026');
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});

await itAsync('should block public admin registration and allow farmer/buyer registration + login', async () => {
  const adminReg = await dispatch(app, {
    url: '/api/auth/register',
    method: 'POST',
    body: {
      name: 'Rogue Admin',
      email: `rogue_${Date.now()}@example.com`,
      password: 'password123',
      role: 'admin',
    },
  });
  assert.equal(adminReg.status, 403);
  assert.equal(adminReg.data.success, false);

  const farmerEmail = `farmer_${Date.now()}@example.com`;
  const farmerReg = await dispatch(app, {
    url: '/api/auth/register',
    method: 'POST',
    body: {
      name: 'Test Farmer',
      email: farmerEmail,
      password: 'password123',
      role: 'generator',
    },
  });
  assert.equal(farmerReg.status, 201);
  assert.equal(farmerReg.data.success, true);
  assert.equal(farmerReg.data.user.role, 'generator');
  assert.ok(farmerReg.data.token);

  const badLogin = await dispatch(app, {
    url: '/api/auth/login',
    method: 'POST',
    body: { email: farmerEmail, password: 'wrongpassword' },
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await dispatch(app, {
    url: '/api/auth/login',
    method: 'POST',
    body: { email: farmerEmail, password: 'password123' },
  });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.data.token);
});

await itAsync('should enforce role permissions on listings, exchanges, and admin routes while handling offline MongoDB', async () => {
  // Confirm MongoDB outage fallback operates without throwing
  assert.equal(isDBConnected(), false);
  assert.ok(Array.isArray(memoryStore.listings) && memoryStore.listings.length > 0);

  const farmerEmail = `flow_farmer_${Date.now()}@example.com`;
  const buyerEmail = `flow_buyer_${Date.now()}@example.com`;

  const farmerReg = await dispatch(app, {
    url: '/api/auth/register',
    method: 'POST',
    body: { name: 'Flow Farmer', email: farmerEmail, password: 'password123', role: 'generator' },
  });
  const buyerReg = await dispatch(app, {
    url: '/api/auth/register',
    method: 'POST',
    body: { name: 'Flow Buyer', email: buyerEmail, password: 'password123', role: 'utilizer' },
  });
  const farmerToken = farmerReg.data.token;
  const buyerToken = buyerReg.data.token;

  // Unauthenticated listing creation -> 401
  const unauthListing = await dispatch(app, {
    url: '/api/listings',
    method: 'POST',
    body: { title: 'Unauth Straw', wasteType: 'Paddy Straw', quantityKg: 100 },
  });
  assert.equal(unauthListing.status, 401);

  // Buyer attempting listing creation -> 403
  const buyerListing = await dispatch(app, {
    url: '/api/listings',
    method: 'POST',
    headers: { authorization: `Bearer ${buyerToken}` },
    body: { title: 'Buyer Straw', wasteType: 'Paddy Straw', quantityKg: 100 },
  });
  assert.equal(buyerListing.status, 403);

  // Farmer creating listing -> 201
  const createdListing = await dispatch(app, {
    url: '/api/listings',
    method: 'POST',
    headers: { authorization: `Bearer ${farmerToken}` },
    body: {
      title: 'Test Paddy Batch',
      wasteType: 'Paddy Straw',
      quantityKg: 200,
      pricePerKg: 2,
      location: { address: 'Mandya', state: 'Karnataka', lat: 12.52, lng: 76.89 },
    },
  });
  assert.equal(createdListing.status, 201);
  const listingId = createdListing.data.data._id;

  // Buyer requesting exchange -> 201
  const createdEx = await dispatch(app, {
    url: '/api/exchanges',
    method: 'POST',
    headers: { authorization: `Bearer ${buyerToken}` },
    body: { listingId, quantityKg: 50, deliveryMethod: 'self_pickup' },
  });
  assert.equal(createdEx.status, 201);
  const exchangeId = createdEx.data.data._id;

  // Farmer advances exchange to completed
  for (const nextStatus of ['accepted', 'in_transit', 'completed']) {
    const stepRes = await dispatch(app, {
      url: `/api/exchanges/${exchangeId}/status`,
      method: 'PATCH',
      headers: { authorization: `Bearer ${farmerToken}` },
      body: { status: nextStatus },
    });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.data.data.status, nextStatus);
  }

  // Non-admin denied /api/admin/overview
  const nonAdminOverview = await dispatch(app, {
    url: '/api/admin/overview',
    method: 'GET',
    headers: { authorization: `Bearer ${farmerToken}` },
  });
  assert.equal(nonAdminOverview.status, 403);

  // Impact summary reflects completed exchanges and marks estimate metadata
  const impactRes = await dispatch(app, {
    url: '/api/exchanges/impact-summary',
    method: 'GET',
  });
  assert.equal(impactRes.status, 200);
  assert.equal(impactRes.data.data.isEstimate, true);
  assert.equal(impactRes.data.data.calculationBasis, 'completed_exchanges_only');
});

await itAsync('should enforce CORS allowlist in production mode', async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevOrigins = process.env.ALLOWED_ORIGINS;
  process.env.NODE_ENV = 'production';
  process.env.ALLOWED_ORIGINS = 'https://agricycle.example.com';

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const allowedRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: { Origin: 'https://agricycle.example.com' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'https://agricycle.example.com');

    const blockedRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: { Origin: 'https://evil-site.example.org' },
    });
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
  } finally {
    await new Promise(resolve => server.close(resolve));
    process.env.NODE_ENV = prevEnv;
    if (prevOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevOrigins;
  }
});

await itAsync('should classify residues and reject non-agricultural images via direct Gemini Vision helper', async () => {
  assert.equal(normalizeVisionCategory('Coconut coir husk'), 'Coconut Husk');
  assert.equal(normalizeVisionCategory('Non-Agricultural / Invalid Image'), 'Non-Agricultural / Invalid Image');

  const sampleImg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

  // Without API key, returns null cleanly so existing fallback stays intact
  const noKeyRes = await analyzeWasteImageWithGemini({
    imageBuffer: sampleImg,
    mimeType: 'image/jpeg',
    filename: 'test.jpg',
    apiKey: '',
  });
  assert.equal(noKeyRes, null);

  // Mock Gemini Vision returning Coconut Husk
  const validMockFetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              verified: true,
              waste_type: 'Coconut Husk',
              identification_confidence: 0.93,
              visual_observations: { colour: 'Brown fibrous husk', visible_condition: 'Good' },
              visual_quality: { preliminary_grade: 'A', description: 'Clean dry coconut husks.', confidence: 0.91 },
              warnings: [],
              recommended_next_steps: ['Confirm physical moisture %'],
            }),
          }],
        },
      }],
    }),
  });

  const validRes = await analyzeWasteImageWithGemini({
    imageBuffer: sampleImg,
    mimeType: 'image/jpeg',
    filename: 'coconut.jpg',
    apiKey: 'AIzaSyFakeTestKey123456',
    fetchFn: validMockFetch,
  });
  assert.equal(validRes.verified, true);
  assert.equal(validRes.waste_type, 'Coconut Husk');
  assert.equal(validRes.visual_quality.preliminary_grade, 'A');
  assert.ok(validRes.analysis_source.startsWith('Gemini_Vision_Direct'));

  // Mock Gemini Vision rejecting non-agricultural object (e.g. car/bottle)
  const rejectParsed = parseGeminiVisionJson(
    '```json\n{"verified":false,"waste_type":"Non-Agricultural / Invalid Image","identification_confidence":0.95,"warnings":["Detected a plastic water bottle, not crop residue."]}\n```',
    'gemini-3-flash-preview'
  );
  assert.equal(rejectParsed.verified, false);
  assert.equal(rejectParsed.waste_type, 'Non-Agricultural / Invalid Image');
  assert.equal(rejectParsed.visual_quality.preliminary_grade, 'C');
  assert.match(rejectParsed.warnings[0], /plastic water bottle/i);
});

await itAsync('should deliver email via HTTPS webhook fallback and surface provider errors', async () => {
  const prevKeys = ['EMAIL_USER', 'EMAIL_PASS', 'BREVO_API_KEY', 'RESEND_API_KEY', 'EMAIL_WEBHOOK_URL', 'EMAIL_WEBHOOK_SECRET'];
  const backup = Object.fromEntries(prevKeys.map(k => [k, process.env[k]]));
  let capturedPayload = null;
  let shouldFail = false;

  const mockWebhook = http.createServer((req, res) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      capturedPayload = JSON.parse(raw || '{}');
      res.setHeader('Content-Type', 'application/json');
      if (shouldFail) {
        res.statusCode = 502;
        res.end(JSON.stringify({ ok: false, error: 'Mock webhook rejected' }));
      } else {
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, messageId: 'mock-msg-1' }));
      }
    });
  });

  await new Promise(resolve => mockWebhook.listen(0, '127.0.0.1', resolve));
  const { port } = mockWebhook.address();

  try {
    prevKeys.forEach(k => delete process.env[k]);
    assert.equal(isEmailConfigured(), false);
    assert.equal(getHttpsEmailProvider(), null);

    process.env.EMAIL_WEBHOOK_URL = `http://127.0.0.1:${port}/send`;
    process.env.EMAIL_WEBHOOK_SECRET = 'test-secret';
    assert.equal(isEmailConfigured(), true);
    assert.equal(getHttpsEmailProvider(), 'webhook');

    const okRes = await deliverEmail({
      to: 'farmer@example.com',
      subject: 'Test Code',
      text: 'Code: 123456',
      html: '<p>Code: 123456</p>',
      label: 'Test email',
    });
    assert.equal(okRes.success, true);
    assert.equal(okRes.delivered, true);
    assert.equal(okRes.provider, 'webhook');
    assert.equal(capturedPayload.to, 'farmer@example.com');
    assert.equal(capturedPayload.secret, 'test-secret');

    shouldFail = true;
    const errRes = await deliverEmail({
      to: 'farmer@example.com',
      subject: 'Test Code',
      text: 'Code: 123456',
      html: '<p>Code: 123456</p>',
      label: 'Test email',
    });
    assert.equal(errRes.success, false);
    assert.equal(errRes.delivered, false);
    assert.equal(errRes.configured, true);
    assert.equal(errRes.error, 'Mock webhook rejected');
  } finally {
    await new Promise(resolve => mockWebhook.close(resolve));
    prevKeys.forEach(k => {
      if (backup[k] === undefined) delete process.env[k];
      else process.env[k] = backup[k];
    });
  }
});

// ── Summary ──
console.log('\n=============================================');
console.log(`📊 Test Results: ${passed} passed, ${failed} failed`);
console.log('=============================================\n');

if (failed > 0) {
  process.exitCode = 1;
} else {
  console.log('🎉 All test suites passed successfully!\n');
  process.exitCode = 0;
}
try {
  const mongoose = (await import('mongoose')).default;
  await mongoose.disconnect();
} catch (_) {}
