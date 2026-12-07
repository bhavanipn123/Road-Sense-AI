# RoadSense AI Change Log

## 2026-11-19 - Match inference input size to checkpoint

- Changed inference input size from 960 px to 640 px, matching the existing RDD2022 checkpoint's recorded training size. The confidence cutoff remains 0.15; the checkpoint, class mapping, NMS behavior, inference backend, database, and uploads were not changed.
- On the original 886×595 multi-pothole source image (`public/uploads/14bc8e82-afca-456a-94f1-0d543291878b.png`), 960 px returned two overlapping pothole boxes on one distant patch (19.9% and 16.3%). At 640 px, the same checkpoint returned two separate pothole boxes (29.7% and 17.7%); their coordinates align with two distinct visible road patches. The model still misses most visible potholes.
- The inference API serializes both detections, and the TypeScript parser and detection UI preserve/render every returned box. The earlier one-area appearance came from overlapping model boxes, not frontend truncation.
- Resolution sensitivity remains a model limitation: on `public/samples/pothole-severe.jpg`, 640 px returned no detections, while 960 px returned two oversized alligator-crack boxes. No general accuracy improvement is claimed.

### Validation

- Raw model comparison on the exact multi-pothole source: 640 px produced 2 pothole boxes at 29.7% and 17.7%; 960 px produced 2 overlapping pothole boxes at 19.9% and 16.3%.
- Inference API verification and regression tests are recorded in the task results; no threshold tuning, fabricated detections, or bounding-box adjustment was applied.

## 2026-11-19 - Detection result evidence and severity display

- Preserved the production YOLOv8n RDD2022 checkpoint, class mapping, inference backend, confidence values, bounding-box coordinates, database schema, uploads, and repair-priority formula.
- Applied EXIF orientation before inference and normalized coordinates against the oriented dimensions, so browser-displayed phone photos and backend box coordinates use the same orientation.
- Kept valid detections and their confidence independent of severity. Report-level visual severity now aggregates all valid detections; invalid or very broad boxes remain `Needs review` rather than being labeled Low severity.
- Marked model scores below 25% as low confidence, separately from severity. This is a display cue, not a calibrated probability or a change to the model's confidence threshold.
- Aligned the visual-severity tests and result copy with the implemented class-specific box-coverage rules. Results describe the level as an image-based estimate and do not claim to measure depth, crack width, or true damaged area.
- Added the actual model label and Photo Check Match to result details while preserving the Damage Check and Original Photo controls.
- Created pre-edit backups for the seven initial source/test files with suffix `.backup-20261119-184450807` and for `inference/main.py` with suffix `.backup-20261119-185613245`.

The only available severity signal here is the model's predicted rectangle and class. A rectangle is not a segmentation mask or a physical measurement, so this estimate must not be interpreted as verified road-condition severity.

### Validation

- `node --experimental-strip-types --test tests/visual-severity.test.mjs`: 6 passed.
- `python -m unittest discover -s tests -p test_inference_image.py`: 2 passed.
- TypeScript check over `src` (excluding archived backup sources): passed.
- Targeted ESLint with the two pre-existing report-detail error rules isolated: 0 errors and 12 existing warnings in report pages.
- `npm run build` compiled the application, then failed type-checking because `tsconfig.json` includes the pre-existing `ROADSense_Pre_Restore_Backup` tree, which references missing auth modules and incompatible old APIs. No errors were reported from the active `src` tree in that run.
- Raw checkpoint baseline at the current `imgsz=960`, `conf=0.15`: the visible water-filled pothole in `model-validation/pothole-filled-photo-displayed.jpg` was returned as longitudinal crack (23.0%) and transverse crack (18.0%), with no pothole (196.6 ms). `public/samples/pothole-severe.jpg` returned two alligator-crack boxes (17.8%, 15.3%), with no pothole (188.3 ms). These are model classification failures; no threshold or box-coordinate manipulation was applied.
- The available set does not include labeled interlocking-paving, separate longitudinal/transverse/alligator, multiple-crack, or multiple-pothole source photos. Browser screenshots with existing annotations were not treated as clean source images. Accuracy improvement is not claimed.
