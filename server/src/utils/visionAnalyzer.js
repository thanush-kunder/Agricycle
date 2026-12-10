/**
 * Direct Gemini Vision analyzer for AgriCycle Node.js backend.
 * Provides accurate agricultural residue classification and non-agricultural
 * rejection when the optional Python FastAPI ai-service is offline (e.g. Render).
 */

export const INVALID_IMAGE_CATEGORY = 'Non-Agricultural / Invalid Image';

export const SUPPORTED_VISION_CATEGORIES = [
  'Rice Straw',
  'Rice Husk',
  'Wheat Straw',
  'Sugarcane Bagasse',
  'Coconut Husk',
  'Groundnut Shells',
  'Corn Stalks',
  'Banana Waste',
  'Areca Leaf',
  'Cotton Stalk',
  'Other Agricultural Residues',
];

const CATEGORY_ALIASES = {
  'paddy straw': 'Rice Straw',
  'rice straw': 'Rice Straw',
  'rice husk': 'Rice Husk',
  'rice hull': 'Rice Husk',
  'paddy husk': 'Rice Husk',
  'wheat straw': 'Wheat Straw',
  'sugarcane bagasse': 'Sugarcane Bagasse',
  'bagasse': 'Sugarcane Bagasse',
  'coconut husk': 'Coconut Husk',
  'coconut shell': 'Coconut Husk',
  'coir': 'Coconut Husk',
  'groundnut shell': 'Groundnut Shells',
  'peanut shell': 'Groundnut Shells',
  'groundnut husk': 'Groundnut Shells',
  'corn stalk': 'Corn Stalks',
  'corn stover': 'Corn Stalks',
  'maize stalk': 'Corn Stalks',
  'banana waste': 'Banana Waste',
  'banana residue': 'Banana Waste',
  'banana pseudostem': 'Banana Waste',
  'areca leaf': 'Areca Leaf',
  'areca palm': 'Areca Leaf',
  'cotton stalk': 'Cotton Stalk',
  'cotton biomass': 'Cotton Stalk',
};

const NON_AGRICULTURAL_TERMS = [
  'non-agricultural',
  'non agricultural',
  'not agricultural',
  'not crop residue',
  'invalid image',
  'unrelated',
  'not biomass',
];

