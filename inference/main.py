
import logging
import os
import time
import io
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from ultralytics import YOLO

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("roadsense.inference")

PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = Path(
    os.environ.get(
        "ROADSENSE_MODEL_PATH",
        str(PROJECT_ROOT / "models" / "rdd2022" / "best.pt"),
    )
)
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
MODEL_IMAGE_SIZE = 640
MODEL_LABEL = "YOLOv8n Road Damage (RDD2022, Ultralytics 8.4.153)"
EXPECTED_CLASSES = {
    0: "longitudinal_crack",
    1: "transverse_crack",
    2: "alligator_crack",
    3: "pothole",
}


def class_names_by_index(names: object) -> dict[int, str]:
    if isinstance(names, dict):
        return {int(index): str(name) for index, name in names.items()}
    if isinstance(names, (list, tuple)):
        return {index: str(name) for index, name in enumerate(names)}
    raise RuntimeError("Checkpoint does not expose a supported class-name mapping.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model = None
    app.state.model_error = None
    try:
        if not MODEL_PATH.is_file():
            raise FileNotFoundError(f"Model weights not found: {MODEL_PATH}")
        model = YOLO(str(MODEL_PATH), task="detect")
        class_names = class_names_by_index(model.names)
        if class_names != EXPECTED_CLASSES:
            raise RuntimeError(
                "Checkpoint class names or index order do not match the verified "
                f"RDD2022 mapping. Found: {class_names}"
            )
        app.state.model = model
        logger.info("Loaded %s with class indices %s", MODEL_PATH, class_names)
    except Exception as error:
        app.state.model_error = str(error)
        logger.exception("Road damage model could not be loaded")
    yield


app = FastAPI(title="RoadSense AI local inference", lifespan=lifespan)


def mapped_damage_type(source_class: str) -> str:
    if source_class in {
        "longitudinal_crack",
        "transverse_crack",
        "alligator_crack",
    }:
        return "Crack"
    if source_class == "pothole":
        return "Pothole"
    raise RuntimeError(f"Unsupported model class returned: {source_class}")


def decode_image(image_bytes: bytes) -> tuple[int, int, Image.Image]:
    try:
        with Image.open(io.BytesIO(image_bytes)) as source_image:
            image = ImageOps.exif_transpose(source_image)
            image_width, image_height = image.size
            if image_width * image_height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions are too large for local inference.",
                )
            image.load()
            return image_width, image_height, image.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=400, detail="Upload is not a valid image.") from error


@app.get("/health")
def health():
    if app.state.model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Road damage model unavailable: {app.state.model_error}",
        )
    return {
        "status": "ready",
        "model": MODEL_LABEL,
        "classNames": [
            {"index": index, "name": name}
            for index, name in EXPECTED_CLASSES.items()
        ],
    }


@app.post("/predict")
async def predict(file: Annotated[UploadFile, File()]):
    model = app.state.model
    if model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Road damage model unavailable: {app.state.model_error}",
        )

    image_bytes = await file.read(MAX_IMAGE_BYTES + 1)
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 15 MB or smaller.")

    image_width, image_height, image = decode_image(image_bytes)

    started_at = time.perf_counter()
    try:
        prediction = model.predict(
            source=image,
            imgsz=MODEL_IMAGE_SIZE,
            conf=0.15,
            iou=0.70,
            device="cpu",
            classes=None,
            max_det=300,
            agnostic_nms=False,
            verbose=False,
        )[0]
    except Exception as error:
        logger.exception("Road damage inference failed")
        raise HTTPException(
            status_code=503,
            detail=f"Road damage inference failed: {error}",
        ) from error
    inference_time_ms = round((time.perf_counter() - started_at) * 1000, 1)

    detections = []
    boxes = prediction.boxes
    if boxes is not None:
        for box in boxes:
            class_index = int(box.cls[0].item())
            source_class = EXPECTED_CLASSES.get(class_index)
            if source_class is None:
                raise HTTPException(
                    status_code=503,
                    detail=f"Checkpoint returned unexpected class index {class_index}.",
                )
            x1, y1, x2, y2 = (float(value) for value in box.xyxy[0].tolist())
            x = max(0.0, min(100.0, x1 * 100 / image_width))
            y = max(0.0, min(100.0, y1 * 100 / image_height))
            right = max(x, min(100.0, x2 * 100 / image_width))
            bottom = max(y, min(100.0, y2 * 100 / image_height))
            detections.append(
                {
                    "id": f"detection-{len(detections) + 1}",
                    "x": x,
                    "y": y,
                    "width": right - x,
                    "height": bottom - y,
                    "label": mapped_damage_type(source_class),
                    "sourceClass": source_class,
                    "classIndex": class_index,
                    "confidence": float(box.conf[0].item()),
                }
            )

    detections.sort(key=lambda detection: detection["confidence"], reverse=True)
    primary = detections[0] if detections else None
    return {
        "damageType": primary["label"] if primary else None,
        "confidence": primary["confidence"] if primary else None,
        "bboxes": detections,
        "modelLabel": MODEL_LABEL,
        "preprocessing": {
            "resizedDimensions": f"{MODEL_IMAGE_SIZE} px model input (aspect ratio preserved)",
            "noiseRemoval": "None",
            "contrastEnhancement": "None",
            "colorSpace": "RGB",
            "inferenceTimeMs": inference_time_ms,
            "model": MODEL_LABEL,
        },
    }
