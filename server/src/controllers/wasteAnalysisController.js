import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WasteAnalysis, ReferencePrice, Listing, User } from '../models/index.js';
import { isDBConnected } from '../config/db.js';
import { memoryStore, persistMemoryStore } from '../utils/memoryStore.js';
import { analyzeWasteImageWithGemini } from '../utils/visionAnalyzer.js';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');

function inferMimeFromName(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

/**
 * Resolves uploaded image bytes (multipart file, base64 data URI, or local/HTTP path)
 * so both Node and the Python AI microservice analyze the actual image content.
 */
async function resolveImagePayload(req) {
  let imagePath = null;
  let imageUrl = null;
  let filename = 'crop_residue.jpg';
  let imageBuffer = null;
  let mimeType = 'image/jpeg';

  if (req.file) {
    imagePath = req.file.path;
    filename = req.file.filename || 'crop_residue.jpg';
    imageUrl = `/uploads/${filename}`;
    mimeType = req.file.mimetype || 'image/jpeg';
    try {
      imageBuffer = fs.readFileSync(req.file.path);
    } catch (_) {}
    return { imagePath, imageUrl, filename, imageBuffer, mimeType };
  }

  const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
  if (rawBase64) {
    const match = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    const b64Payload = match ? match[2] : rawBase64;
    mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
    const ext = mimeType.includes('png') ? '.png' : mimeType.includes('webp') ? '.webp' : '.jpg';
    filename = `upload-${Date.now()}${ext}`;
    imageBuffer = Buffer.from(b64Payload, 'base64');
    if (imageBuffer.length > 0) {
      imagePath = rawBase64.slice(0, 64);
      imageUrl = '/uploads/' + filename;
      return { imagePath, imageUrl, filename, imageBuffer, mimeType };
    }
  }

  if (req.body?.imagePath || req.body?.imageUrl) {
    imagePath = String(req.body.imagePath || req.body.imageUrl).trim();
    imageUrl = String(req.body.imageUrl || req.body.imagePath).trim();
    filename = path.basename(imagePath.split('?')[0]) || 'crop_residue.jpg';
    mimeType = inferMimeFromName(filename);

    const localUploadCandidate = path.join(UPLOADS_DIR, filename);
    if (imagePath.startsWith('/uploads/') && fs.existsSync(localUploadCandidate)) {
      try {
        imageBuffer = fs.readFileSync(localUploadCandidate);
        imagePath = localUploadCandidate;
      } catch (_) {}
    } else if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
      try {
        const remoteResp = await fetch(imagePath, { signal: AbortSignal.timeout(8000) });
        if (remoteResp.ok) {
          const arrBuf = await remoteResp.arrayBuffer();
          imageBuffer = Buffer.from(arrBuf);
          mimeType = remoteResp.headers.get('content-type') || mimeType;
        }
      } catch (_) {}
    } else if (fs.existsSync(imagePath)) {
      try {
        imageBuffer = fs.readFileSync(imagePath);
      } catch (_) {}
    }
    return { imagePath, imageUrl, filename, imageBuffer, mimeType };
  }

  return { imagePath: null, imageUrl: null, filename, imageBuffer: null, mimeType };
}

function formatFrontendVisionData(aiAnalysis) {
  const obs = aiAnalysis.visual_observations || {};
  const qual = aiAnalysis.visual_quality || {};
  return {
    verified: aiAnalysis.verified !== undefined
      ? Boolean(aiAnalysis.verified)
      : aiAnalysis.waste_type !== 'Non-Agricultural / Invalid Image',
    wasteType: aiAnalysis.waste_type || 'Rice Straw',
    confidence: Number(aiAnalysis.identification_confidence ?? 0.90),
    visualObservations: {
      colour: obs.colour || 'Natural',
      visibleCondition: obs.visible_condition || 'Good',
      visibleDamage: obs.visible_damage || 'Low',
      visibleContamination: obs.visible_contamination || 'Low',
      visibleDeterioration: obs.visible_deterioration || 'Not detected',
      fungalGrowth: obs.fungal_growth || 'Not visibly detected',
    },
    visualQuality: {
      preliminaryGrade: qual.preliminary_grade || 'A',
      description: qual.description || 'Visual assessment completed.',
      confidence: Number(qual.confidence ?? 0.90),
    },
    warnings: Array.isArray(aiAnalysis.warnings) ? aiAnalysis.warnings : [],
    recommendedNextSteps: Array.isArray(aiAnalysis.recommended_next_steps) ? aiAnalysis.recommended_next_steps : [],
    topCandidates: Array.isArray(aiAnalysis.top_candidates) ? aiAnalysis.top_candidates : [],
    modelUsed: aiAnalysis.analysis_source || 'AI Service',
  };
}

