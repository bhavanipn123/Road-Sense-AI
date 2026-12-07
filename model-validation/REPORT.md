# RoadSense AI side-by-side model evaluation

Evaluation date: 13 November 2026. All four supplied photos were run through both checkpoints at the same confidence threshold (0.25), with class-aware Ultralytics NMS (IoU 0.70) and max_det 300. YOLO11n used imgsz 512; RDD2022 used imgsz 640. Predictions are qualitative because these user photos have no annotations. Model outputs listed here are after each model's own NMS.

## Production status

- **Port 8000 remains the production RDD2022 service and was not restarted, stopped, or changed.** Its health endpoint still reports the original RDD2022 mapping.
- The production Python source `inference/main.py` was restored byte-for-byte from its pre-integration backup (SHA-256 match verified). The production frontend default is again `http://127.0.0.1:8000`.
- The two-model source is isolated at `inference/evaluation.py` for evaluation on port 8001. The already-running two-model evaluator was left untouched. The production frontend was tested in Edge after the default was restored and it displayed only RDD2022 results.
- No model was trained, downloaded, overwritten, or deployed. The YOLO11n checkpoint is only present as a local evaluation copy.

## Checkpoints and verified classes

| Model | Embedded class IDs | Validation status |
|---|---|---|
| Current production `models/rdd2022/best.pt` | `0=longitudinal_crack`, `1=transverse_crack`, `2=alligator_crack`, `3=pothole` | Class map verified from the checkpoint and production health response. No compatible labeled RDD2022 validation dataset is available locally, so no precision/recall/mAP is claimed. |
| Pothole-only `models/pothole-yolo11n/best.pt` | `0=pothole` | Copy of the 20/20 YOLO11n run completed 12 Nov 2026; source and copy SHA-256 both `a4d129a63048626534db21498a13cb9bed68be6eba3550c3b317ae55492e6ba9`. |

The YOLO11n dataset YAML contains only `pothole`. Train split: 5,982 label files, 829 positive images, 1,588 boxes, 5,153 background-only images. Validation split: 1,518 files, 199 positive images, 379 boxes, 1,319 background-only images. It has no crack labels.

## YOLO11n quantitative pothole validation

Fresh validation used its own labeled split. At confidence 0.001 (the low cutoff used for mAP evaluation), P=.262, R=.240, mAP50=.174, mAP50–95=.072. At 0.11, P=.266, R=.235, mAP50=.120, mAP50–95=.051. At 0.25, P=.553, R=.069, mAP50=.055, mAP50–95=.029. At 0.25, that corresponds to 26 matched boxes, 21 false-positive predictions, and 353 missed ground-truth boxes out of 379. At 0.11, it corresponds to 89 matches, 246 false positives, and 290 misses.

The F1 curve peaks around 0.109, but precision there is only .266. Lowering confidence substantially raises false detections and still leaves most damage missed. The YOLO11n model is not recommended for production.

## Same-photo results: RDD2022 vs YOLO11n vs combination

The combined-raw column is the union of both model outputs before the cross-model containment rule. The last column shows the result after same-label NMS at IoU >.70 or cross-model suppression when intersection-over-smaller-box is at least .90.

| Supplied image | Current RDD2022 only | YOLO11n only | Combined raw → after containment | Visual assessment |
|---|---|---|---|---|
| `pathole with gps.png` (1280×960) | 2: pothole .474 `[483,489,670,560]`; alligator crack .292 `[303,272,516,385]` | 1: pothole .295 `[448,477,739,617]` | 3 → 2. The YOLO box is nested inside the RDD pothole box and is removed. | The pothole predictions target the same circular manhole/cover (likely a false pothole); the alligator-crack box covers a non-crack area near the parked vehicle. Combined output adds no unique plausible damage. |
| `pathole2.png` (886×595) | 1: pothole .297 `[392,191,439,208]` | 0 at .25; top pothole candidate is .095 | 1 → 1 | Both models fail to mark most visible potholes, including the large foreground one. The one RDD box marks a small upper-middle area. |
| `pothole-filled-photo.jpg` (3593×1960) | 0 | 0 at .25; top YOLO pothole candidate is .079 and does not align with the large hole | 0 → 0 | Both miss the prominent water-filled pothole. RDD low-score boxes are crack classes, not a supported pothole result. |
| `crackpng.png` (555×740) | 1: alligator crack .662 `[3,6,555,740]` | 0 supported detections | 1 → 1 | The RDD class is plausible for the visible branching crack, but its box covers about 99% of the frame and is unusable localization. YOLO11n was trained only on potholes. |

