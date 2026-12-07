'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  MapPin,
  LayoutDashboard,
  PlusCircle,
  Scan,
  Cpu,
  Database,
  Layers,
  Calculator,
  Map,
  Users,
  CheckCircle2,
  AlertTriangle,
  Flame,
  ArrowRight,
  Sparkles,
  Camera,
  Activity,
  FileCheck,
  Zap,
} from 'lucide-react';
import ImageDetectionOverlay from '@/components/ImageDetectionOverlay';
import { BoundingBox, DamageType, PreprocessingMetadata } from '@/types';

export default function LandingPage() {
  const [stats, setStats] = useState({
    totalReports: 13,
    totalPotholes: 7,
    totalCracks: 4,
    highPriority: 6,
    openCases: 8,
    resolvedCases: 1,
  });

  // Interactive Demo Sandbox State
  const [selectedDemoImage, setSelectedDemoImage] = useState<string>('/samples/pothole-severe.jpg');
  const [demoDamageType, setDemoDamageType] = useState<DamageType>('Other');
  const [demoConfidence, setDemoConfidence] = useState<number>(0);
  const [demoBboxes, setDemoBboxes] = useState<BoundingBox[]>([]);
  const [demoPreprocessing, setDemoPreprocessing] = useState<PreprocessingMetadata | undefined>();
  const [demoError, setDemoError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/dashboard/stats')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.kpis) {
          setStats(data.kpis);
        }
      })
      .catch(() => {});
  }, []);

  const runDemoScan = useCallback(async (imagePath: string) => {
    setIsScanning(true);
    setSelectedDemoImage(imagePath);
    setDemoError(null);
    setDemoBboxes([]);
    setDemoPreprocessing(undefined);
    try {
      const response = await fetch('/api/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: imagePath }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'The road-damage inference service is unavailable.');
      }
      const detection = data.detection;
      setDemoDamageType(detection.damageType || 'Other');
      setDemoConfidence(detection.confidence || 0);
      setDemoBboxes(detection.bboxes || []);
      setDemoPreprocessing(detection.preprocessing);
    } catch (error) {
      setDemoError(error instanceof Error ? error.message : 'The road-damage check failed.');
      setDemoDamageType('Other');
      setDemoConfidence(0);
    } finally {
      setIsScanning(false);
    }
  }, []);

  const workflowSteps = [
    {
      num: 1,
      title: 'Add a Photo',
      desc: 'Take or choose a photo of a pothole or crack, then add its location to help crews find it.',
      icon: Camera,
      tag: 'Photo and location',
      color: 'from-blue-600 to-cyan-500',
      details: [
        {
          label: 'What happens',
          text: 'You select a photo and provide a location. The browser uses FileReader to preview the file and sends it as a base64 data URL with the report form. Browser geolocation can supply coordinates; the app calls OpenStreetMap Nominatim reverse geocoding to look up a road or locality. Manual coordinates and city presets are also available.',
        },
        {
          label: 'Photo checks and storage',
          text: 'The file picker accepts image/*, but the inference service accepts only JPEG, PNG, or WebP, up to 15 MiB and 40 million pixels. Pillow decodes the image and converts it to RGB. A camera capture is made at the camera frame size as JPEG at quality 0.92. A selected upload is not resized for storage; original bytes are saved under a generated filename only after inference succeeds.',
        },
        {
          label: 'Why this method fits this step',
          text: 'A practical advantage of a data URL is that it fits the existing single report submission flow. The original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'Multipart streaming is an alternative that avoids base64 overhead, but this app does not use it for report photos.',
        },
      ],
    },
    {
      num: 2,
      title: 'Prepare the Photo',
      desc: 'The photo is prepared for the model input; no image enhancement is applied.',
      icon: Sparkles,
      tag: 'Photo check',
      color: 'from-cyan-600 to-teal-500',
      details: [
        {
          label: 'What happens',
          text: 'The Python service decodes the image with Pillow, converts it to RGB, and passes it to Ultralytics for a 640-pixel model input while preserving aspect ratio. Noise removal and contrast enhancement are both explicitly set to none.',
        },
        {
          label: 'Why this method fits this step',
          text: 'Keeping the aspect ratio avoids stretching the road image, while the fixed input size gives the detector the dimensions it expects. The original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'The library handles model-input resizing; no separate image-enhancement algorithm is implemented. Stretching directly to 640 x 640 would avoid padding but distort shapes, while cropping or enhancement could remove or alter context; none is performed here.',
        },
      ],
    },
    {
      num: 3,
      title: 'Check for Damage',
      desc: 'The model checks the photo for potholes and three crack types.',
      icon: Scan,
      tag: 'Automatic check',
      color: 'from-indigo-600 to-blue-500',
      details: [
        {
          label: 'Model and runtime',
          text: 'The checkpoint is models/rdd2022/best.pt, publisher-described as YOLOv8n fine-tuned on RDD2022. The model family is YOLOv8n; the installed Ultralytics runtime is version 8.4.153. Inference runs on CPU. The checkpoint maps longitudinal, transverse, and alligator cracks to Crack, and pothole to Pothole. Other damage types are unsupported.',
        },
        {
          label: 'Confidence, boxes, and NMS',
          text: 'The code filters detections at confidence 0.15, allows at most 300 detections, and uses class-aware Ultralytics non-maximum suppression (NMS) at IoU 0.70 without filtering model classes. NMS ranks overlapping boxes of the same class and suppresses lower-scoring overlaps using intersection-over-union (overlap area divided by combined area). Each returned box is scaled to percentages of the original image, and boxes are sorted by confidence.',
        },
        {
          label: 'What confidence means',
          text: 'Confidence is the model score for a particular detection, not the percentage of road damaged and not a severity score. The highest-confidence box supplies the report damage type. A working connection does not establish detection accuracy; the publisher-reported metrics are unverified, and this app does not calculate accuracy.',
        },
        {
          label: 'Why this method fits this step',
          text: 'Object detection returns both a damage label and its location in the photo, which supports the existing overlay. The original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'Image classification could return a label without a box; segmentation could outline a shape more precisely but would require a different model and output. Neither alternative is implemented or compared here.',
        },
      ],
    },
    {
      num: 4,
      title: 'Assess the Damage Level',
      desc: 'A rule-based visual estimate uses normalized box area; reports still need human review.',
      icon: Flame,
      tag: 'Visual triage',
      color: 'from-amber-600 to-orange-500',
      details: [
        {
          label: 'What happens',
          text: 'YOLO returns damage classes, confidence scores, and boxes. The detection view applies existing damage-type thresholds to normalized box area for visual triage; confidence does not affect that estimate. New reports remain Needs review.',
        },
        {
          label: 'Why this method fits this step',
          text: 'The rule-based estimate uses box coverage only: potholes are Medium from 2% and High from 5%; cracks are Medium from 1.5% and High from 6%. Smaller valid boxes are Low, while invalid or ≥30% boxes need review because localization may be poor. This does not measure damaged area, depth, or physical dimensions.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'The visual estimate is a triage aid, not an engineering assessment. A human reviewer should confirm the damage and assign report severity.',
        },
      ],
    },
    {
      num: 5,
      title: 'Save the Report',
      desc: 'Your report, location, and photo are saved so road teams can review them.',
      icon: Database,
      tag: 'Saved report',
      color: 'from-purple-600 to-pink-500',
      details: [
        {
          label: 'What happens',
          text: 'After a supported detection is returned, the Next.js API saves the report fields in a local SQLite database using better-sqlite3. The default database is roadsense.db; ROAD_SENSE_DB_PATH can point to another file. SQLite is configured for write-ahead logging (WAL). A new report starts with status Open.',
        },
        {
          label: 'Photo persistence',
          text: 'For a selected upload, the original bytes are written to public/uploads with a generated UUID filename after inference succeeds, and the report stores its path plus the detection boxes and preprocessing metadata. No database or image is saved for a submission with no supported detection.',
        },
        {
          label: 'Why this method fits this step',
          text: 'A local SQLite file keeps this current single-instance setup simple to run and query; the original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'A remote database is an alternative for shared multi-instance deployments, but none is configured here.',
        },
      ],
    },
    {
      num: 6,
      title: 'Group Nearby Reports',
      desc: 'Reports about the same place are grouped together to help teams see the full issue.',
      icon: Layers,
      tag: 'Nearby reports',
      color: 'from-violet-600 to-purple-500',
      details: [
        {
          label: 'What happens',
          text: 'When a report is created, the database checks active Open, In Progress, and Assigned reports in order. It stops at the first one within 30 metres, marks the new report as a duplicate of that report (or its original), and joins or creates a report cluster. The new report is still saved.',
        },
        {
          label: 'Distance and grouping method',
          text: 'Distance uses the Haversine formula: a = sin²((phi2-phi1)/2) + cos(phi1) cos(phi2) sin²((lambda2-lambda1)/2), then d = 2R atan2(sqrt(a), sqrt(1-a)), with coordinates converted from degrees to radians and R = 6,371,000 metres. The result is an approximate great-circle distance; 30 metres is a hard-coded threshold. A seeded 25-metre setting is not used by this code path.',
        },
        {
          label: 'Why this method fits this step',
          text: 'Haversine is a practical way to compare nearby latitude/longitude points over short distances; the original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'A spatial database index could support larger datasets, but is not used here. This report deduplication is separate from visual map-marker clustering. Limitations: matching does not check damage type, stops at the first match, and does not merge all nearby groups transitively.',
        },
      ],
    },
    {
      num: 7,
      title: 'Choose What to Fix First',
      desc: 'A clear score helps teams compare damage, report count, and how recently it was reported.',
      icon: Calculator,
      tag: 'Repair priority',
      color: 'from-red-600 to-amber-600',
      details: [
        {
          label: 'Priority formula',
          text: 'A rule-based score is: 0.40 x severity + 0.30 x report count + 0.20 x damage type + 0.10 x recency. Severity scores are High 100, Medium 60, Low 25. Report-count scores are 1: 20, 2-3: 50, 4-7: 75, 8 or more: 100. Damage-type scores are Pothole 100, Surface deterioration 70, Crack 45, other 30. Recency scores are within 24 hours: 100; within 7 days: 70; within 30 days: 40; older: 15.',
        },
        {
          label: 'Result and limitations',
          text: 'The weighted sum is rounded to one decimal and bounded from 0 to 100. High is 66 or more, Medium is 31 to below 66, and Low is below 31. These are fixed rules, not an AI model. The settings page has weight controls, but this calculation uses the fixed weights above. If severity is Needs review, its 40% contribution is excluded, not guessed; the total can be lower and may understate urgency until review.',
        },
        {
          label: 'Why this method fits this step',
          text: 'A weighted rule makes the score inputs and result inspectable. The original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'A learned ranking model is an alternative, but is not used or evaluated here. The score therefore reflects only the fixed categories, thresholds, and weights above.',
        },
        {
          label: 'Separate approximate repair-cost estimate',
          text: 'Analytics calculates, but does not store, an estimate from total pothole and crack KPI counts: round((420 USD x potholes + 210 USD x cracks) x USD-to-INR rate). Existing falsy-count fallbacks are 7 potholes and 4 cracks. The fixed per-damage amounts are documented in code as USD; the illustrative default rate is 83 INR per USD and can be overridden with NEXT_PUBLIC_ROADSENSE_USD_TO_INR_RATE. The result is shown as approximate INR using Indian number grouping. Cost is not an input to priority. There is no per-report cost, itemized quote, measured damage size, or local-price data.',
        },
      ],
    },
    {
      num: 8,
      title: 'View the Map',
      desc: 'See reported damage on a map, with colors that show which repairs need attention first.',
      icon: Map,
      tag: 'Road damage map',
      color: 'from-emerald-600 to-teal-500',
      details: [
        {
          label: 'What happens',
          text: 'Leaflet via React Leaflet plots each report at its stored latitude and longitude. OpenStreetMap tiles are used first, with CARTO tiles as a fallback. Marker color represents damage type; the pin popup shows report details.',
        },
        {
          label: 'Visual marker clustering',
          text: 'react-leaflet-cluster groups visible pins using a maximum cluster radius of 36 screen pixels. Clicking a cluster zooms to its bounds; overlapping markers can be separated at maximum zoom. This is a map-display operation only: it does not change report records or the 30-metre report deduplication rule.',
        },
        {
          label: 'Why this method fits this step',
          text: 'A map makes geographic location and nearby pin density visible; the original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'Individual ungrouped pins are an alternative but can overlap at low zoom. Screen-pixel clusters change with zoom and should not be read as a geographic-radius damage group.',
        },
      ],
    },
    {
      num: 9,
      title: 'Assign a Repair Team',
      desc: 'Road teams review the repair list and assign workers to reported damage.',
      icon: Users,
      tag: 'Repair teams',
      color: 'from-blue-700 to-indigo-600',
      details: [
        {
          label: 'Assignment',
          text: 'A team is selected manually, and the report page also allows a worker to be selected. Assignment is manual; no distance, workload, or skill-matching algorithm automatically chooses a team. The API checks that the selected team or worker exists.',
        },
        {
          label: 'Repair tracking',
          text: 'The stored statuses are Open, Assigned, In Progress, Resolved, and Rejected. Operators can add repair instructions, work updates, completion notes, and before/after photos. Updates are recorded in SQLite; a first transition to Resolved records a timestamp. The interface displays Open, Assigned, In Progress, and Resolved as progress stages; Rejected is not a repair stage.',
        },
        {
          label: 'Why this method fits this step',
          text: 'Manual assignment lets a human dispatcher make the decision with local context; the original selection reason is not documented.',
        },
        {
          label: 'Alternative and trade-off',
          text: 'Automatic assignment by distance or workload is an alternative, but is not implemented. The API validates allowed statuses and assignment IDs but does not enforce a fixed sequence of status transitions.',
        },
      ],
    },
  ];

  return (
    <div data-section="overview" className="flex-1 flex flex-col bg-[#070e24] text-white">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-20 border-b border-[#14234c]">
        {/* Ambient Gradient Glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-blue-600/15 via-indigo-600/5 to-transparent pointer-events-none blur-3xl" />
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            {/* Top Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#112048] border border-[#233f82] shadow-inner text-xs font-medium text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span className="text-blue-400 font-bold uppercase tracking-wider text-[10px]">
                A clearer view of road damage
              </span>
              <span>•</span>
              <span className="text-slate-300">              Find damage and track repairs</span>
            </div>

            {/* Title & Tagline */}
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight sm:leading-none">
              <span className="text-slate-800">
                RoadSense{' '}
              </span>
              <span className="text-sky-800">
                AI
              </span>
            </h1>

            <p className="text-xl sm:text-2xl font-bold text-amber-400/90 tracking-tight">
              Find road damage. Help teams fix it.
            </p>

            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Share a photo and location of road damage. RoadSense checks for potholes and cracks, groups nearby reports,
              and helps road teams choose what to repair first.
            </p>

            {/* Three CTAs */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/report"
                className="flex items-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm bg-gradient-to-r from-red-600 via-orange-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-lg shadow-red-500/25 transition transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <PlusCircle className="w-4 h-4" />
                Report Damage
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                href="/map"
                className="flex items-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm bg-[#132247] hover:bg-[#1a2e60] border border-[#26458d] text-white shadow-lg shadow-blue-900/20 transition transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <MapPin className="w-4 h-4 text-emerald-400" />
                View Live Map
              </Link>

              <Link
                href="/dashboard"
                className="flex items-center gap-2 px-6 py-3.5 rounded-xl font-bold text-sm bg-[#0e1936] hover:bg-[#14234c] border border-[#1e346b] text-blue-300 hover:text-white transition"
              >
                <LayoutDashboard className="w-4 h-4 text-blue-400" />
                Road Team Dashboard
              </Link>
            </div>
          </div>

          {/* Live KPI Ticker */}
          <div className="mt-14 grid grid-cols-2 md:grid-cols-6 gap-3 max-w-5xl mx-auto">
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-white">{stats.totalReports}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">Total Reports</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-red-400">{stats.totalPotholes}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">Active Potholes</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-amber-400">{stats.totalCracks}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">Surface Cracks</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-rose-500">{stats.highPriority}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">High Priority</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-blue-400">{stats.openCases}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">Assigned</div>
            </div>
            <div className="p-4 rounded-xl bg-[#0c1633] border border-[#1b2f63] text-center">
              <div className="text-2xl font-black text-emerald-400">{stats.resolvedCases}</div>
              <div className="text-[11px] text-slate-400 font-medium mt-1">Repairs Verified</div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE YOLO COMPUTER VISION SANDBOX */}
      <section className="py-16 bg-[#0a122c] border-b border-[#14234c]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-3">
              <Cpu className="w-3.5 h-3.5" />
              See How a Photo Check Works
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Try a Road Damage Check
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              Choose a sample photo to see the damage the system can find.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-5xl mx-auto">
            {/* Image Preview & Overlay */}
            <div className="lg:col-span-7">
              {isScanning ? (
                <div className="aspect-4/3 rounded-2xl bg-slate-900 border border-blue-500/50 flex flex-col items-center justify-center space-y-3">
                  <div className="w-12 h-12 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"></div>
                  <span className="text-xs font-mono text-blue-300 tracking-wider">
                    Checking the photo...
                  </span>
                </div>
              ) : (
                <ImageDetectionOverlay
                  imageUrl={selectedDemoImage}
                  damageType={demoDamageType}
                  confidence={demoConfidence}
                  bboxes={demoBboxes}
                  preprocessing={demoPreprocessing}
                  statusMessage={
                    demoError ||
                    (demoPreprocessing && demoBboxes.length === 0
                      ? 'No supported road damage was detected in this photo.'
                      : 'Run a photo check to see model detections.')
                  }
                />
              )}
            </div>

            {/* Sample Selector & Info */}
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Run a check on a sample photo:
              </div>

              {/* Preset 1: Pothole */}
              <button
                onClick={() => void runDemoScan('/samples/pothole-severe.jpg')}
                className={`w-full p-3.5 rounded-xl text-left border transition flex items-center gap-3 ${
                  demoDamageType === 'Pothole'
                    ? 'bg-blue-600/20 border-blue-500 text-white'
                    : 'bg-[#0f1b3c] border-[#1d3269] text-slate-300 hover:bg-[#162753]'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-red-500/20 border border-red-500/40 flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <div className="font-bold text-xs">Deep Asphalt Pothole</div>
                  <div className="text-[11px] text-slate-400">
                    Sample photo • model determines detections
                  </div>
                </div>
              </button>

              {/* Preset 2: Severe Crack */}
              <button
                onClick={() => void runDemoScan('/samples/crack-severe.jpg')}
                className={`w-full p-3.5 rounded-xl text-left border transition flex items-center gap-3 ${
                  demoDamageType === 'Crack'
                    ? 'bg-blue-600/20 border-blue-500 text-white'
                    : 'bg-[#0f1b3c] border-[#1d3269] text-slate-300 hover:bg-[#162753]'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <div className="font-bold text-xs">Road Crack</div>
                  <div className="text-[11px] text-slate-400">
                    Sample photo • model determines detections
                  </div>
                </div>
              </button>

              <div className="pt-2">
                <Link
                  href="/report"
                  className="w-full py-3 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  Upload a Photo and Report Damage
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9-STEP VISUAL WORKFLOW SECTION */}
      <section className="py-20 bg-[#070e24] relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold mb-3">
              <Zap className="w-3.5 h-3.5" />
              From Report to Repair
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
              How a Report Becomes a Repair
            </h2>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">
              Follow each step, from sending a photo to a road team completing a repair.
            </p>
          </div>

          {/* Workflow Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {workflowSteps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="p-6 rounded-2xl bg-[#0b1633] border border-[#1b2f63] hover:border-blue-500/50 transition-all duration-300 group flex flex-col justify-between hover:shadow-xl hover:shadow-blue-500/10"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-xs font-black text-blue-400 font-mono">
                        0{step.num}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        {step.tag}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 p-0.5">
                        <div className="w-full h-full bg-[#0b1633] rounded-[10px] flex items-center justify-center">
                          <Icon className="w-5 h-5 text-blue-400 group-hover:text-amber-400 transition" />
                        </div>
                      </div>
                      <h3 className="text-base font-bold text-white group-hover:text-blue-300 transition">
                        {step.title}
                      </h3>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-4">{step.desc}</p>

                    <details className="group/details mb-4">
                      <summary
                        aria-label={`Details for step ${step.num}: ${step.title}`}
                        className="flex cursor-pointer list-none items-center justify-between rounded-lg border border-[#294174] bg-[#101f43] px-3 py-2 text-xs font-semibold text-blue-200 transition hover:border-blue-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 [&::-webkit-details-marker]:hidden"
                      >
                        <span>Details</span>
                        <span aria-hidden="true" className="text-sm">+</span>
                      </summary>
                      <div className="mt-2 space-y-3 rounded-xl border border-[#1b2f63] bg-[#09132b] p-3">
                        {step.details.map((detail) => (
                          <div key={detail.label}>
                            <h4 className="text-[11px] font-bold text-blue-200">{detail.label}</h4>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{detail.text}</p>
                          </div>
                        ))}
                      </div>
                    </details>
                  </div>

                  <div className="pt-3 border-t border-[#14234c] flex items-center justify-between text-[11px] text-slate-500">
                    <span>{step.num <= 4 ? 'Photo check' : step.num <= 7 ? 'Review' : 'Repair'}</span>
                    <span className="text-blue-400 font-semibold group-hover:translate-x-1 transition">
                      Step {step.num} →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PRIORITY FORMULA CITATION SECTION */}
      <section className="py-16 bg-[#0a1431] border-t border-[#1b2f63]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-8 rounded-3xl bg-gradient-to-br from-[#0e1c40] via-[#101f49] to-[#0b1633] border border-[#234185] shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  How repair priority works
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white mt-2">
                  How Repair Priority Is Set
                </h3>
              </div>
              <Link
                href="/priority-queue"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 self-start sm:self-auto"
              >
                View Repair Priorities <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Each report gets a score from 0 to 100. Damage level, number of reports, damage type, and report age
              help road teams decide what to fix first:
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3.5 rounded-xl bg-[#091228] border border-[#1b2f63]">
                <div className="text-xl font-black text-red-400">40%</div>
                <div className="text-xs font-bold text-white mt-0.5">Damage Level</div>
                <div className="text-[10px] text-slate-400 mt-1">High: 100 • Med: 60 • Low: 25</div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#091228] border border-[#1b2f63]">
                <div className="text-xl font-black text-blue-400">30%</div>
                <div className="text-xs font-bold text-white mt-0.5">Number of Reports</div>
                <div className="text-[10px] text-slate-400 mt-1">1: 20 • 2-3: 50 • 4-7: 75 • 8+: 100</div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#091228] border border-[#1b2f63]">
                <div className="text-xl font-black text-purple-400">20%</div>
                <div className="text-xs font-bold text-white mt-0.5">Damage Type</div>
                <div className="text-[10px] text-slate-400 mt-1">Pothole: 100 • Surface: 70 • Crack: 45</div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#091228] border border-[#1b2f63]">
                <div className="text-xl font-black text-emerald-400">10%</div>
                <div className="text-xs font-bold text-white mt-0.5">Report Age</div>
                <div className="text-[10px] text-slate-400 mt-1">&lt;24h: 100 • &lt;7d: 70 • &lt;30d: 40</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black/40 border border-slate-700/80 font-mono text-xs text-blue-300 text-center">
              Repair priority score = damage level (40%) + number of reports (30%) + damage type (20%) + report age (10%)
            </div>
          </div>
        </div>
      </section>

      {/* THREE PERSONA LAUNCHPAD */}
      <section className="py-16 bg-[#070e24] border-t border-[#14234c]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Who Uses RoadSense?
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              Choose the view that fits what you need to do.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {/* Citizen */}
            <div className="p-6 rounded-2xl bg-[#0b1633] border border-[#1b2f63] flex flex-col justify-between space-y-4">
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mb-3">
                  <Camera className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="font-bold text-base text-white">Community Reporter</h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Take a photo of road damage and follow repair progress on the map.
                </p>
              </div>
              <Link
                href="/report"
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white text-center transition"
              >
                Report Damage
              </Link>
            </div>

            {/* Authority Admin */}
            <div className="p-6 rounded-2xl bg-[#0b1633] border border-[#1b2f63] flex flex-col justify-between space-y-4">
              <div>
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center mb-3">
                  <LayoutDashboard className="w-5 h-5 text-blue-400" />
                </div>
                <h3 className="font-bold text-base text-white">Road Authority Administrator</h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Access municipal KPIs, monitor duplicate 30m clustering, manage priority queues, and allocate
                  asphalt repair budgets.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white text-center transition"
              >
                Open Admin Dashboard
              </Link>
            </div>

            {/* Maintenance Team */}
            <div className="p-6 rounded-2xl bg-[#0b1633] border border-[#1b2f63] flex flex-col justify-between space-y-4">
              <div>
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mb-3">
                  <Users className="w-5 h-5 text-amber-400" />
                </div>
                <h3 className="font-bold text-base text-white">Maintenance Team / Operator</h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Field view for patch crews. Review assigned work orders, navigate to GPS coordinates, and log
                  resolved repairs with completion notes.
                </p>
              </div>
              <Link
                href="/teams"
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white text-center transition"
              >
                Manage Maintenance Teams
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