/**
 * @desc    Upload & analyze agricultural waste image via CNN/SigLIP / Gemini Vision engine
 * @route   POST /api/waste-analysis/analyze-image
 * @access  Public / Authenticated
 */
export const analyzeWasteImage = async (req, res) => {
  try {
    const { imagePath, imageUrl, filename, imageBuffer, mimeType } = await resolveImagePayload(req);

    if (!imagePath && (!imageBuffer || imageBuffer.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Please upload an image file or provide an imageUrl / imagePath / imageBase64.',
      });
    }

    let aiAnalysis = null;

    try {
      let aiResponse;
      if (imageBuffer && imageBuffer.length > 0) {
        const form = new FormData();
        form.append('file', new Blob([imageBuffer], { type: mimeType || 'image/jpeg' }), filename);
        aiResponse = await fetch(`${AI_SERVICE_URL}/api/ai/analyze-waste`, {
          method: 'POST',
          body: form,
          signal: AbortSignal.timeout(25000),
        });
      } else {
        aiResponse = await fetch(
          `${AI_SERVICE_URL}/api/ai/analyze-waste?image_path=${encodeURIComponent(imagePath)}`,
          {
            method: 'POST',
            signal: AbortSignal.timeout(20000),
          }
        );
      }

      if (aiResponse.ok) {
        aiAnalysis = await aiResponse.json();
      }
    } catch (err) {
      console.warn('AI microservice analyze-waste offline or timed out, checking direct Gemini Vision fallback:', err.message);
    }

    // Direct Gemini Vision fallback when Python ai-service is offline (e.g., Render deployment)
    if (!aiAnalysis && imageBuffer && imageBuffer.length > 0) {
      aiAnalysis = await analyzeWasteImageWithGemini({ imageBuffer, mimeType, filename });
    }

    // Baseline fallback only when both Python microservice and Gemini Vision are unavailable
    if (!aiAnalysis) {
      aiAnalysis = {
        success: true,
        verified: true,
        waste_type: 'Rice Straw',
        identification_confidence: 0.92,
        visual_observations: {
          colour: 'Golden yellow',
          visible_condition: 'Good',
          visible_damage: 'Low',
          visible_contamination: 'Low',
          visible_deterioration: 'Not detected',
          fungal_growth: 'Not visibly detected',
        },
        visual_quality: {
          preliminary_grade: 'A',
          description: 'Material has clean golden hue and no noticeable rot.',
          confidence: 0.90,
        },
        warnings: ['AI microservice offline: evaluated with built-in fallback engine. Verify category manually.'],
        recommended_next_steps: ['Confirm detected category', 'Provide physical moisture percentage if known', 'Specify storage conditions'],
        analysis_source: 'Built-in_Fallback_Engine',
      };
    }

    return res.status(200).json({
      success: true,
      imageUrl: imageUrl || `/uploads/${filename}`,
      imagePath: imagePath || `/uploads/${filename}`,
      analysis: aiAnalysis,
      data: formatFrontendVisionData(aiAnalysis),
    });
  } catch (error) {
    console.error('Error in analyzeWasteImage:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error analyzing agricultural waste image',
    });
  }
};

/**
 * @desc    Submit farmer quality details and compute deterministic grade, score & pricing
 * @route   POST /api/waste-analysis/assess
 * @access  Private (Registered Farmer / User)
 */
