import io
import logging
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from ultralytics import YOLO

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("roadsense.inference")

PROJECT_ROOT = Path(__file__).resolve().parents[1]
POTHOLE_MODEL_PATH = Path(
    os.environ.get(
        "ROADSENSE_POTHOLE_MODEL_PATH",
        str(PROJECT_ROOT / "models" / "pothole-yolo11n" / "best.pt"),
    )
)
CRACK_MODEL_PATH = Path(
    os.environ.get(
        "ROADSENSE_CRACK_MODEL_PATH",
        os.environ.get(
            "ROADSENSE_MODEL_PATH",
            str(PROJECT_ROOT / "models" / "rdd2022" / "best.pt"),
        ),
    )
)
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
POTHOLE_CLASSES = {0: "pothole"}
RDD_CLASSES = {
    0: "longitudinal_crack",
    1: "transverse_crack",
    2: "alligator_crack",
    3: "pothole",
}
CONFIDENCE = 0.25
NMS_IOU = 0.70
MAX_DETECTIONS = 300


def class_names_by_index(names: object) -> dict[int, str]:
    if isinstance(names, dict):
        return {int(index): str(name) for index, name in names.items()}
    if isinstance(names, (list, tuple)):
        return {index: str(name) for index, name in enumerate(names)}
    raise RuntimeError("Checkpoint does not expose a supported class-name mapping.")


def box_iou(first: dict, second: dict) -> float:
    left = max(first["x1"], second["x1"])
    top = max(first["y1"], second["y1"])
    right = min(first["x2"], second["x2"])
    bottom = min(first["y2"], second["y2"])
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    first_area = max(0.0, first["x2"] - first["x1"]) * max(
        0.0, first["y2"] - first["y1"]
    )
    second_area = max(0.0, second["x2"] - second["x1"]) * max(
        0.0, second["y2"] - second["y1"]
    )
    union = first_area + second_area - intersection
    return intersection / union if union > 0 else 0.0


def intersection_over_smaller(first: dict, second: dict) -> float:
    left = max(first["x1"], second["x1"])
    top = max(first["y1"], second["y1"])
    right = min(first["x2"], second["x2"])
    bottom = min(first["y2"], second["y2"])
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    first_area = max(0.0, first["x2"] - first["x1"]) * max(
        0.0, first["y2"] - first["y1"]
    )
    second_area = max(0.0, second["x2"] - second["x1"]) * max(
        0.0, second["y2"] - second["y1"]
    )
    smaller_area = min(first_area, second_area)
    return intersection / smaller_area if smaller_area > 0 else 0.0


def mapped_detections(prediction, model_key: str, class_map: dict[int, str], width: int, height: int):
    detections = []
    boxes = prediction.boxes
    if boxes is None:
        return detections
    for box in boxes:
        class_index = int(box.cls[0].item())
        source_class = class_map.get(class_index)
        if model_key == "pothole-yolo11n":
            if source_class != "pothole":
                raise RuntimeError(f"Unexpected YOLO11n class index {class_index}.")
            label = "Pothole"
        else:
            if source_class not in {
                "longitudinal_crack",
                "transverse_crack",
                "alligator_crack",
                "pothole",
            }:
                raise RuntimeError(f"Unexpected RDD2022 crack class index {class_index}.")
            label = "Pothole" if source_class == "pothole" else "Crack"
        x1, y1, x2, y2 = (float(value) for value in box.xyxy[0].tolist())
        x1 = max(0.0, min(float(width), x1))
        y1 = max(0.0, min(float(height), y1))
        x2 = max(x1, min(float(width), x2))
        y2 = max(y1, min(float(height), y2))
        detections.append(
            {
                "x1": x1,
                "y1": y1,
                "x2": x2,
                "y2": y2,
                "label": label,
                "sourceClass": source_class,
                "classIndex": class_index,
                "sourceModel": model_key,
                "confidence": float(box.conf[0].item()),
            }
        )
    return detections


