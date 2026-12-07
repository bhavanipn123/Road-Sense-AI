# RoadSense AI production demo verification

Verification date: 13 November 2026.

## Production wiring

Production frontend requests go to `http://127.0.0.1:8000` by default. Port 8000's health endpoint identifies the production YOLOv8n RDD2022 checkpoint and four classes: `0=longitudinal_crack`, `1=transverse_crack`, `2=alligator_crack`, and `3=pothole`. `inference/main.py` is the production one-model service. The experimental two-model service remains a separate `inference.evaluation:app` entry point for port 8001; the production frontend does not route uploads there. YOLO11n is not used in the production flow.

RDD2022 inference uses confidence 0.25, image size 640, CPU, and `max_det=300`. The Python service applies class-aware Ultralytics NMS (default IoU 0.70). Next.js validates the class and class-index mapping and box bounds, preserves all returned valid detections, and does not apply second-stage NMS or retain only the top result. The service response contains post-confidence, post-NMS model boxes; pre-NMS candidate logits are not exposed by this API.

## Exact browser upload results

Each actual image was uploaded through Edge at `http://127.0.0.1:3000/detect`; inference used port 8000. The box count, class, confidence and normalized coordinates in the API response matched the browser-rendered boxes one-for-one. Coordinates below are percent of the original image's width and height.

| Image | Python service output | Rendered result and finding |
|---|---|---|
| `pathole with gps.png` (1280x960) | 2 boxes: pothole 47.4%, `(37.77, 50.93, 14.60, 7.44)`; alligator crack 29.2%, `(23.69, 28.36, 16.63, 11.76)` | Both boxes rendered with separate confidence and severity labels. The pothole is on the circular cover/manhole; the crack is in a questionable non-crack area. These boxes came from model inference, not rendering. |
| `pathole2.png` (886x595) | 1 pothole, 29.7%, `(44.20, 32.02, 5.33, 2.88)` | One matching box shown. Most visible potholes were absent from the model response: model misses, not frontend loss. |
| `pothole-filled-photo.jpg` (3593x1960) | 0 boxes | No boxes rendered; the exact empty message is “No supported road damage was detected with sufficient confidence.” This prominent water-filled pothole is a model miss. |
| `crackpng.png` (555x740) | 1 alligator crack, 66.2%, `(0.58, 0.78, 99.42, 99.22)` | One matching box rendered. It covers 98.6% of the frame, so localization is poor in the model response; image scaling did not create the oversized box. |

The displayed image preserves its aspect ratio using `object-contain`; the overlay occupies that image rectangle and uses the API's normalized original-image percentages. Browser natural dimensions and displayed image aspect ratios matched for all four uploads. Boxes are absent because of inference when they are missing from the Python service response. The frontend has no confidence filter, class filter, top-one truncation, or duplicate suppression after parsing the production response.

## Visual severity and confidence labels

Every box has a separate **Confidence** percentage and a preliminary visual triage **Severity** label. Rule: Pothole **High (red)** at confidence ≥75% and coverage ≥5% but <40%; **Medium (orange)** at confidence ≥45% and coverage ≥2% but <40%; otherwise **Low (green)**. Crack **High (red)** at confidence ≥80% and coverage ≥6% but <30%; **Medium (orange)** at confidence ≥45% and coverage ≥1.5% but <30%; otherwise **Low (green)**. Broad boxes are Low because localization may be poor. Coverage is `(box width % × box height %) / 100`, the predicted rectangle's percentage of the whole image; it is not measured damaged-road area and estimates neither depth nor physical dimensions. These labels are not validated physical severity measurements. New reports remain **Needs review** until a person assesses them.

## Report, location, and map verification

To avoid changing the existing project database, a separate Next.js test instance ran on port 3001 with `ROAD_SENSE_DB_PATH` pointed to a temporary database; it still called production inference on port 8000. In Edge, the report form accepted the GPS street photo, the Bengaluru location preset populated coordinates, and manual coordinate entry `13.024796, 80.267438` was included in the submitted report. The report API returned success, saved two detections and defaulted damage severity to **Needs review**. The live map loaded its Leaflet canvas and showed the submitted test report. The test report was written only to the temporary validation database. The existing project `roadsense.db` remained unchanged at 60 records. The frontend was restarted with the database override unset so it now uses that project database. The GPS permission-dependent button was present but device geolocation was not exercised; city preset and manual coordinate paths were exercised.

Machine-readable browser evidence and screenshots:

- [Detection API and rendered-box comparison](../.validation-logs/browser-final-results.json)
- [Report submission and live map results](../.validation-logs/browser-final-report-map-results.json)
- [Report submission screenshot](../.validation-logs/browser-final-report-submission.png)
- [Live map screenshot](../.validation-logs/browser-final-live-map.png)

TypeScript passes. ESLint reports no errors; it leaves two existing unused-variable warnings in `src/app/report/page.tsx` (`router` and `setReportedByContact`).

### Latest class-aware severity evaluation

The stricter class-aware severity rule was applied to the same actual RDD2022 boxes captured during Edge upload testing. Under this rule, every detected box is Low/green: GPS pothole (47.4% confidence, 1.09% coverage), GPS crack (29.2%, 1.96%), multiple-potholes result (29.7%, 0.15%), and crack close-up (66.2%, 98.65%). The broad crack box is Low because it is poorly localized. Per-box results and color classes are in [current-severity-evaluation.json](../.validation-logs/current-severity-evaluation.json).

The earlier browser screenshot/summary files show the previous severity wording; raw API boxes, counts, and coordinates remain the same. A repeat Edge run after the stricter rule was unavailable because the test Edge DevTools page stopped responding. Therefore the current labels and color classes are verified by the shared UI helper and TypeScript check, but are not captured in a fresh browser screenshot. No distinct mixed crack-and-pothole photo was supplied.
