"""
AgriCycle Zero-Shot CLIP / SigLIP Agricultural Residue Classifier.
Provides offline 10-class crop-residue classification and non-agricultural
rejection using pre-trained ViT-B-16-SigLIP (webli) image-text embeddings.
"""

import io
import logging
from typing import Any, Dict, List, Optional, Tuple, Union
from pathlib import Path
from PIL import Image

logger = logging.getLogger("agricycle-ai")

# Canonical AgriCycle classes mapped to frontend display names & rich zero-shot text prompts
CLIP_CLASS_PROMPTS: Dict[str, List[str]] = {
    "paddy_straw": [
        "a photo of thin hollow dried rice straw stalks scattered or stacked",
        "chopped fine dried paddy straw grass stems biomass pile",
        "a close-up of dry rice straw stems and grass-like crop residue",
        "stacked golden rice straw haystacks or bales after paddy harvest",
    ],
    "rice_husk": [
        "a close-up photo of rice husks, rice hulls, or rice chaff particles",
        "a pile of fine golden-brown rice bran or milled paddy husk",
        "loose flaky rice grain hulls byproduct from a rice mill",
        "granular dried rice husk biomass powder",
    ],
    "sugarcane_bagasse": [
        "a photo of coarse crushed fibrous sugarcane bagasse pulp after sugar extraction",
        "flattened shredded sugarcane cane stalks and fibrous bagasse waste",
        "coarse pale fibrous bagasse residue on a factory conveyor belt",
        "pressed fibrous sugarcane stalk waste heap",
    ],
    "coconut_husk": [
        "a photo of brown fibrous coconut husks and coconut coir shells",
        "a pile of dried discarded coconut outer shells and coir fiber",
        "hairy brown coconut husk pieces after dehusking coconuts",
        "raw coconut coir pith and fibrous coconut shell waste",
    ],
    "wheat_straw": [
        "a photo of golden wheat straw bales in a harvested grain field",
        "dried yellow wheat stubble and wheat straw stalks after harvest",
        "rolled round or rectangular straw bales in farmland",
        "dry harvested wheat straw stack outdoors",
    ],
    "groundnut_shells": [
        "a photo of empty cracked peanut shells or groundnut hulls",
        "a pile of discarded dry peanut shells without kernels",
        "broken beige textured groundnut shell agricultural waste",
        "crushed empty peanut husks and shells",
    ],
    "corn_stover": [
        "a photo of dry corn stover, harvested maize stalks, leaves, and cobs in a field",
        "chopped dried corn stalks and maize residue left on farmland",
        "empty dried corn cobs and maize husks pile",
        "harvested dry maize plant stems and leaves stubble",
    ],
    "areca_leaf": [
        "a photo of a dried flat brown areca palm leaf sheath",
        "fallen dry betel nut palm sheath used for biodegradable plates",
        "wide leathery tan and brown dried areca leaf sheath",
        "pressed or raw dried areca palm frond sheath biomass",
    ],
    "cotton_stalk": [
        "a photo of dried woody cotton stalks and stems in a harvested cotton field",
        "bundled dry brown cotton plant branches and crop stubble",
        "shredded woody cotton stalk agricultural residue biomass",
        "barren dry cotton crop stems left after cotton picking",
    ],
    "non_agricultural_waste": [
        "a photo of a plastic bottle, aluminum can, glass jar, plastic wrap, or cardboard box",
        "a photo of household trash, municipal garbage, metal scrap, or packaging waste",
        "a photo of a car, vehicle, building, street, electronic device, phone, or furniture",
        "a photo of a person, human face, portrait, animal, pet, or clothing",
        "an anime character, cartoon illustration, digital artwork, drawing, or meme",
        "a photo of cooked food, a meal on a plate, green potted plant, ocean beach, or mountain landscape",
        "a computer screenshot, document page with text, diagram, logo, or solid color graphic",
    ],
}

CLASS_TO_ANALYZE_NAME: Dict[str, str] = {
    "paddy_straw": "Rice Straw",
    "rice_husk": "Rice Husk",
    "sugarcane_bagasse": "Sugarcane Bagasse",
    "coconut_husk": "Coconut Husk",
    "wheat_straw": "Wheat Straw",
    "groundnut_shells": "Groundnut Shells",
    "corn_stover": "Corn Stalks",
    "areca_leaf": "Areca Leaf",
    "cotton_stalk": "Cotton Stalk",
    "non_agricultural_waste": "Non-Agricultural / Invalid Image",
}