def suppress_display_duplicates(detections: list[dict]) -> list[dict]:
    """Suppress same-display-class duplicates (including distinct crack subclasses)."""
    kept: list[dict] = []
    for detection in sorted(detections, key=lambda item: item["confidence"], reverse=True):
        duplicate = False
        for previous in kept:
            if previous["label"] != detection["label"]:
                continue
            if box_iou(previous, detection) > NMS_IOU:
                duplicate = True
                break
            if (
                previous["sourceModel"] != detection["sourceModel"]
                and intersection_over_smaller(previous, detection) >= 0.9
            ):
                duplicate = True
                break
        if duplicate:
            continue
        kept.append(detection)
    return kept


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.pothole_model = None
    app.state.crack_model = None
    app.state.model_error = None
    try:
        for model_path in (POTHOLE_MODEL_PATH, CRACK_MODEL_PATH):
            if not model_path.is_file():
                raise FileNotFoundError(f"Model weights not found: {model_path}")
        pothole_model = YOLO(str(POTHOLE_MODEL_PATH), task="detect")
        pothole_names = class_names_by_index(pothole_model.names)
        if pothole_names != POTHOLE_CLASSES:
            raise RuntimeError(
                "YOLO11n pothole checkpoint class mapping mismatch. "
                f"Expected {POTHOLE_CLASSES}, found {pothole_names}."
            )
        crack_model = YOLO(str(CRACK_MODEL_PATH), task="detect")
        crack_names = class_names_by_index(crack_model.names)
        if crack_names != RDD_CLASSES:
            raise RuntimeError(
                "RDD2022 checkpoint class mapping mismatch. "
                f"Expected {RDD_CLASSES}, found {crack_names}."
            )
        app.state.pothole_model = pothole_model
        app.state.crack_model = crack_model
        logger.info("Loaded YOLO11n pothole checkpoint %s (%s)", POTHOLE_MODEL_PATH, pothole_names)
        logger.info("Loaded RDD2022 crack checkpoint %s (%s)", CRACK_MODEL_PATH, crack_names)
    except Exception as error:
        app.state.model_error = str(error)
        logger.exception("Road damage models could not be loaded")
    yield


app = FastAPI(title="RoadSense AI local inference", lifespan=lifespan)


@app.get("/health")
def health():
    if app.state.pothole_model is None or app.state.crack_model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Road damage models unavailable: {app.state.model_error}",
        )
    return {
        "status": "ready",
        "models": [
            {
                "key": "pothole-yolo11n",
                "path": str(POTHOLE_MODEL_PATH),
                "classNames": [{"index": 0, "name": "pothole"}],
                "imageSize": 512,
            },
            {
                "key": "rdd2022-road-damage",
                "path": str(CRACK_MODEL_PATH),
                "classNames": [
                    {"index": index, "name": name}
                    for index, name in RDD_CLASSES.items()
                ],
                "usedClasses": [0, 1, 2, 3],
                "imageSize": 640,
            },
        ],
        "confidence": CONFIDENCE,
        "nmsIou": NMS_IOU,
        "maxDet": MAX_DETECTIONS,
    }


@app.post("/predict")
async def predict(file: Annotated[UploadFile, File()]):
    pothole_model = app.state.pothole_model
    crack_model = app.state.crack_model
    if pothole_model is None or crack_model is None:
        raise HTTPException(
            status_code=503,
            detail=f"Road damage models unavailable: {app.state.model_error}",
        )

    image_bytes = await file.read(MAX_IMAGE_BYTES + 1)
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 15 MB or smaller.")

    try:
        with Image.open(io.BytesIO(image_bytes)) as source_image:
            image_width, image_height = source_image.size
            if image_width * image_height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions are too large for local inference.",
                )
            source_image.load()
            image = source_image.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=400, detail="Upload is not a valid image.") from error

    started_at = time.perf_counter()
    try:
        pothole_prediction = pothole_model.predict(
            source=image,
            imgsz=512,
            conf=CONFIDENCE,
            iou=NMS_IOU,
            device="cpu",
            max_det=MAX_DETECTIONS,
            classes=[0],
            agnostic_nms=False,
            verbose=False,
        )[0]
        crack_prediction = crack_model.predict(
            source=image,
            imgsz=640,
            conf=CONFIDENCE,
            iou=NMS_IOU,
            device="cpu",
            max_det=MAX_DETECTIONS,
            classes=[0, 1, 2, 3],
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

    detections = mapped_detections(
        pothole_prediction, "pothole-yolo11n", POTHOLE_CLASSES, image_width, image_height
    ) + mapped_detections(
        crack_prediction, "rdd2022-road-damage", RDD_CLASSES, image_width, image_height
    )
    detections = suppress_display_duplicates(detections)[:MAX_DETECTIONS]
    detections.sort(key=lambda detection: detection["confidence"], reverse=True)
    for index, detection in enumerate(detections, start=1):
        x1, y1, x2, y2 = (
            detection.pop(key) for key in ("x1", "y1", "x2", "y2")
        )
        detection.update(
            {
                "id": f"detection-{index}",
                "x": x1 * 100 / image_width,
                "y": y1 * 100 / image_height,
                "width": (x2 - x1) * 100 / image_width,
                "height": (y2 - y1) * 100 / image_height,
            }
        )
    primary = detections[0] if detections else None
    model_label = "YOLO11n pothole + RDD2022 road-damage models"
    return {
        "damageType": primary["label"] if primary else None,
        "confidence": primary["confidence"] if primary else None,
        "bboxes": detections,
        "modelLabel": model_label,
        "preprocessing": {
            "resizedDimensions": "YOLO11n 512 px (potholes); RDD2022 640 px (cracks), aspect ratio preserved",
            "noiseRemoval": "None",
            "contrastEnhancement": "None",
            "colorSpace": "RGB",
            "inferenceTimeMs": inference_time_ms,
            "model": model_label,
        },
    }
