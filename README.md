# RoadSense AI

RoadSense AI is a Next.js application with a local Python service. The production service remains the existing four-class RDD2022 checkpoint. The completed YOLO11n pothole checkpoint is kept for isolated evaluation only.

## Local development

Use Python 3.12 (the Ultralytics checkpoint was produced with Ultralytics 8.4.153). From PowerShell, create the inference environment and install its dependencies:

```powershell
py -3.12 -m venv .venv-inference
.\.venv-inference\Scripts\python.exe -m pip install -i https://pypi.org/simple -r requirements-inference.txt
```

The existing local production checkpoint is `models/rdd2022/best.pt`; its verified provenance is in [the model provenance note](./models/rdd2022/README.md). `models/pothole-yolo11n/best.pt` is a separate copy of the completed 20-epoch pothole-only model and is not used by the production backend.

Start the local inference service in one terminal:

```powershell
.\.venv-inference\Scripts\python.exe -m uvicorn inference.main:app --host 127.0.0.1 --port 8000
```

Start the Next.js app in another terminal:

```powershell
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

The production app calls `http://127.0.0.1:8000` by default. Set `ROADSENSE_INFERENCE_URL` or `ROADSENSE_MODEL_PATH` only when intentionally testing another local service or checkpoint. The report database defaults to `roadsense.db`; `ROAD_SENSE_DB_PATH` can select a separate database.

For isolated two-model evaluation only, launch the separate app in another terminal on port 8001:

```powershell
.\.venv-inference\Scripts\python.exe -m uvicorn inference.evaluation:app --host 127.0.0.1 --port 8001
```

Do not point the production frontend at port 8001 unless the model combination has been approved.

Estimated repair costs use the existing illustrative base amounts of USD 420 per pothole and USD 210 per crack. They are converted to INR at a fixed illustrative default rate of 83 INR per USD; this is not a live or current exchange rate. Set `NEXT_PUBLIC_ROADSENSE_USD_TO_INR_RATE` to a positive number to override it. Because this is a public Next.js setting, set it before starting the development server or building the app.

## Detection scope and limitations

The production checkpoint is described by its publisher as YOLOv8n fine-tuned on RDD2022. Its verified class-index mapping is recorded in [the model provenance note](./models/rdd2022/README.md): longitudinal, transverse, and alligator cracks map to **Crack**; pothole maps to **Pothole**. Waterlogging, general surface deterioration, and other classes are not supported. Production inference runs on CPU at 640-pixel input size, confidence threshold 0.15, class-aware NMS IoU 0.70, and a maximum of 300 detections; no model classes are filtered. The settings-page confidence slider is not connected. Detection responses preserve the validated post-NMS boxes, including all three crack subclasses and potholes.

The detection view adds rule-based visual triage using normalized box coverage `(box width percent × box height percent) / 100`, not confidence: for potholes, **High** is ≥5% and **Medium** is ≥2% but <5%; for cracks, **High** is ≥6% and **Medium** is ≥1.5% but <6%; smaller valid boxes are **Low**. Invalid or ≥30% boxes are **Needs review** because localization may be poor. This estimate does not measure damaged area, pothole depth, crack width, or physical dimensions and is not an engineering assessment. New reports remain **Needs review** until a person assesses them. Their priority score excludes the 40% severity factor until review and may understate urgency. The model may miss or misclassify visible damage; changing input size cannot guarantee that both damage types are detected. The report form gives inference up to 60 seconds and supports safe retries without duplicate report records.

The model publisher declares AGPL-3.0. Review the license terms before distributing this application or making the model available over a network. The model page’s performance metrics are publisher-reported and marked unverified by its host. No RDD2022 dataset is included or required for inference.