export const assessAndSaveReport = async (req, res) => {
  try {
    const {
      imageUrl,
      wasteType,
      wasteCategory,
      farmerSelectedWasteType,
      visualObservations,
      quantityKg,
      moisturePercentage,
      moistureUnknown,
      storageCondition,
      harvestDate,
      location,
      additionalDescription,
      notes,
      isDried,
    } = req.body;

    const finalImageUrl = imageUrl || '/uploads/default-waste.jpg';

    const effectiveWasteType = (farmerSelectedWasteType || wasteType || wasteCategory || 'Rice Straw').trim();
    const qty = Number(quantityKg);
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid residue quantity (kg) greater than 0',
      });
    }

    const isMoistUnknown =
      Boolean(moistureUnknown) ||
      moisturePercentage === undefined ||
      moisturePercentage === null ||
      moisturePercentage === '';
    const moist = isMoistUnknown ? null : Number(moisturePercentage);
    if (moist !== null && (!Number.isFinite(moist) || moist < 0 || moist > 100)) {
      return res.status(400).json({
        success: false,
        message: 'Moisture percentage must be between 0 and 100',
      });
    }

    const rawObs = visualObservations || {};
    const normalizedVisualObs = {
      colour: rawObs.colour || rawObs.color || 'Golden yellow',
      visible_condition: rawObs.visible_condition || rawObs.visibleCondition || 'Good',
      visible_damage: rawObs.visible_damage || rawObs.visibleDamage || 'Low',
      visible_contamination: rawObs.visible_contamination || rawObs.visibleContamination || 'Low',
      visible_deterioration: rawObs.visible_deterioration || rawObs.visibleDeterioration || 'Not detected',
      fungal_growth: rawObs.fungal_growth || rawObs.fungalGrowth || 'Not visibly detected',
    };

    const farmerDetailsPayload = {
      quantity_kg: qty,
      moisture_percentage: moist,
      storage_condition: storageCondition || 'Covered storage',
      harvest_date: harvestDate || new Date().toISOString().split('T')[0],
      location: location || req.user?.location?.address || 'Location not specified',
      additional_description: additionalDescription || notes || '',
      is_dried: Boolean(isDried),
    };

    let assessmentResult = null;

    try {
      // Call Python Quality & Valuation Engines
      const aiResponse = await fetch(`${AI_SERVICE_URL}/api/ai/assess-quality`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          waste_type: effectiveWasteType,
          visual_observations: normalizedVisualObs,
          farmer_details: farmerDetailsPayload,
        }),
        signal: AbortSignal.timeout(4000),
      });

      if (aiResponse.ok) {
        assessmentResult = await aiResponse.json();
      }
    } catch (err) {
      console.warn('AI microservice assess-quality call failed, calculating with internal quality rules:', err.message);
    }

    // Built-in deterministic rule engine fallback if microservice is offline
    if (!assessmentResult) {
      const condLower = normalizedVisualObs.visible_condition.toLowerCase();
      const visualScore = condLower.includes('good') ? 30 : condLower.includes('fair') ? 20 : 10;

      const dmgLower = normalizedVisualObs.visible_damage.toLowerCase();
      const damageScore = dmgLower.includes('low') ? 25 : dmgLower.includes('medium') ? 15 : 5;

      const contamLower = normalizedVisualObs.visible_contamination.toLowerCase();
      const contamScore = contamLower.includes('low') ? 25 : contamLower.includes('medium') ? 15 : 0;

      const fungalLower = normalizedVisualObs.fungal_growth.toLowerCase();
      const fungalDetected = fungalLower.includes('detect') && !fungalLower.includes('not');

      let moistureScore = null;
      let completeness = 80;
      let score = 0;

      if (moist !== null) {
        completeness = 100;
        moistureScore = moist <= 15.0 ? 20 : (moist <= 22.0 ? 14 : 5);
        score = visualScore + damageScore + contamScore + moistureScore;
      } else {
        const availableSum = visualScore + damageScore + contamScore;
        score = Math.round((availableSum / 80) * 100);
      }

      let gradeCode = 'A';
      if (fungalDetected || contamLower.includes('high')) {
        gradeCode = 'C';
      } else if (score >= 80) {
        gradeCode = 'A';
      } else if (score >= 60) {
        gradeCode = 'B';
      } else {
        gradeCode = 'C';
      }

      const grade = gradeCode === 'A'
        ? 'Grade A (High Quality)'
        : gradeCode === 'B'
          ? 'Grade B (Medium Quality)'
          : 'Grade C (Low Quality)';
      const estPrice = gradeCode === 'A' ? 2.50 : gradeCode === 'B' ? 1.80 : 1.00;

      assessmentResult = {
        success: true,
        waste_type: effectiveWasteType,
        quality_grade: grade,
        grade_code: gradeCode,
        quality_score: score,
        assessment_completeness: completeness,
        score_breakdown: {
          visual_condition: { score: visualScore, max: 30, detail: normalizedVisualObs.visible_condition },
          damage_assessment: { score: damageScore, max: 25, detail: normalizedVisualObs.visible_damage },
          contamination_assessment: { score: contamScore, max: 25, detail: normalizedVisualObs.visible_contamination },
          moisture_assessment: {
            score: moistureScore,
            max: 20,
            detail: moist !== null ? `${moist}%` : 'Unknown / Not provided',
            measured_by_farmer: moist !== null,
          },
        },
        grading_rules_version: '1.0.0-provisional',
        recommendations: [
          {
            application: 'Mushroom Cultivation Substrate',
            suitability_explanation: 'Suitable cellulose structure for oyster and paddy straw mushroom mycelium.',
            processing_requirements: 'Steam pasteurization and spawning.',
            warnings: 'Keep storage covered and dry.',
            suitable: gradeCode !== 'C' && !fungalDetected,
          },
          {
            application: 'Industrial Bio-Pelletizing',
            suitability_explanation: 'High calorific biomass replacing thermal coal.',
            processing_requirements: 'Hammer-mill grinding and hydraulic pellet press.',
            warnings: 'Ensure moisture <14% before extrusion.',
            suitable: true,
          },
        ],
        valuation: {
          estimated_price_per_kg: estPrice,
          quantity_kg: qty,
          estimated_total_value: Number((estPrice * qty).toFixed(2)),
          currency: 'INR (₹)',
          pricing_basis: `Base ${effectiveWasteType} benchmark: ₹${estPrice.toFixed(2)}/kg (${grade})`,
          price_reliability_indicator: moist !== null ? 'High (All Parameters Verified)' : 'Medium (Moisture Unmeasured)',
          formula: 'Estimated Total Value = Estimated Price Per KG × Quantity',
        },
        disclaimer: 'Quality Grade and Valuation are calculated from verified available measurements.',
      };
    }

    const farmerId = req.user?._id || '6614a0000000000000000001';

    let savedReport = null;

    if (isDBConnected()) {
      try {
        savedReport = await WasteAnalysis.create({
          farmer: farmerId,
          image_url: finalImageUrl,
          detected_waste_type: effectiveWasteType,
          farmer_selected_waste_type: farmerSelectedWasteType || effectiveWasteType,
          identification_confidence: rawObs.confidence || 0.90,
          visual_observations: normalizedVisualObs,
          farmer_details: farmerDetailsPayload,
          preliminary_grade: assessmentResult.grade_code || 'A',
          final_grade: assessmentResult.quality_grade,
          quality_score: assessmentResult.quality_score,
          assessment_completeness: assessmentResult.assessment_completeness,
          score_breakdown: assessmentResult.score_breakdown,
          grading_rules_version: assessmentResult.grading_rules_version || '1.0.0-provisional',
          recommendations: assessmentResult.recommendations || [],
          valuation: assessmentResult.valuation,
          verified_by: 'AI_Gemini',
          status: 'assessed',
        });
      } catch (dbErr) {
        console.warn('MongoDB WasteAnalysis.create failed, saving to memory store:', dbErr.message);
      }
    }

    if (!savedReport) {
      savedReport = {
        _id: 'wa_' + Date.now(),
        farmer: farmerId,
        image_url: finalImageUrl,
        detected_waste_type: effectiveWasteType,
        farmer_selected_waste_type: farmerSelectedWasteType || effectiveWasteType,
        identification_confidence: 0.92,
        visual_observations: normalizedVisualObs,
        farmer_details: farmerDetailsPayload,
        preliminary_grade: assessmentResult.grade_code || 'A',
        final_grade: assessmentResult.quality_grade,
        quality_score: assessmentResult.quality_score,
        assessment_completeness: assessmentResult.assessment_completeness,
        score_breakdown: assessmentResult.score_breakdown,
        grading_rules_version: assessmentResult.grading_rules_version || '1.0.0-provisional',
        recommendations: assessmentResult.recommendations || [],
        valuation: assessmentResult.valuation,
        verified_by: 'AI_Gemini',
        status: 'assessed',
        createdAt: new Date().toISOString(),
      };
      memoryStore.analyses.unshift(savedReport);
      persistMemoryStore();
    }

    return res.status(201).json({
      success: true,
      message: 'Quality assessment completed and report saved successfully',
      report: savedReport,
      assessment: assessmentResult,
    });
  } catch (error) {
    console.error('Error in assessAndSaveReport:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error processing quality assessment report',
    });
  }
};

