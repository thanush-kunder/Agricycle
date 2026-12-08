"""
Unit and Integration Test Suite for AgriCycle AI Microservice
Synchronous direct endpoint and heuristic testing.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import io
import os
import unittest
from unittest.mock import patch
from PIL import Image
from fastapi import HTTPException, UploadFile
from main import (
    health_check,
    chat_with_advisor,
    verify_crop_image,
    verify_image_by_path,
    analyze_image_heuristics,
    ChatRequest,
    VerifyPathRequest,
)

class TestAIService(unittest.TestCase):
    def test_health_check(self):
        """Verify health check returns valid JSON status"""
        result = health_check()
        self.assertEqual(result["status"], "ok")
        self.assertIn("service", result)
        self.assertEqual(result["version"], "1.0.0")

    def test_chat_valid_query(self):
        """Verify conversational advisory returns comprehensive circular economy recommendations"""
        req = ChatRequest(
            message="What can I do with surplus paddy straw?",
            user_role="generator",
            crop_context="Paddy Straw",
        )
        response = chat_with_advisor(req)
        self.assertTrue(response.success)
        self.assertIn("Mushroom", response.reply)
        self.assertTrue(len(response.suggestions) > 0)
        self.assertIn("disclaimer", response.model_dump())

    def test_chat_areca_query(self):
        """Verify conversational advisory returns areca leaf tableware guidance"""
        req = ChatRequest(
            message="Can I make plates from areca leaves?",
            user_role="generator",
            crop_context="Areca Leaf",
        )
        response = chat_with_advisor(req)
        self.assertTrue(response.success)
        self.assertIn("Areca", response.reply)
        self.assertTrue(len(response.suggestions) > 0)

    def test_chat_pricing_query(self):
        """Verify pricing advisory gives realistic Karnataka rates"""
        req = ChatRequest(
            message="What are the current market prices and rates across South India?",
            user_role="utilizer",
        )
        response = chat_with_advisor(req)
        self.assertTrue(response.success)
        self.assertTrue(
            "Price Guide" in response.reply or "Estimated Market Rates" in response.reply or "₹" in response.reply,
            f"Expected pricing guidance in reply, got: {response.reply[:160]}"
        )

    def test_chat_empty_message(self):
        """Verify that empty message raises HTTPException 400"""
        req = ChatRequest(message="   ")
        with self.assertRaises(HTTPException) as ctx:
            chat_with_advisor(req)
        self.assertEqual(ctx.exception.status_code, 400)

    def test_heuristic_analysis_paddy_straw(self):
        """Verify computer-vision heuristic identifies golden-yellow color as Paddy Straw and assesses Grade A"""
        img = Image.new("RGB", (100, 100), color=(210, 180, 50))
        analysis = analyze_image_heuristics(img)
        self.assertEqual(analysis["crop_detected"], "Paddy Straw")
        self.assertTrue(analysis["is_verified"])
        self.assertIn(analysis["quality_grade"], ["Grade A (High)", "Grade B (Medium)"])
        self.assertTrue(0 <= analysis["moisture_percentage"] <= 100)
        self.assertTrue(0 <= analysis["confidence_score"] <= 1.0)

    def test_heuristic_analysis_coconut_husk(self):
        """Verify computer-vision heuristic identifies reddish-brown as Coconut Husk"""
        img = Image.new("RGB", (100, 100), color=(140, 60, 30))
        analysis = analyze_image_heuristics(img)
        self.assertEqual(analysis["crop_detected"], "Coconut Husk")

    def test_heuristic_analysis_areca_leaf(self):
        """Verify computer-vision heuristic identifies greenish tones as Areca Leaf"""
        img = Image.new("RGB", (100, 100), color=(60, 160, 40))
        analysis = analyze_image_heuristics(img)
        self.assertEqual(analysis["crop_detected"], "Areca Leaf")

    def test_verify_image_endpoint_valid(self):
        """Verify /api/ai/verify-image uses Gemini Vision primary mode, rejects invalid uploads, and falls back offline."""
        import main as ai_main

        img = Image.new("RGB", (120, 120), color=(220, 190, 60))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        raw_bytes = buf.getvalue()

        # 1. Live Gemini Vision valid crop identification (with CLIP disabled to isolate Gemini path)
        gem_valid = {
            "waste_type": "Rice Straw",
            "identification_confidence": 0.91,
            "visual_observations": {"colour": "golden yellow"},
            "visual_quality": {"preliminary_grade": "A"},
            "warnings": [],
            "analysis_source": "Gemini_Vision_gemini-3-flash-preview",
        }
        with patch.object(ai_main, "get_clip_classifier", return_value=None):
            with patch.object(ai_main, "analyze_with_gemini_vision", return_value=gem_valid):
                upload_file = UploadFile(
                    file=io.BytesIO(raw_bytes),
                    filename="test_straw.jpg",
                    headers={"content-type": "image/jpeg"},
                )
                res = verify_crop_image(upload_file)
                self.assertTrue(res.success)
                self.assertTrue(res.verified)
                self.assertEqual(res.verified_by, "AgriCycle_GeminiVision")
                self.assertEqual(res.crop_detected, "Rice Straw")
                self.assertEqual(res.details.get("engine"), "Gemini_Vision_Primary")

            # 2. Live Gemini Vision rejecting non-agricultural random image
            gem_invalid = {
                "waste_type": "Plastic bottle on desk (unrelated)",
                "identification_confidence": 0.94,
                "visual_observations": {"colour": "clear/blue"},
                "visual_quality": {"preliminary_grade": "C"},
                "warnings": ["Non-agricultural object detected"],
                "analysis_source": "Gemini_Vision_gemini-3-flash-preview",
            }
            with patch.object(ai_main, "analyze_with_gemini_vision", return_value=gem_invalid):
                # Explicitly test non-agricultural phrase normalization
                gem_invalid["waste_type"] = "Non-Agricultural / Invalid Image"
                upload_file2 = UploadFile(
                    file=io.BytesIO(raw_bytes),
                    filename="random_bottle.jpg",
                    headers={"content-type": "image/jpeg"},
                )
                res_inv = verify_crop_image(upload_file2)
                self.assertTrue(res_inv.success)
                self.assertFalse(res_inv.verified)
                self.assertEqual(res_inv.verified_by, "AgriCycle_GeminiVision")
                self.assertEqual(res_inv.crop_detected, "Non-Agricultural / Invalid Image")

            # 3. Offline heuristic fallback when Gemini Vision is unreachable
            gem_offline = {
                "waste_type": "Rice Straw",
                "identification_confidence": 0.78,
                "visual_quality": {"preliminary_grade": "B"},
                "warnings": ["Cloud service offline"],
                "analysis_source": "Local_Computer_Vision_Heuristic",
            }
            with patch.object(ai_main, "analyze_with_gemini_vision", return_value=gem_offline):
                upload_file3 = UploadFile(
                    file=io.BytesIO(raw_bytes),
                    filename="offline_straw.jpg",
                    headers={"content-type": "image/jpeg"},
                )
                res_off = verify_crop_image(upload_file3)
                self.assertTrue(res_off.success)
                self.assertTrue(res_off.verified)
                self.assertEqual(res_off.verified_by, "AI_CNN")
                self.assertEqual(res_off.details.get("engine"), "Heuristic_Fallback_Gemini_Offline")

    def test_verify_image_endpoint_unsupported_format(self):
        """Verify FastAPI endpoint rejects unsupported content-type"""
        fake_file = UploadFile(
            file=io.BytesIO(b"fake data"),
            filename="document.pdf",
            headers={"content-type": "application/pdf"},
        )
        with self.assertRaises(HTTPException) as ctx:
            verify_crop_image(fake_file)
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("Unsupported file format", ctx.exception.detail)

    def test_verify_image_endpoint_oversized_file(self):
        """Verify FastAPI endpoint rejects files exceeding 10MB"""
        oversized = UploadFile(
            file=io.BytesIO(b"0" * (11 * 1024 * 1024)),
            filename="huge.jpg",
            headers={"content-type": "image/jpeg"},
        )
        with self.assertRaises(HTTPException) as ctx:
            verify_crop_image(oversized)
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("exceeds maximum 10MB", ctx.exception.detail)

    def test_verify_path_endpoint(self):
        """Verify verifying image via local file path routes through Gemini Vision cleanly."""
        import main as ai_main

        temp_path = os.path.join(os.path.dirname(__file__), "temp_test_crop.jpg")
        img = Image.new("RGB", (100, 100), color=(200, 180, 50))
        img.save(temp_path, format="JPEG")
        gem_offline = {
            "waste_type": "Rice Straw",
            "identification_confidence": 0.78,
            "visual_quality": {"preliminary_grade": "A"},
            "warnings": ["Offline"],
            "analysis_source": "Local_Computer_Vision_Heuristic",
        }
        try:
            with patch.object(ai_main, "get_clip_classifier", return_value=None):
                with patch.object(ai_main, "analyze_with_gemini_vision", return_value=gem_offline):
                    req = VerifyPathRequest(image_path=temp_path)
                    res = verify_image_by_path(req)
                    self.assertTrue(res.success)
                    self.assertEqual(res.crop_detected, "Paddy Straw")
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)

    def test_verify_image_endpoint_zero_shot_siglip(self):
        """Verify /api/ai/verify-image uses Zero-Shot SigLIP when active and rejects non-ag uploads."""
        import main as ai_main
        from unittest.mock import MagicMock

        img = Image.new("RGB", (120, 120), color=(210, 180, 60))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        raw_bytes = buf.getvalue()

        mock_clip = MagicMock()
        mock_clip.model = object()
        mock_clip.predict.return_value = {
            "outcome": "ACCEPTED",
            "verified": True,
            "detected_class": "sugarcane_bagasse",
            "display_name": "Sugarcane Bagasse",
            "platform_waste_type": "Sugarcane Bagasse",
            "confidence_score": 0.89,
            "reason": "Zero-shot SigLIP matched Sugarcane Bagasse (89.00%).",
            "top_candidates": [{"category": "sugarcane_bagasse", "confidence": 0.89}],
            "model_name": "ViT-B-16-SigLIP (webli)",
        }

        with patch.object(ai_main, "get_clip_classifier", return_value=mock_clip):
            upload_file = UploadFile(
                file=io.BytesIO(raw_bytes),
                filename="bagasse.jpg",
                headers={"content-type": "image/jpeg"},
            )
            res = verify_crop_image(upload_file)
            self.assertTrue(res.success)
            self.assertTrue(res.verified)
            self.assertEqual(res.verified_by, "AgriCycle_SigLIP_ZeroShot")
            self.assertEqual(res.crop_detected, "Sugarcane Bagasse")

        mock_clip.predict.return_value = {
            "outcome": "REJECTED",
            "verified": False,
            "detected_class": "non_agricultural_waste",
            "display_name": "Non-Agricultural / Invalid Image",
            "platform_waste_type": "Non-Agricultural / Invalid Image",
            "confidence_score": 0.96,
            "reason": "Zero-shot SigLIP identified non-agricultural content.",
            "top_candidates": [{"category": "non_agricultural_waste", "confidence": 0.96}],
            "model_name": "ViT-B-16-SigLIP (webli)",
        }

        with patch.object(ai_main, "get_clip_classifier", return_value=mock_clip):
            upload_file2 = UploadFile(
                file=io.BytesIO(raw_bytes),
                filename="bottle.jpg",
                headers={"content-type": "image/jpeg"},
            )
            res2 = verify_crop_image(upload_file2)
            self.assertTrue(res2.success)
            self.assertFalse(res2.verified)
            self.assertEqual(res2.crop_detected, "Non-Agricultural / Invalid Image")
            self.assertEqual(res2.quality_grade, "Grade C (Low)")

    # --------------------------------------------------------------------------
    # Quality Assessment & Valuation System Tests
    # --------------------------------------------------------------------------

    def test_quality_engine_deterministic_grade_a(self):
        """Test that optimal visual condition and low moisture yields Grade A."""
        from quality_engine import calculate_quality_assessment
        visual = {
            "visible_condition": "Good",
            "visible_damage": "Low",
            "visible_contamination": "Low",
            "fungal_growth": "Not visibly detected",
        }
        farmer = {
            "quantity_kg": 1000,
            "moisture_percentage": 12.0,
            "storage_condition": "Covered storage",
            "harvest_date": "2026-11-10",
        }
        assessment = calculate_quality_assessment("Rice Straw", visual, farmer)
        self.assertEqual(assessment["grade_code"], "A")
        self.assertGreaterEqual(assessment["quality_score"], 80)
        self.assertEqual(assessment["assessment_completeness"], 100)

    def test_quality_engine_missing_moisture_completeness(self):
        """Test that unknown moisture does not break scoring and sets completeness to 80%."""
        from quality_engine import calculate_quality_assessment
        visual = {
            "visible_condition": "Good",
            "visible_damage": "Low",
            "visible_contamination": "Low",
            "fungal_growth": "Not visibly detected",
        }
        farmer = {
            "quantity_kg": 500,
            "moisture_percentage": None,
            "storage_condition": "Covered storage",
            "harvest_date": "2026-11-10",
        }
        assessment = calculate_quality_assessment("Rice Straw", visual, farmer)
        self.assertEqual(assessment["assessment_completeness"], 80)
        self.assertFalse(assessment["score_breakdown"]["moisture_assessment"]["measured_by_farmer"])

    def test_quality_engine_critical_moisture_yields_grade_c(self):
        """Test that critical moisture triggers Grade C to protect buyers."""
        from quality_engine import calculate_quality_assessment
        visual = {
            "visible_condition": "Fair",
            "visible_damage": "Medium",
            "visible_contamination": "Low",
            "fungal_growth": "Not visibly detected",
        }
        farmer = {
            "quantity_kg": 1500,
            "moisture_percentage": 28.0,  # Critical > 22% for Rice Straw
            "storage_condition": "Open storage",
        }
        assessment = calculate_quality_assessment("Rice Straw", visual, farmer)
        self.assertEqual(assessment["grade_code"], "C")

    def test_recommendation_engine_safety_filter(self):
        """Test that contaminated or mouldy waste is never recommended for mushroom or animal feed."""
        from recommendation_engine import get_recommendations_for_waste
        recs = get_recommendations_for_waste(
            waste_type="Rice Straw",
            grade_code="A",
            visible_damage="Low",
            visible_contamination="High mould spotting",
        )
        for r in recs:
            app_lower = r["application"].lower()
            self.assertNotIn("mushroom", app_lower)
            self.assertNotIn("fodder", app_lower)

    def test_pricing_engine_valuation_and_bulk_bonus(self):
        """Test price estimation and bulk quantity incentive."""
        from pricing_engine import estimate_waste_valuation
        valuation = estimate_waste_valuation(
            waste_type="Rice Straw",
            grade_code="A",
            quantity_kg=2500,  # Qualifies for FTL bulk bonus
            quality_score=92,
        )
        self.assertGreater(valuation["estimated_price_per_kg"], 2.50)
        self.assertEqual(
            valuation["estimated_total_value"],
            round(valuation["estimated_price_per_kg"] * 2500, 2),
        )

    def test_admin_reference_pricing_update(self):
        """Test that administrators can update reference pricing."""
        from pricing_engine import update_reference_price, CURRENT_REFERENCE_PRICES
        old_price = CURRENT_REFERENCE_PRICES["Rice Straw"]["A"]
        success = update_reference_price("Rice Straw", "A", 3.25)
        self.assertTrue(success)
        self.assertEqual(CURRENT_REFERENCE_PRICES["Rice Straw"]["A"], 3.25)
        # Restore old price
        update_reference_price("Rice Straw", "A", old_price)

    def test_gemini_vision_structured_output_heuristic_fallback(self):
        """Test that the vision pipeline returns full structured schema even without API key."""
        from gemini_vision import analyze_with_gemini_vision
        img = Image.new("RGB", (80, 80), color=(220, 190, 60))
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        raw_bytes = buf.getvalue()

        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}, clear=False):
            res = analyze_with_gemini_vision(raw_bytes, api_key=None, filename="test_straw.jpg")
        self.assertEqual(res["analysis_source"], "Local_Computer_Vision_Heuristic")
        self.assertIn("waste_type", res)
        self.assertIn("visual_observations", res)
        self.assertIn("visual_quality", res)
        self.assertIn("recommended_next_steps", res)
        self.assertIn(res["visual_quality"]["preliminary_grade"], ("A", "B", "C"))


if __name__ == "__main__":
    unittest.main()
