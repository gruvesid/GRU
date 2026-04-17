"""
Gruveon Vision — AI service endpoints for diagram OCR and image preprocessing.
Phase 1: Basic OCR text extraction and image preprocessing.
"""
import base64
import io
import json
import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()


# ─── Request / Response Models ────────────────────────────────────────────────

class OCRRequest(BaseModel):
    image_base64: str
    file_type: str = "png"
    diagram_id: Optional[str] = None
    language: str = "en"


class OCRBlock(BaseModel):
    text: str
    confidence: float
    bbox: List[List[float]] = []  # [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]


class OCRResponse(BaseModel):
    text: str
    blocks: List[OCRBlock] = []
    engine: str = "tesseract"
    page_count: int = 1


class PreprocessRequest(BaseModel):
    image_base64: str
    file_type: str = "png"
    enhance_contrast: bool = True
    deskew: bool = True
    denoise: bool = False
    target_dpi: int = 300


class PreprocessResponse(BaseModel):
    image_base64: str
    file_type: str = "png"
    width: int = 0
    height: int = 0
    operations: List[str] = []


class DetectionBBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class DetectionItem(BaseModel):
    class_name: str
    class_category: Optional[str] = None
    confidence: float
    bbox: DetectionBBox
    label_text: Optional[str] = None
    tag_number: Optional[str] = None
    metadata: Dict[str, Any] = {}


class DetectRequest(BaseModel):
    image_base64: str
    file_type: str = "png"
    diagram_id: Optional[str] = None
    diagram_type: Optional[str] = "general"
    ocr_text: Optional[str] = ""
    ocr_blocks: List[Dict[str, Any]] = []


class DetectResponse(BaseModel):
    detections: List[DetectionItem] = []
    model_used: str = "llm_vision_v1"
    status: str = "completed"
    summary: str = ""


# ─── OCR Endpoint ─────────────────────────────────────────────────────────────