/**
 * @desc    Get logged-in farmer's saved assessment reports
 * @route   GET /api/waste-analysis/my
 * @access  Private
 */
export const getMyAnalyses = async (req, res) => {
  try {
    const farmerId = req.user._id.toString();

    if (isDBConnected()) {
      try {
        const analyses = await WasteAnalysis.find({ farmer: req.user._id })
          .populate('listing', 'title status pricePerKg')
          .sort({ createdAt: -1 });

        return res.status(200).json({
          success: true,
          count: analyses.length,
          data: analyses,
        });
      } catch (dbErr) {
        console.warn('DB getMyAnalyses failed, using memory store:', dbErr.message);
      }
    }

    const userAnalyses = memoryStore.analyses.filter(
      (a) => String(a.farmer) === farmerId || String(a.farmer?._id) === farmerId
    );

    return res.status(200).json({
      success: true,
      count: userAnalyses.length,
      data: userAnalyses,
    });
  } catch (error) {
    console.error('Error in getMyAnalyses:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving user waste analyses',
    });
  }
};

/**
 * @desc    Get single waste analysis report by ID
 * @route   GET /api/waste-analysis/:id
 * @access  Private
 */
export const getAnalysisById = async (req, res) => {
  try {
    const { id } = req.params;

    if (isDBConnected()) {
      try {
        const analysis = await WasteAnalysis.findById(id).populate('farmer', 'name phone organization email');
        if (analysis) {
          // Verify authorization
          if (analysis.farmer._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Not authorized to view this analysis report' });
          }
          return res.status(200).json({ success: true, data: analysis });
        }
      } catch (dbErr) {
        console.warn('DB getAnalysisById failed, checking memory store:', dbErr.message);
      }
    }

    const analysis = memoryStore.analyses.find((a) => String(a._id) === String(id));
    if (!analysis) {
      return res.status(404).json({ success: false, message: 'Waste analysis report not found' });
    }

    if (String(analysis.farmer) !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to view this analysis report' });
    }

    return res.status(200).json({ success: true, data: analysis });
  } catch (error) {
    console.error('Error in getAnalysisById:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error retrieving analysis report',
    });
  }
};