Across these images: RDD2022 returns 4 boxes, YOLO11n returns 1, combined raw returns 5, and containment-filtered combined returns 4. The filtered combined detections are the same four RDD2022 detections. Thus these photos show **no accuracy or recall improvement from combining**. The GPS image has two likely false detection events (a manhole labeled pothole and a non-crack area labeled alligator crack); the YOLO box duplicates the manhole event. `pathole2.png` has many visible missed potholes; the filled-hole photo is a clear miss. The crack close-up has a plausible class but severe box overreach. These are visual judgments, not labeled false-positive counts for RDD2022.

### Does the containment rule help?

On the GPS photo, the YOLO box is fully contained by the RDD pothole box (intersection-over-smaller = 1.0), and has lower confidence (.295 vs .474). Suppressing it reduces overlapping boxes from 3 to 2 and leaves the higher-scoring RDD box. That helps remove a duplicate display. It does **not** fix the false pothole label or improve damage accuracy. The rule did not change the other three images. With no annotated dense-scene tests, it could suppress a real smaller damage object nested inside another model's oversized box; validate this rule on labeled close/clustered damage before relying on it.

## Current RDD2022 production browser check

After setting the frontend default back to port 8000, I uploaded each actual file through the browser. The browser displayed the same RDD2022-only results as the side-by-side table: GPS photo 1 pothole + 1 crack; many-potholes 1 pothole; filled hole 0; crack close-up 1 alligator crack. Screenshots:

- [RDD2022 production: GPS photo](./browser-rdd2022-pathole-gps.png)
- [RDD2022 production: many potholes](./browser-rdd2022-pathole2.png)
- [RDD2022 production: water-filled pothole](./browser-rdd2022-pothole-filled.png)
- [RDD2022 production: crack close-up](./browser-rdd2022-crackpng.png)

The four-panel same-image comparisons show RDD-only, YOLO-only, combined raw, and combined after containment:

- [GPS photo comparison](./side-by-side/pathole-with-gps-comparison.jpg)
- [Many-potholes comparison](./side-by-side/pathole2-comparison.jpg)
- [Water-filled pothole comparison](./side-by-side/pothole-filled-photo-comparison.jpg)
- [Crack close-up comparison](./side-by-side/crackpng-comparison.jpg)

Machine-readable raw boxes, confidence scores, source model IDs, and suppressed duplicates are in [side-by-side/results.json](./side-by-side/results.json). The YOLO11n validation dataset counts are in [dataset-distribution.json](./dataset-distribution.json).

## Recommendation

**Keep RDD2022 as the production model for now. Do not use YOLO11n or the combined model in production.** This is a conservative continuity decision, not a claim that RDD2022 is reliable: it at least supports all four required classes and returns plausible results on two of the four photos, but misses many potholes, misses the filled pothole, has likely false positives, and localizes the crack poorly. The combined model produced no new plausible detections on these images; its one additional raw box was a duplicate. YOLO11n has poor validation recall and is pothole-only.

The supplied set has no identified working example, no mixed crack-and-pothole photo, and no clean no-damage photo. There are also no annotations for these four images. RDD2022 per-class precision, recall, mAP, and true false-positive counts therefore remain unknown.

## Proposed pothole-quality next step

Build and audit a properly labeled, diverse pothole dataset before another training run. As a practical initial collection target (not a guarantee), add 1,000–2,000 varied pothole training images (about 2,000–4,000 boxes), including small/distant, wet/filled, shadowed, partial, and clustered potholes plus hard negatives such as manholes and road patches. Keep source roads/cameras separate across train, validation, and test; reserve 200–300 clean-road images for false-positive checks and at least 100–200 labeled pothole images per held-out split. For cracks, collect roughly 500–1,000 images per longitudinal, transverse, and alligator class and 100–200 per class in each validation/test split.

A better pretrained checkpoint could be benchmarked as another **isolated** candidate if its class names, license, and validation data are verifiable. It is not a substitute for representative labeled validation, and none was downloaded. The current evidence supports improving data and evaluating candidate models before retraining; no training was started.