@router.post("/ocr", response_model=OCRResponse)
async def vision_ocr(request: OCRRequest):
    """
    Extract text from a diagram image.
    Tries PaddleOCR first, falls back to Tesseract, then to a basic PIL-based approach.
    """
    try:
        image_bytes = base64.b64decode(request.image_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image data")

    # Handle PDF: convert first page to image
    if request.file_type.lower() == "pdf":
        try:
            image_bytes = _pdf_to_image(image_bytes)
        except Exception as e:
            logger.warning(f"[Vision] PDF conversion failed: {e}")
            raise HTTPException(status_code=422, detail=f"PDF conversion failed: {str(e)}")

    # Try PaddleOCR first
    try:
        return _run_paddleocr(image_bytes, request.language)
    except ImportError:
        logger.info("[Vision] PaddleOCR not installed, trying Tesseract")
    except Exception as e:
        logger.warning(f"[Vision] PaddleOCR failed: {e}, trying Tesseract")

    # Fallback: Tesseract
    try:
        return _run_tesseract(image_bytes, request.language)
    except ImportError:
        logger.info("[Vision] Tesseract not installed, using basic extraction")
    except Exception as e:
        logger.warning(f"[Vision] Tesseract failed: {e}, using basic extraction")

    # Final fallback: basic PIL-based approach (just returns empty text)
    return OCRResponse(
        text="[OCR engines not available — install paddleocr or pytesseract]",
        blocks=[],
        engine="none",
    )


def _run_paddleocr(image_bytes: bytes, language: str = "en") -> OCRResponse:
    """Run PaddleOCR on image bytes."""
    from paddleocr import PaddleOCR
    import numpy as np
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_array = np.array(img)

    ocr = PaddleOCR(use_angle_cls=True, lang=language, show_log=False)
    result = ocr.ocr(img_array, cls=True)

    blocks: List[OCRBlock] = []
    all_text_parts: List[str] = []

    if result and result[0]:
        for line in result[0]:
            bbox = line[0]  # [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
            text = line[1][0]
            confidence = float(line[1][1])
            blocks.append(OCRBlock(text=text, confidence=confidence, bbox=bbox))
            all_text_parts.append(text)

    full_text = "\n".join(all_text_parts)
    return OCRResponse(text=full_text, blocks=blocks, engine="paddleocr")


def _run_tesseract(image_bytes: bytes, language: str = "en") -> OCRResponse:
    """Run Tesseract OCR on image bytes."""
    import pytesseract
    from PIL import Image

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    # Get detailed data
    data = pytesseract.image_to_data(img, lang=language, output_type=pytesseract.Output.DICT)

    blocks: List[OCRBlock] = []
    all_text_parts: List[str] = []

    for i in range(len(data["text"])):
        text = data["text"][i].strip()
        conf = float(data["conf"][i])
        if text and conf > 30:  # Filter low-confidence results
            x = data["left"][i]
            y = data["top"][i]
            w = data["width"][i]
            h = data["height"][i]
            bbox = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
            blocks.append(OCRBlock(text=text, confidence=conf / 100.0, bbox=bbox))
            all_text_parts.append(text)

    # Also get full text
    full_text = pytesseract.image_to_string(img, lang=language).strip()
    if not full_text:
        full_text = " ".join(all_text_parts)

    return OCRResponse(text=full_text, blocks=blocks, engine="tesseract")


def _pdf_to_image(pdf_bytes: bytes) -> bytes:
    """Convert first page of PDF to PNG image bytes."""
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        page = doc[0]
        # Render at 300 DPI
        mat = fitz.Matrix(300 / 72, 300 / 72)
        pix = page.get_pixmap(matrix=mat)
        return pix.tobytes("png")
    except ImportError:
        pass

    # Fallback: pdf2image
    try:
        from pdf2image import convert_from_bytes
        images = convert_from_bytes(pdf_bytes, first_page=1, last_page=1, dpi=300)
        if images:
            buf = io.BytesIO()
            images[0].save(buf, format="PNG")
            return buf.getvalue()
    except ImportError:
        pass

    raise ImportError("Neither PyMuPDF nor pdf2image is installed for PDF conversion")


# ─── Detection Endpoint (Phase 2 MVP) ───────────────────────────────────────

def _classify_text(diagram_type: str, text: str) -> tuple[str, str, float]:
    t = (text or "").lower()
    dt = (diagram_type or "general").lower()
    if dt in ("pid", "p&id", "process"):
        if any(k in t for k in ["pump", "p-"]):
            return ("pump", "equipment", 0.83)
        if any(k in t for k in ["valve", "fv", "hv", "cv", "lv"]):
            return ("valve", "instrumentation", 0.86)
        if any(k in t for k in ["temp", "tt", "temperature"]):
            return ("temperature_transmitter", "instrumentation", 0.8)
    if dt in ("electrical", "single-line", "sld"):
        if any(k in t for k in ["breaker", "mcb", "acb"]):
            return ("circuit_breaker", "electrical", 0.84)
        if any(k in t for k in ["panel", "db"]):
            return ("panel_board", "electrical", 0.82)
        if any(k in t for k in ["motor", "mtr"]):
            return ("motor", "electrical", 0.8)
    if any(k in t for k in ["ahu", "chiller", "hvac"]):
        return ("hvac_unit", "mechanical", 0.78)
    return ("unknown_component", "generic", 0.55)


def _tag_from_text(text: str) -> Optional[str]:
    import re
    if not text:
        return None
    m = re.search(r"\b([A-Z]{1,3}-?\d{2,5}[A-Z]?)\b", text.upper())
    return m.group(1) if m else None


@router.post("/detect", response_model=DetectResponse)
async def vision_detect(request: DetectRequest):
    """
    Phase 2 MVP detector:
    - Uses OCR blocks if provided (preferred).
    - Falls back to running OCR inline when blocks are missing.
    - Performs lightweight label-based classification (LLM-first MVP scaffold).
    """
    try:
        image_bytes = base64.b64decode(request.image_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image data")

    if request.file_type.lower() == "pdf":
        try:
            image_bytes = _pdf_to_image(image_bytes)
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"PDF conversion failed: {str(e)}")

    img_w = 1000.0
    img_h = 1000.0
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(image_bytes))
        img_w, img_h = float(im.width), float(im.height)
    except Exception:
        pass

    blocks: List[Dict[str, Any]] = list(request.ocr_blocks or [])
    if not blocks:
        try:
            ocr = _run_tesseract(image_bytes, "en")
            blocks = [
                {"text": b.text, "confidence": b.confidence, "bbox": b.bbox}
                for b in (ocr.blocks or [])
            ]
        except Exception:
            blocks = []

    detections: List[DetectionItem] = []
    for b in blocks:
        text = str(b.get("text") or "").strip()
        if not text:
            continue
        bbox_pts = b.get("bbox") or []
        xs = []
        ys = []
        for p in bbox_pts:
            try:
                xs.append(float(p[0]))
                ys.append(float(p[1]))
            except Exception:
                continue
        if xs and ys:
            x1, x2 = max(0.0, min(xs)), min(img_w, max(xs))
            y1, y2 = max(0.0, min(ys)), min(img_h, max(ys))
        else:
            # deterministic fallback placement when OCR block bbox missing
            idx = len(detections)
            x1, y1 = float((idx * 37) % int(max(img_w - 120, 1))), float((idx * 29) % int(max(img_h - 40, 1)))
            x2, y2 = x1 + 120.0, y1 + 32.0
        cls, cat, base_conf = _classify_text(request.diagram_type or "general", text)
        ocr_conf = float(b.get("confidence") or 0.5)
        conf = max(0.3, min(0.98, (base_conf * 0.7 + ocr_conf * 0.3)))
        detections.append(
            DetectionItem(
                class_name=cls,
                class_category=cat,
                confidence=round(conf, 3),
                bbox=DetectionBBox(x1=round(x1, 2), y1=round(y1, 2), x2=round(x2, 2), y2=round(y2, 2)),
                label_text=text,
                tag_number=_tag_from_text(text),
                metadata={"source": "ocr_block", "diagram_type": request.diagram_type or "general"},
            )
        )

    # Keep response compact and deterministic for UI; cap noisy OCR.
    detections = detections[:200]
    return DetectResponse(
        detections=detections,
        model_used="llm_vision_v1",
        status="completed",
        summary=f"Detected {len(detections)} candidate components from OCR labels",
    )