/**
 * @desc    Publish a verified marketplace listing directly from a completed analysis report
 * @route   POST /api/waste-analysis/:id/publish-listing
 * @access  Private (Report owner or Admin)
 */
export const publishListingFromAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    let analysis = null;

    if (isDBConnected()) {
      try {
        analysis = await WasteAnalysis.findById(id);
      } catch (dbErr) {
        console.warn('DB lookup failed, checking memory store:', dbErr.message);
      }
    }

    if (!analysis) {
      analysis = memoryStore.analyses.find((a) => String(a._id) === String(id));
    }

    if (!analysis) {
      return res.status(404).json({ success: false, message: 'Analysis report not found' });
    }

    if (String(analysis.farmer) !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to publish listing for this report' });
    }

    const title = `${analysis.detected_waste_type} (Verified ${analysis.preliminary_grade || 'Grade A'}) Batch`;
    const pricePerKg = analysis.valuation?.estimated_price_per_kg || 2.0;
    const qty = analysis.farmer_details?.quantity_kg || 100;
    const reqLoc = req.body?.location || {};
    const locationStr = reqLoc.address || analysis.farmer_details?.location || req.user.location?.address || '';

    let coords = null;
    if (Array.isArray(reqLoc.coordinates) && reqLoc.coordinates.length === 2) {
      coords = [Number(reqLoc.coordinates[0]), Number(reqLoc.coordinates[1])];
    } else if (reqLoc.lat !== undefined && reqLoc.lat !== null && reqLoc.lng !== undefined && reqLoc.lng !== null) {
      coords = [Number(reqLoc.lng), Number(reqLoc.lat)];
    }

    if (
      !coords ||
      !Number.isFinite(coords[0]) ||
      !Number.isFinite(coords[1]) ||
      coords[1] < -90 || coords[1] > 90 ||
      coords[0] < -180 || coords[0] > 180 ||
      (coords[0] === 0 && coords[1] === 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid GPS coordinates are required to publish a listing',
      });
    }

    const rawFinalGrade = String(analysis.final_grade || '');
    const normalizedListingGrade = rawFinalGrade.includes('Grade A')
      ? 'Grade A (High)'
      : rawFinalGrade.includes('Grade B')
        ? 'Grade B (Medium)'
        : rawFinalGrade.includes('Grade C')
          ? 'Grade C (Low)'
          : 'Pending Assessment';

    let listing = null;

    if (isDBConnected()) {
      try {
        listing = await Listing.create({
          generator: req.user._id,
          title,
          wasteType: analysis.detected_waste_type,
          description: analysis.farmer_details?.additional_description || `AI-Verified ${analysis.final_grade} agricultural residue batch. Quality score: ${analysis.quality_score}/100.`,
          quantityKg: qty,
          availableQuantityKg: qty,
          pricePerKg,
          images: [{ url: analysis.image_url }],
          qualityGrade: normalizedListingGrade,
          moisturePercentage: analysis.farmer_details?.moisture_percentage || null,
          isVerified: true,
          verificationDetails: {
            verifiedAt: new Date(),
            confidenceScore: analysis.identification_confidence || 0.90,
            verifiedBy: 'AI_CNN',
          },
          location: {
            type: 'Point',
            coordinates: coords,
            address: locationStr || 'GPS Verified Location',
            city: reqLoc.city || req.user.location?.city || '',
            state: reqLoc.state || req.user.location?.state || 'Karnataka',
          },
          status: 'available',
        });

        analysis.listing = listing._id;
        analysis.status = 'published';
        await analysis.save();
      } catch (dbErr) {
        console.warn('DB listing publish failed, saving to memory store:', dbErr.message);
      }
    }

    if (!listing) {
      listing = {
        _id: 'lst_' + Date.now(),
        generator: {
          _id: req.user._id,
          name: req.user.name,
          phone: req.user.phone,
        },
        title,
        wasteType: analysis.detected_waste_type,
        description: analysis.farmer_details?.additional_description || `AI-Verified ${analysis.final_grade} agricultural residue batch. Quality score: ${analysis.quality_score}/100.`,
        quantityKg: qty,
        availableQuantityKg: qty,
        pricePerKg,
        isFree: pricePerKg === 0,
        images: [{ url: analysis.image_url }],
        qualityGrade: analysis.final_grade,
        moisturePercentage: analysis.farmer_details?.moisture_percentage || null,
        isVerified: true,
        verificationDetails: {
          verifiedAt: new Date().toISOString(),
          confidenceScore: analysis.identification_confidence || 0.90,
          verifiedBy: 'AI_CNN',
        },
        location: {
          type: 'Point',
          coordinates: coords,
          address: locationStr || 'GPS Verified Location',
          city: reqLoc.city || '',
          state: reqLoc.state || 'Karnataka',
        },
        status: 'available',
        createdAt: new Date().toISOString(),
      };
      memoryStore.listings.unshift(listing);
      analysis.listing = listing._id;
      analysis.status = 'published';
      persistMemoryStore();
    }

    return res.status(201).json({
      success: true,
      message: 'Verified agricultural waste listing published successfully to marketplace',
      listing,
      analysis,
    });
  } catch (error) {
    console.error('Error in publishListingFromAnalysis:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error publishing listing from analysis report',
    });
  }
};