CLASS_TO_VERIFY_NAME: Dict[str, str] = {
    "paddy_straw": "Paddy Straw",
    "rice_husk": "Rice Husk",
    "sugarcane_bagasse": "Sugarcane Bagasse",
    "coconut_husk": "Coconut Husk",
    "wheat_straw": "Wheat Straw",
    "groundnut_shells": "Groundnut Shells",
    "corn_stover": "Corn Stover",
    "areca_leaf": "Areca Leaf",
    "cotton_stalk": "Cotton Stalk",
    "non_agricultural_waste": "Non-Agricultural / Invalid Image",
}


class ZeroShotClipClassifier:
    """Zero-shot agricultural residue & out-of-domain classifier using OpenCLIP/SigLIP."""

    def __init__(
        self,
        model_name: str = "ViT-B-16-SigLIP",
        pretrained: str = "webli",
        temperature_scale: float = 55.0,
    ):
        self.model_name = model_name
        self.pretrained = pretrained
        self.temperature_scale = temperature_scale
        self.model = None
        self.preprocess = None
        self.tokenizer = None
        self.device = "cpu"
        self.class_names: List[str] = list(CLIP_CLASS_PROMPTS.keys())
        self.text_features = None
        self._load()

    def _load(self) -> None:
        import torch
        import open_clip

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        model, _, preprocess = open_clip.create_model_and_transforms(
            self.model_name, pretrained=self.pretrained, device=self.device
        )
        model.eval()
        tokenizer = open_clip.get_tokenizer(self.model_name)

        # Build L2-normalized class prototypes by averaging multiple prompt embeddings per class
        prototypes = []
        with torch.no_grad():
            for cls_name in self.class_names:
                prompts = CLIP_CLASS_PROMPTS[cls_name]
                tokens = tokenizer(prompts).to(self.device)
                feats = model.encode_text(tokens)
                feats = feats / feats.norm(dim=-1, keepdim=True)
                proto = feats.mean(dim=0)
                proto = proto / proto.norm(dim=-1, keepdim=True)
                prototypes.append(proto)

            self.text_features = torch.stack(prototypes, dim=0)  # (10, D)

        self.model = model
        self.preprocess = preprocess
        self.tokenizer = tokenizer
        logger.info(f"Loaded ZeroShotClipClassifier ({self.model_name}/{self.pretrained}) on {self.device}")

    def _open_image(self, image_source: Union[bytes, str, Path, Image.Image]) -> Tuple[Optional[Image.Image], Optional[str]]:
        try:
            if isinstance(image_source, Image.Image):
                return image_source.convert("RGB"), None
            if isinstance(image_source, (bytes, bytearray)):
                im = Image.open(io.BytesIO(image_source))
                im.load()
                return im.convert("RGB"), None
            im = Image.open(Path(image_source))
            im.load()
            return im.convert("RGB"), None
        except Exception as exc:
            return None, str(exc)

    def predict(
        self,
        image_source: Union[bytes, str, Path, Image.Image],
        filename: str = "uploaded_residue.jpg",
    ) -> Dict[str, Any]:
        """Classifies an image into the 10 AgriCycle classes using zero-shot cosine similarity."""
        import torch

        if self.model is None or self.text_features is None:
            raise RuntimeError("ZeroShotClipClassifier model is not initialized.")

        img, err = self._open_image(image_source)
        if err or img is None:
            return {
                "outcome": "REJECTED",
                "verified": False,
                "detected_class": None,
                "display_name": "Invalid Image",
                "platform_waste_type": "Non-Agricultural / Invalid Image",
                "confidence_score": 0.0,
                "reason": f"Image decoding failed: {err}",
                "top_candidates": [],
                "details": {"filename": filename, "error": err},
            }

        tensor = self.preprocess(img).unsqueeze(0).to(self.device)
        with torch.no_grad():
            img_feat = self.model.encode_image(tensor)
            img_feat = img_feat / img_feat.norm(dim=-1, keepdim=True)
            sims = (img_feat @ self.text_features.T).squeeze(0)  # (10,)
            # SigLIP cosine similarities typically sit in [-0.1, 0.3]; scale cleanly for calibrated probs
            probs = torch.softmax(sims * self.temperature_scale, dim=-1).cpu().numpy()
            raw_sims = sims.cpu().numpy()

        order = probs.argsort()[::-1]
        top_idx = int(order[0])
        second_idx = int(order[1])
        top_class = self.class_names[top_idx]
        top_prob = float(probs[top_idx])
        margin = float(probs[top_idx] - probs[second_idx])

        top_candidates = [
            {
                "category": self.class_names[int(i)],
                "display_name": CLASS_TO_VERIFY_NAME[self.class_names[int(i)]],
                "confidence": round(float(probs[int(i)]), 4),
                "similarity": round(float(raw_sims[int(i)]), 4),
            }
            for i in order[:3]
        ]

        is_non_ag = top_class == "non_agricultural_waste"
        non_ag_idx = self.class_names.index("non_agricultural_waste")
        non_ag_prob = float(probs[non_ag_idx])
        top_sim = float(raw_sims[top_idx])
        verified = (
            (not is_non_ag)
            and (top_sim >= 0.0)
            and (top_prob >= 0.25)
            and (top_prob > non_ag_prob + 0.05)
        )

        if is_non_ag or top_sim < -0.005:
            outcome = "REJECTED"
            detected_class = "non_agricultural_waste"
            display_name = CLASS_TO_VERIFY_NAME["non_agricultural_waste"]
            platform_waste_type = CLASS_TO_ANALYZE_NAME["non_agricultural_waste"]
            if is_non_ag:
                reason = (
                    f"Zero-shot SigLIP identified non-agricultural content / unrelated object "
                    f"(confidence {top_prob:.2%}). Only crop residues are accepted."
                )
            else:
                reason = (
                    "Image does not match any recognized agricultural crop residue "
                    f"(visual similarity too low: {top_sim:.3f}). Only genuine crop residues are accepted."
                )
        elif not verified:
            outcome = "UNCERTAIN"
            detected_class = top_class
            display_name = CLASS_TO_VERIFY_NAME[top_class]
            platform_waste_type = CLASS_TO_ANALYZE_NAME[top_class]
            reason = (
                f"Low visual confidence ({top_prob:.2%}, top candidate: {CLASS_TO_VERIFY_NAME[top_class]}). "
                "Please confirm or upload a clearer photo of the agricultural residue."
            )
        else:
            outcome = "ACCEPTED"
            detected_class = top_class
            display_name = CLASS_TO_VERIFY_NAME[top_class]
            platform_waste_type = CLASS_TO_ANALYZE_NAME[top_class]
            reason = f"Zero-shot SigLIP matched {CLASS_TO_VERIFY_NAME[top_class]} ({top_prob:.2%})."

        return {
            "outcome": outcome,
            "verified": verified,
            "detected_class": detected_class,
            "display_name": display_name,
            "platform_waste_type": platform_waste_type,
            "confidence_score": round(top_prob, 4),
            "confidence_margin": round(margin, 4),
            "reason": reason,
            "top_candidates": top_candidates,
            "model_name": f"{self.model_name} ({self.pretrained})",
            "details": {
                "filename": filename,
                "dimensions": f"{img.size[0]}x{img.size[1]}",
            },
        }


_SIGLIP_CLASSIFIER: Optional[ZeroShotClipClassifier] = None
_SIGLIP_INIT_FAILED = False


def get_clip_classifier() -> Optional[ZeroShotClipClassifier]:
    """Lazily initializes and caches the zero-shot SigLIP classifier."""
    global _SIGLIP_CLASSIFIER, _SIGLIP_INIT_FAILED
    if _SIGLIP_CLASSIFIER is not None:
        return _SIGLIP_CLASSIFIER
    if _SIGLIP_INIT_FAILED:
        return None
    try:
        _SIGLIP_CLASSIFIER = ZeroShotClipClassifier()
        return _SIGLIP_CLASSIFIER
    except Exception as exc:
        logger.warning(f"Could not initialize ZeroShotClipClassifier: {exc}")
        _SIGLIP_INIT_FAILED = True
        return None