# ─── Image Preprocessing ─────────────────────────────────────────────────────

@router.post("/preprocess", response_model=PreprocessResponse)
async def vision_preprocess(request: PreprocessRequest):
    """
    Preprocess a diagram image for better OCR/detection results.
    Operations: contrast enhancement, deskewing, denoising.
    """
    try:
        image_bytes = base64.b64decode(request.image_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image data")

    from PIL import Image, ImageEnhance, ImageFilter

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    operations: List[str] = []

    # Enhance contrast
    if request.enhance_contrast:
        enhancer = ImageEnhance.Contrast(img)
        img = enhancer.enhance(1.5)
        operations.append("contrast_enhanced")

    # Denoise
    if request.denoise:
        img = img.filter(ImageFilter.MedianFilter(size=3))
        operations.append("denoised")

    # Deskew (basic: using PIL autocontrast + grayscale threshold)
    if request.deskew:
        try:
            import numpy as np
            gray = img.convert("L")
            arr = np.array(gray)
            # Simple threshold-based skew detection
            coords = np.column_stack(np.where(arr < 128))
            if len(coords) > 100:
                from scipy.ndimage import rotate as scipy_rotate
                # Use moments to detect angle
                angle = _detect_skew_angle(arr)
                if abs(angle) > 0.5:
                    img_arr = np.array(img)
                    rotated = scipy_rotate(img_arr, angle, reshape=True, mode="constant", cval=255)
                    img = Image.fromarray(rotated.astype(np.uint8))
                    operations.append(f"deskewed_{angle:.1f}deg")
        except (ImportError, Exception) as e:
            logger.debug(f"[Vision] Deskew skipped: {e}")

    # Convert back to base64
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    result_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")

    return PreprocessResponse(
        image_base64=result_b64,
        file_type="png",
        width=img.width,
        height=img.height,
        operations=operations,
    )


def _detect_skew_angle(gray_array) -> float:
    """Detect skew angle of a grayscale image array using projection profile."""
    import numpy as np

    best_angle = 0.0
    best_score = 0

    for angle in np.arange(-5, 5, 0.5):
        try:
            from scipy.ndimage import rotate as scipy_rotate
            rotated = scipy_rotate(gray_array, angle, reshape=False, mode="constant", cval=255)
            # Project rows — sharp peaks = well-aligned text
            projection = np.sum(rotated < 128, axis=1)
            score = np.sum(projection ** 2)
            if score > best_score:
                best_score = score
                best_angle = angle
        except Exception:
            pass

    return best_angle


# ─── Health Check ─────────────────────────────────────────────────────────────

@router.get("/health")
async def vision_health():
    """Check Vision AI service health and available engines."""
    engines = []

    try:
        import paddleocr
        engines.append("paddleocr")
    except ImportError:
        pass

    try:
        import pytesseract
        engines.append("tesseract")
    except ImportError:
        pass

    try:
        import fitz
        engines.append("pymupdf")
    except ImportError:
        pass

    return {
        "status": "healthy",
        "service": "vision",
        "ocr_engines": engines,
        "pdf_support": "pymupdf" in engines,
    }