/**
 * @desc    Get all analyses for administrator audit & review
 * @route   GET /api/waste-analysis/admin/all
 * @access  Private (Admin only)
 */
export const getAllAnalysesForAdmin = async (req, res) => {
  try {
    if (isDBConnected()) {
      try {
        const list = await WasteAnalysis.find()
          .populate('farmer', 'name phone email organization')
          .sort({ createdAt: -1 });

        return res.status(200).json({ success: true, count: list.length, data: list });
      } catch (dbErr) {
        console.warn('DB admin fetch failed, using memory store:', dbErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      count: memoryStore.analyses.length,
      data: memoryStore.analyses,
    });
  } catch (error) {
    console.error('Error in getAllAnalysesForAdmin:', error);
    return res.status(500).json({ success: false, message: 'Server error retrieving admin analyses' });
  }
};

/**
 * @desc    Admin review and override of analysis quality grade
 * @route   PUT /api/waste-analysis/admin/:id/review
 * @access  Private (Admin only)
 */
export const reviewAnalysisByAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { verifiedGrade, notes } = req.body;

    if (!verifiedGrade) {
      return res.status(400).json({ success: false, message: 'verifiedGrade is required' });
    }

    let analysis = null;

    if (isDBConnected()) {
      try {
        analysis = await WasteAnalysis.findById(id);
        if (analysis) {
          analysis.final_grade = verifiedGrade;
          analysis.verified_by = 'Admin';
          analysis.admin_review = {
            reviewed_by: req.user._id,
            verified_grade: verifiedGrade,
            notes: notes || '',
            reviewed_at: new Date(),
          };
          await analysis.save();
          return res.status(200).json({ success: true, message: 'Analysis reviewed by admin', data: analysis });
        }
      } catch (dbErr) {
        console.warn('DB admin review failed, updating memory store:', dbErr.message);
      }
    }

    analysis = memoryStore.analyses.find((a) => String(a._id) === String(id));
    if (!analysis) {
      return res.status(404).json({ success: false, message: 'Analysis not found' });
    }

    analysis.final_grade = verifiedGrade;
    analysis.verified_by = 'Admin';
    analysis.admin_review = {
      reviewed_by: req.user._id,
      verified_grade: verifiedGrade,
      notes: notes || '',
      reviewed_at: new Date().toISOString(),
    };
    persistMemoryStore();

    return res.status(200).json({ success: true, message: 'Analysis reviewed by admin', data: analysis });
  } catch (error) {
    console.error('Error in reviewAnalysisByAdmin:', error);
    return res.status(500).json({ success: false, message: 'Server error reviewing analysis' });
  }
};