export function hasValidGeminiVisionKey(overrideKey) {
  const key = String(overrideKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  return Boolean(
    key &&
    key.length >= 10 &&
    !key.includes('your_gemini_api_key') &&
    !key.includes('your_api_key') &&
    key !== 'undefined'
  );
}

export function normalizeVisionCategory(detectedName) {
  const clean = String(detectedName || '').trim().toLowerCase();
  if (!clean) return 'Other Agricultural Residues';
  if (NON_AGRICULTURAL_TERMS.some(term => clean.includes(term))) {
    return INVALID_IMAGE_CATEGORY;
  }
  for (const [alias, official] of Object.entries(CATEGORY_ALIASES)) {
    if (clean.includes(alias)) return official;
  }
  for (const cat of SUPPORTED_VISION_CATEGORIES) {
    if (clean.includes(cat.toLowerCase())) return cat;
  }
  return 'Other Agricultural Residues';
}

function sanitizeImageMimeType(rawMime, filename = '') {
  const base = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(base)) {
    return base;
  }
  if (base === 'image/jpg') return 'image/jpeg';
  const lowerName = String(filename || '').toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function parseGeminiVisionJson(rawText, modelName = 'gemini') {
  let clean = String(rawText || '').trim();
  if (!clean) return null;

  if (clean.startsWith('```')) {
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  let parsed;
  try {
    parsed = JSON.parse(clean);
  } catch (_) {
    const jsonMatch = clean.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch (_) {
      return null;
    }
  }

  if (!parsed || typeof parsed !== 'object') return null;

  const normalizedType = normalizeVisionCategory(parsed.waste_type);
  const explicitlyRejected = parsed.verified === false || normalizedType === INVALID_IMAGE_CATEGORY;
  const finalType = explicitlyRejected ? INVALID_IMAGE_CATEGORY : normalizedType;

  const rawConf = Number(parsed.identification_confidence);
  const confidence = Number.isFinite(rawConf)
    ? Math.max(explicitlyRejected ? 0.0 : 0.5, Math.min(0.99, rawConf))
    : (explicitlyRejected ? 0.85 : 0.88);

  const obs = (parsed.visual_observations && typeof parsed.visual_observations === 'object')
    ? parsed.visual_observations
    : {};
  const qual = (parsed.visual_quality && typeof parsed.visual_quality === 'object')
    ? parsed.visual_quality
    : {};

  const gradeCandidate = String(qual.preliminary_grade || (explicitlyRejected ? 'C' : 'B')).trim().toUpperCase();
  const preliminaryGrade = ['A', 'B', 'C'].includes(gradeCandidate) ? gradeCandidate : (explicitlyRejected ? 'C' : 'B');

  const rawQualConf = Number(qual.confidence);
  const qualConfidence = Number.isFinite(rawQualConf)
    ? Math.max(0.4, Math.min(0.99, rawQualConf))
    : confidence;

  const warnings = Array.isArray(parsed.warnings)
    ? parsed.warnings.map(w => String(w || '').trim()).filter(Boolean)
    : [];

  if (explicitlyRejected && warnings.length === 0) {
    warnings.push(
      'Non-agricultural or unrelated object detected. Please upload a clear photograph of genuine crop residue.'
    );
  }

  const nextSteps = Array.isArray(parsed.recommended_next_steps) && parsed.recommended_next_steps.length > 0
    ? parsed.recommended_next_steps.map(s => String(s || '').trim()).filter(Boolean)
    : explicitlyRejected
      ? ['Upload a clear photograph of genuine agricultural crop residue (e.g., straw, husk, bagasse, shells, or stalks).']
      : ['Confirm detected crop category', 'Provide physical moisture percentage if known', 'Specify storage conditions (covered/open)'];

  return {
    success: true,
    verified: !explicitlyRejected,
    waste_type: finalType,
    identification_confidence: confidence,
    visual_observations: {
      colour: String(obs.colour || (explicitlyRejected ? 'Not applicable' : 'Natural')),
      visible_condition: String(obs.visible_condition || (explicitlyRejected ? 'Poor' : 'Fair')),
      visible_damage: String(obs.visible_damage || (explicitlyRejected ? 'High' : 'Low')),
      visible_contamination: String(obs.visible_contamination || (explicitlyRejected ? 'Non-agricultural material / unrelated object' : 'Low')),
      visible_deterioration: String(obs.visible_deterioration || 'Not detected'),
      fungal_growth: String(obs.fungal_growth || 'Not visibly detected'),
    },
    visual_quality: {
      preliminary_grade: explicitlyRejected ? 'C' : preliminaryGrade,
      description: String(
        qual.description ||
        (explicitlyRejected
          ? warnings[0]
          : 'Visual assessment completed using Gemini Vision.')
      ),
      confidence: qualConfidence,
    },
    warnings,
    recommended_next_steps: nextSteps,
    analysis_source: `Gemini_Vision_Direct (${modelName})`,
  };
}

const VISION_PROMPT = `You are an expert agricultural biomass inspector and circular economy specialist for AgriCycle.
Analyze this agricultural waste/crop residue image carefully.

CRITICAL RULES:
1. First verify that this image genuinely depicts agricultural crop residue or post-harvest biomass (NOT random objects, people, selfies, animals, cars, buildings, cooked food dishes, plastic/metal/household trash, screenshots, documents, drawings, or solid colors).
2. If it is NOT genuine agricultural crop residue, set "verified": false, "waste_type": "${INVALID_IMAGE_CATEGORY}", "preliminary_grade": "C", and explain clearly why in "warnings".
3. Never guess or claim to measure internal moisture or chemical content from a photo alone — describe only visible surface physical characteristics.
4. Otherwise identify the crop residue accurately from these supported categories: ${SUPPORTED_VISION_CATEGORIES.join(', ')}. Do NOT default to Rice Straw unless it actually looks like rice/paddy straw.
5. Return ONLY a valid JSON object matching this exact schema (no markdown fences or extra text):
{
  "verified": true,
  "waste_type": "one of the supported categories or ${INVALID_IMAGE_CATEGORY}",
  "identification_confidence": 0.90,
  "visual_observations": {
    "colour": "short string describing visible color and hue",
    "visible_condition": "Good | Fair | Poor",
    "visible_damage": "Low | Moderate | High",
    "visible_contamination": "Low | Moderate (dust/soil) | High (foreign debris)",
    "visible_deterioration": "Not detected | Surface discoloration | Significant rotting",
    "fungal_growth": "Not visibly detected | Potential mould spots visible"
  },
  "visual_quality": {
    "preliminary_grade": "A | B | C",
    "description": "short 1-2 sentence visual quality explanation",
    "confidence": 0.90
  },
  "warnings": ["short warning if non-agricultural, mouldy, unclear, or contaminated"],
  "recommended_next_steps": ["action items for farmer to confirm moisture and storage"]
}`;

/**
 * Calls Google Gemini Vision directly over HTTPS from Node.js when the Python
 * AI microservice is offline (e.g., single-service Render deployment).
 */
export async function analyzeWasteImageWithGemini({
  imageBuffer,
  mimeType = 'image/jpeg',
  filename = 'crop_residue.jpg',
  apiKey = process.env.GEMINI_API_KEY,
  fetchFn = fetch,
} = {}) {
  if (!hasValidGeminiVisionKey(apiKey) || !imageBuffer || imageBuffer.length === 0) {
    return null;
  }

  const key = String(apiKey).trim();
  const safeMime = sanitizeImageMimeType(mimeType, filename);
  const base64Data = Buffer.from(imageBuffer).toString('base64');

  const candidateModels = [
    ...new Set([
      process.env.GEMINI_MODEL || 'gemini-3-flash-preview',
      'gemini-2.5-flash',
      'gemini-3-flash-preview',
      'gemini-2.0-flash',
      'gemini-1.5-flash',
    ].filter(Boolean)),
  ];

  const payload = {
    contents: [
      {
        parts: [
          { text: VISION_PROMPT },
          {
            inline_data: {
              mime_type: safeMime,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      topP: 0.8,
      responseMimeType: 'application/json',
    },
  };

  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const resp = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });

      if (resp.ok) {
        const resJson = await resp.json();
        const partText = resJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = parseGeminiVisionJson(partText, model);
        if (parsed) {
          return parsed;
        }
        console.warn(`[Vision] Gemini (${model}) returned unparseable vision output; trying next model.`);
        continue;
      }

      const errText = await resp.text().catch(() => '');
      if (resp.status === 400 && (errText.includes('API_KEY_INVALID') || errText.includes('API key not valid'))) {
        console.warn('[Vision] Invalid GEMINI_API_KEY configured.');
        return null;
      }
      if (resp.status === 401 || resp.status === 403) {
        console.warn(`[Vision] Gemini Vision authorization failed (${resp.status}).`);
        return null;
      }
      console.warn(`[Vision] Gemini (${model}) HTTP ${resp.status}: ${errText.slice(0, 160)}`);
    } catch (err) {
      console.warn(`[Vision] Gemini (${model}) request error: ${err.message}`);
    }
  }

  return null;
}