/**
 * @desc    Get reference pricing catalog
 * @route   GET /api/waste-analysis/pricing
 * @access  Public
 */
export const getReferencePricing = async (req, res) => {
  try {
    try {
      const response = await fetch(`${AI_SERVICE_URL}/api/ai/pricing-references`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        const data = await response.json();
        return res.status(200).json(data);
      }
    } catch (err) {}

    return res.status(200).json({
      success: true,
      currency: 'INR (₹)',
      unit: 'per kg',
      catalog: memoryStore.referencePrices,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error retrieving pricing catalog' });
  }
};

/**
 * @desc    Update reference price (Admin only)
 * @route   PUT /api/waste-analysis/pricing
 * @access  Private (Admin only)
 */
export const updateReferencePricing = async (req, res) => {
  try {
    const { category, grade, price } = req.body;
    if (!category || !grade || price === undefined) {
      return res.status(400).json({ success: false, message: 'category, grade, and price are required' });
    }

    try {
      const response = await fetch(`${AI_SERVICE_URL}/api/ai/pricing-references`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, grade, price: Number(price) }),
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const data = await response.json();
        return res.status(200).json(data);
      }
    } catch (err) {}

    // Update in memory store
    const item = memoryStore.referencePrices.find((p) => p.waste_category.toLowerCase() === category.toLowerCase());
    if (item) {
      const gKey = `grade_${grade.toLowerCase()}_price`;
      item[gKey] = Number(price);
      persistMemoryStore();
    }

    return res.status(200).json({
      success: true,
      message: `Updated reference price for ${category} Grade ${grade} to ₹${price}/kg`,
      catalog: memoryStore.referencePrices,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating reference pricing' });
  }
};
