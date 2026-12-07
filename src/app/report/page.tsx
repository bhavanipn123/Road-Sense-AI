'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Camera,
  Upload,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Flame,
  ArrowRight,
  ShieldCheck,
  Video,
  Sparkles,
  Cpu,
  RefreshCw,
  Layers,
  Compass,
} from 'lucide-react';
import ImageDetectionOverlay from '@/components/ImageDetectionOverlay';
import {
  estimateVisualSeverity,
  isLowConfidence,
  visualSeverityClasses,
} from '@/lib/visual-severity';
import { RoadDamageReport } from '@/types';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const timeout = setTimeout(() => {
      reader.onload = null;
      reader.onerror = null;
      reader.onabort = null;
      reader.abort();
      reject(new Error('Reading the selected photo took too long. Please choose it again.'));
    }, 15_000);
    const clearReadTimeout = () => clearTimeout(timeout);
    reader.onload = () => {
      clearReadTimeout();
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected photo.'));
      }
    };
    reader.onerror = () => {
      clearReadTimeout();
      reject(new Error('Could not read the selected photo.'));
    };
    reader.onabort = () => {
      clearReadTimeout();
      reject(new Error('Reading the selected photo was interrupted. Please choose it again.'));
    };
    reader.readAsDataURL(file);
  });
}

function createSubmissionKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function ReportDamagePage() {
  const router = useRouter();

  // Form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('/samples/pothole-severe.jpg');
  const [imageFilename, setImageFilename] = useState<string>('pothole-severe.jpg');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const imageSelectionId = useRef(0);
  const submissionKeyRef = useRef<string | null>(null);
  const submissionInFlightRef = useRef(false);

  const [latitude, setLatitude] = useState<string>('12.9279');
  const [longitude, setLongitude] = useState<string>('77.6834');
  const [roadName, setRoadName] = useState<string>('Outer Ring Road (ORR), Bellandur, Bengaluru');
  const [landmark, setLandmark] = useState<string>('Near RMZ EcoSpace Tech Park Bus Stop');
  const [notes, setNotes] = useState<string>('Deep 15-inch crater in bus lane, causing two-wheelers and autos to abruptly swerve.');
  const [reportedByName, setReportedByName] = useState<string>('Rahul Sharma');
  const [reportedByContact, setReportedByContact] = useState<string>('+91 98450 12345');
  const [locationConsent, setLocationConsent] = useState<boolean>(false);
  const [consentError, setConsentError] = useState<boolean>(false);

  // Geo status
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoSuccess, setGeoSuccess] = useState<boolean>(true);

  // Submission pipeline animation state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [submissionResult, setSubmissionResult] = useState<{
    report: RoadDamageReport;
    isClustered: boolean;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const progressStages = [
    { label: 'Uploading your photo', icon: Upload },
    { label: 'Preparing the photo for review', icon: Sparkles },
    { label: 'Checking for road damage', icon: Cpu },
    { label: 'Saving your report', icon: CheckCircle2 },
  ];
  const detections = submissionResult?.report.bboxes ?? [];
  const potholeCount = detections.filter((box) => box.label === 'Pothole').length;
  const crackCount = detections.filter((box) => box.label === 'Crack').length;
  const otherDamageCount = detections.length - potholeCount - crackCount;
  const priorityProgressWidth = submissionResult
    ? Math.max(0, Math.min(100, submissionResult.report.priorityScore))
    : 0;

  // Quick Indian City Presets
  const selectCityPreset = (road: string, lat: string, lng: string, lmark: string) => {
    submissionKeyRef.current = null;
    setRoadName(road);
    setLatitude(lat);
    setLongitude(lng);
    setLandmark(lmark);
    setGeoSuccess(true);
    setGeoError(null);
  };

  // Geolocation trigger with automated Reverse Geocoding
  const handleGetLocation = () => {
    submissionKeyRef.current = null;
    setIsLocating(true);
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      setIsLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude.toFixed(5);
        const lng = position.coords.longitude.toFixed(5);
        setLatitude(lat);
        setLongitude(lng);
        setIsLocating(false);
        setGeoSuccess(true);

        // Automatically reverse geocode real Indian street/city from OpenStreetMap
        try {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          if (revRes.ok) {
            const revData = await revRes.json();
            const addr = revData.address || {};
            const street = addr.road || addr.highway || addr.suburb || addr.neighbourhood || addr.city_district || '';
            const city = addr.city || addr.town || addr.county || addr.state || 'India';
            if (street && city) {
              setRoadName(`${street}, ${city}`);
            } else if (street || city) {
              setRoadName(street || city);
            }
            if (addr.neighbourhood || addr.suburb) {
              setLandmark(`Near ${addr.neighbourhood || addr.suburb || 'Current Location'}`);
            }
          }
        } catch (revErr) {
          console.warn('Reverse geocoding network notice:', revErr);
        }
      },
      (error) => {
        console.warn('Geolocation failed or permission denied:', error.message);
        setGeoError('GPS permission denied or timeout. You can pick your city below or enter coordinates directly.');
        setIsLocating(false);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Image Upload handler
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      submissionKeyRef.current = null;
      const selectionId = ++imageSelectionId.current;
      setImageFile(file);
      setImageFilename(file.name);
      setErrorMessage(null);
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        if (selectionId === imageSelectionId.current && typeof uploadEvent.target?.result === 'string') {
          setImagePreview(uploadEvent.target.result);
        }
      };
      reader.onerror = () => {
        if (selectionId === imageSelectionId.current) {
          setErrorMessage('Could not preview the selected photo. Please choose another image.');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const openCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera access is unavailable. Open this page over HTTPS (or localhost) in a supported browser.');
      setCameraOpen(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      setCameraStream(stream);
      setCameraOpen(true);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      setCameraError(name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access in your browser settings, then try again.'
        : name === 'NotFoundError'
        ? 'No camera was found on this device.'
        : 'Could not open the camera. Check that it is not being used by another app and try again.');
      setCameraOpen(true);
    }
  };

  const closeCamera = () => {
    setCameraOpen(false);
    setCameraStream(null);
    setCameraError(null);
  };

  const captureCameraPhoto = () => {
    submissionKeyRef.current = null;
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Please wait a moment and try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('Could not capture the camera image. Please try again.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const photoName = `roadsense-${Date.now()}.jpg`;
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError('Could not save the captured photo. Please try again.');
        return;
      }
      imageSelectionId.current += 1;
      setImageFile(new File([blob], photoName, { type: 'image/jpeg' }));
      setImageFilename(photoName);
      setImagePreview(canvas.toDataURL('image/jpeg', 0.92));
      setErrorMessage(null);
      closeCamera();
    }, 'image/jpeg', 0.92);
  };

  useEffect(() => {
    if (!cameraStream) return;
    const video = cameraVideoRef.current;
    if (video) {
      video.srcObject = cameraStream;
      void video.play().catch(() => setCameraError('Could not start the live camera preview.'));
    }
    return () => cameraStream.getTracks().forEach((track) => track.stop());
  }, [cameraStream]);

  // Preset sample picker with full location synchronization
  const handleSelectSample = (
    samplePath: string,
    name: string,
    road: string,
    lat: string,
    lng: string,
    lm: string
  ) => {
    submissionKeyRef.current = null;
    imageSelectionId.current += 1;
    setImageFile(null);
    setImagePreview(samplePath);
    setImageFilename(name);
    setErrorMessage(null);
    setRoadName(road);
    setLatitude(lat);
    setLongitude(lng);
    setLandmark(lm);
    setGeoSuccess(true);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionInFlightRef.current) return;
    setErrorMessage(null);

    if (!latitude || !longitude) {
      setErrorMessage('GPS Latitude and Longitude coordinates are required.');
      return;
    }

    if (!roadName) {
      setErrorMessage('Please provide a Road Name or Landmark.');
      return;
    }

    if (!locationConsent) {
      setConsentError(true);
      return;
    }

    submissionInFlightRef.current = true;
    setIsSubmitting(true);
    setCurrentStep(0);

    try {
      const submissionKey = submissionKeyRef.current || createSubmissionKey();
      submissionKeyRef.current = submissionKey;
      setCurrentStep(1);
      const payload = {
        imageUrl: imageFile ? await readFileAsDataUrl(imageFile) : imagePreview,
        submissionKey,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        roadName,
        landmark,
        notes,
        reportedByName,
        reportedByContact,
        locationConsent,
      };

      setCurrentStep(2);
      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(65_000),
      });

      let data: {
        success?: boolean;
        report?: RoadDamageReport;
        isClustered?: boolean;
        error?: string;
      };
      try {
        data = await response.json();
      } catch {
        throw new Error('The server returned an unreadable response. Your details are still here; please retry.');
      }

      if (!response.ok || !data.success) {
        throw new Error(data.error || `Report submission failed (HTTP ${response.status}). Please retry.`);
      }

      if (!data.report) {
        throw new Error('The server did not return the saved report. Your details are still here; please retry.');
      }

      setCurrentStep(progressStages.length);
      setSubmissionResult({
        report: data.report,
        isClustered: data.isClustered === true,
      });
    } catch (error) {
      const message = error instanceof Error && error.name === 'TimeoutError'
        ? 'The report submission timed out. Your details are still here; please retry. A saved report will not be duplicated.'
        : error instanceof TypeError
        ? 'Could not reach the report service. Check that the website is running, then retry. Your details are still here.'
        : error instanceof Error
        ? error.message
        : 'Report submission failed. Your details are still here; please retry.';
      setErrorMessage(message);
    } finally {
      submissionInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div data-section="reports" className="flex-1 bg-[#070e24] py-10 px-4 sm:px-6 lg:px-8 text-white">
      <div className={`${submissionResult ? 'max-w-[1600px]' : 'max-w-4xl'} mx-auto`}>
        {/* Title & Info */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold mb-3">
            <Camera className="w-3.5 h-3.5" />
            Report road damage
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Tell Us About Road Damage
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Take or upload a photo of a pothole or crack. Add the location so road teams can find it.
            We will check the photo and look for other reports nearby.
          </p>
        </div>

        {cameraOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Take a photo">
            <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-[#294174] bg-[#0c1837] p-4 shadow-2xl sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-white">Take a live photo</h2>
                  <p className="text-xs text-slate-400">Point the camera at the road damage, then capture.</p>
                </div>
                <button type="button" onClick={closeCamera} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white">Close</button>
              </div>
              {cameraStream ? (
                <video ref={cameraVideoRef} autoPlay playsInline muted className="max-h-[65vh] min-h-56 w-full rounded-xl bg-black object-contain" />
              ) : (
                <div className="flex min-h-48 items-center justify-center rounded-xl bg-black px-5 text-center text-sm text-slate-300">
                  {cameraError || 'Starting camera…'}
                </div>
              )}
              {cameraError && cameraStream && <p className="text-xs text-amber-300" role="alert">{cameraError}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {cameraError && !cameraStream && <button type="button" onClick={openCamera} className="rounded-lg border border-blue-400/40 px-4 py-2 text-sm font-semibold text-blue-200 hover:bg-blue-500/10">Try Again</button>}
                <button type="button" onClick={captureCameraPhoto} disabled={!cameraStream} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">
                  <Camera className="h-4 w-4" />Capture Photo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SUBMISSION PROGRESS MODAL */}
        {isSubmitting && !submissionResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="bg-[#0e1c40] border border-[#234185] rounded-3xl p-8 max-w-lg w-full shadow-2xl space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center animate-pulse">
                  <Cpu className="w-7 h-7 text-blue-400" />
                </div>
                <h3 className="text-xl font-bold text-white">Checking Your Report</h3>
                <p className="text-xs text-slate-400" role="status" aria-live="polite">
                  Checking the photo and saving your report. The local model check can take up to 60 seconds.
                </p>
              </div>

              {/* Progress Steps List */}
              <div className="space-y-3" aria-live="polite">
                {progressStages.map((stage, index) => {
                  const Icon = stage.icon;
                  const isDone = index < currentStep;
                  const isCurrent = index === currentStep;

                  return (
                    <div
                      key={stage.label}
                      className={`flex items-center gap-3 p-2.5 rounded-xl text-xs transition duration-200 ${
                        isCurrent
                          ? 'bg-blue-600/30 border border-blue-500 text-white font-semibold'
                          : isDone
                          ? 'bg-[#091228] text-slate-300'
                          : 'text-slate-600'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : isCurrent
                            ? 'bg-blue-500 text-white animate-spin'
                            : 'bg-slate-800 text-slate-600'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : isCurrent ? (
                          <RefreshCw className="w-3.5 h-3.5" />
                        ) : (
                          <Icon className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <span className="flex-1">{stage.label}</span>
                      {isDone && <span className="text-[10px] text-emerald-400 font-bold">Done</span>}
                      {isCurrent && <span className="text-[10px] text-blue-400 font-bold">Processing</span>}
                    </div>
                  );
                })}
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                <div
                  className="bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400 h-2 transition-all duration-300"
                  style={{ width: `${((currentStep + 1) / progressStages.length) * 100}%` }}
                ></div>
              </div>
            </div>
          </div>
        )}

        {/* SUBMISSION SUCCESS VIEW */}
        {submissionResult && (
          <div className="p-4 sm:p-6 lg:p-8 rounded-3xl bg-[#0c1838] border border-[#233f82] shadow-2xl space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 pb-6 border-b border-[#1b2f63]">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
              <div>
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Report Sent
                </span>
                <h2 className="text-2xl font-black text-white mt-1">
                  Report #{submissionResult.report.reportNumber}
                </h2>
                <p className="text-xs text-slate-400">
                  Your report is saved. The photo has been checked for road damage.
                </p>
              </div>
            </div>

            {/* Clustering alert if merged */}
            {submissionResult.isClustered && (
              <div className="p-4 rounded-2xl bg-blue-950/60 border border-blue-700/60 flex items-start gap-3">
                <Layers className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-blue-300">
                    Nearby Report Found
                  </div>
                  <p className="text-slate-300 mt-0.5">
                    Your report was added to the existing road issue near {submissionResult.report.roadName}.
                    It now has{' '}
                    <span className="text-emerald-400 font-bold">
                      {submissionResult.report.numberOfReports} total reports
                    </span>
                    . The repair priority has been updated.
                  </p>
                </div>
              </div>
            )}

            {/* Score & AI Detection Summary Card */}
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(18rem,0.82fr)_minmax(0,1.8fr)] lg:gap-8">
              <div className="min-w-0 space-y-4">
                <section className="rounded-2xl border border-[#1b2f63] bg-[#081126] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        Repair Priority
                      </h3>
                      <p className="mt-1 text-[11px] text-slate-400">Priority score from the existing report calculation</p>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        submissionResult.report.priorityLevel === 'High'
                          ? 'border-red-500/30 bg-red-500/20 text-red-400'
                          : submissionResult.report.priorityLevel === 'Medium'
                          ? 'border-amber-500/30 bg-amber-500/20 text-amber-400'
                          : 'border-emerald-500/30 bg-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      {submissionResult.report.priorityLevel} Priority
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-5xl font-black tracking-tight text-white">
                      {submissionResult.report.priorityScore}
                    </span>
                    <span className="text-sm text-slate-400">/ 100</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Repair priority score"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={priorityProgressWidth}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${
                        submissionResult.report.priorityLevel === 'High'
                          ? 'bg-red-500'
                          : submissionResult.report.priorityLevel === 'Medium'
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${priorityProgressWidth}%` }}
                    />
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Damage Type</div>
                      <div className="mt-1 text-sm font-bold text-white">{submissionResult.report.damageType}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Damage Level</div>
                      <div className="mt-1 text-sm font-bold text-white">{submissionResult.report.severity}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Location</div>
                      <div className="mt-1 text-sm text-slate-200">{submissionResult.report.roadName || 'Location unavailable'}</div>
                      {submissionResult.report.landmark && (
                        <div className="mt-0.5 text-xs text-slate-400">{submissionResult.report.landmark}</div>
                      )}
                    </div>
                  </div>

                  {submissionResult.report.severity === 'Needs review' ? (
                    <p className="mt-4 text-[11px] text-amber-300">
                      The detections do not provide a usable bounded area for a severity estimate.
                    </p>
                  ) : (
                    <p className="mt-4 text-[11px] text-slate-400">
                      Image-based estimate from model boxes; it does not measure depth or physical damage.
                    </p>
                  )}
                  {isLowConfidence(submissionResult.report.confidence) && (
                    <p className="mt-2 text-xs font-semibold text-amber-300">
                      Low confidence — the model score is not a calibrated probability.
                    </p>
                  )}
                </section>

                <section className="rounded-2xl border border-[#1b2f63] bg-[#081126] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Detection Summary
                    </h3>
                    <span className="text-xs font-semibold text-slate-400">
                      {detections.length} {detections.length === 1 ? 'detection' : 'detections'}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-red-500/10 px-3 py-1.5 font-semibold text-red-300">
                      Potholes: {potholeCount}
                    </span>
                    <span className="rounded-full bg-orange-500/10 px-3 py-1.5 font-semibold text-orange-300">
                      Cracks: {crackCount}
                    </span>
                    {otherDamageCount > 0 && (
                      <span className="rounded-full bg-slate-700/60 px-3 py-1.5 font-semibold text-slate-300">
                        Other: {otherDamageCount}
                      </span>
                    )}
                  </div>

                  {detections.length > 0 ? (
                    <ul className="mt-4 space-y-2">
                      {detections.map((box, index) => {
                        const severity = estimateVisualSeverity(box);
                        const colors = visualSeverityClasses(severity);
                        return (
                          <li
                            key={box.id || `${box.label}-${index}`}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${colors.surface} border-slate-700/40`}
                          >
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {box.label} <span className="font-medium text-slate-600">#{index + 1}</span>
                              </div>
                              <div className={`mt-0.5 text-xs font-semibold ${colors.text}`}>
                                {severity}
                                {isLowConfidence(box.confidence) && ' · Low confidence'}
                              </div>
                            </div>
                            <div className="text-sm font-bold text-slate-800">
                              {(box.confidence * 100).toFixed(1)}%
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-4 text-xs text-slate-400">
                      No individual bounding-box detections are available for this report.
                    </p>
                  )}
                </section>
              </div>

              {/* Annotated Image */}
              <div className="min-w-0">
                <ImageDetectionOverlay
                  imageUrl={submissionResult.report.imageUrl}
                  damageType={submissionResult.report.damageType}
                  confidence={submissionResult.report.confidence}
                  bboxes={submissionResult.report.bboxes}
                  preprocessing={submissionResult.report.preprocessing}
                />
              </div>
            </div>

            {/* Next Steps CTA */}
            <div className="pt-4 flex flex-wrap items-center gap-3">
              <Link
                href={`/reports/${submissionResult.report.id}`}
                className="px-5 py-3 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-2 transition"
              >
                View Report <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                href="/map"
                className="px-5 py-3 rounded-xl font-bold text-xs bg-[#112048] hover:bg-[#1a2d61] text-slate-200 border border-[#213b7a] flex items-center gap-2 transition"
              >
                <MapPin className="w-4 h-4 text-emerald-400" />
                View on Live Map
              </Link>

              <button
                onClick={() => {
                  setSubmissionResult(null);
                  setIsSubmitting(false);
                  submissionKeyRef.current = null;
                }}
                className="px-5 py-3 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              >
                Send Another Report
              </button>
            </div>
          </div>
        )}

        {/* REPORT SUBMISSION FORM */}
        {!submissionResult && (
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Error banner */}
            {errorMessage && (
              <div role="alert" className="p-4 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 text-xs flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* SECTION 1: PHOTO & VIDEO CAPTURE */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#162753]">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-400" />
                  1. Capture or Select Road Damage Photo
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">Step 1 of 4</span>
              </div>

              {/* Sample presets for fast 1-click test */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Quick Demo Preset (or upload your own photo below):
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectSample(
                        '/samples/pothole-severe.jpg',
                        'pothole-severe.jpg',
                        'Outer Ring Road (ORR), Bellandur, Bengaluru',
                        '12.9279',
                        '77.6834',
                        'Near RMZ EcoSpace Tech Park Bus Stop'
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left text-xs transition flex items-center gap-2.5 ${
                      imageFilename === 'pothole-severe.jpg'
                        ? 'bg-blue-600/30 border-blue-500 text-white'
                        : 'bg-[#091228] border-[#1b2f63] text-slate-300 hover:bg-[#101e42]'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-red-500/20 flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4 text-red-400" />
                    </div>
                    <div className="truncate">
                      <div className="font-bold">Pothole sample</div>
                      <div className="text-[10px] text-slate-400">ORR, Bengaluru</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSelectSample(
                        '/samples/crack-severe.jpg',
                        'crack-severe.jpg',
                        'Western Express Highway (WEH), Andheri East, Mumbai',
                        '19.1121',
                        '72.8709',
                        'Near Andheri Flyover Southbound Ramp'
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left text-xs transition flex items-center gap-2.5 ${
                      imageFilename === 'crack-severe.jpg'
                        ? 'bg-blue-600/30 border-blue-500 text-white'
                        : 'bg-[#091228] border-[#1b2f63] text-slate-300 hover:bg-[#101e42]'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="truncate">
                      <div className="font-bold">Crack sample</div>
                      <div className="text-[10px] text-slate-400">WEH, Mumbai</div>
                    </div>
                  </button>

                </div>
              </div>

              {/* Direct camera capture and file upload are separate actions. */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="block text-xs font-semibold text-slate-300 mb-2">
                    Take a photo:
                  </div>
                  <button type="button" onClick={openCamera} className="w-full flex flex-col items-center justify-center h-32 px-4 rounded-xl border-2 border-dashed border-blue-500/60 hover:border-blue-400 bg-[#091228] hover:bg-[#0f1d3f] transition cursor-pointer text-center">
                    <Camera className="w-6 h-6 text-blue-400 mb-1" />
                    <span className="text-xs font-medium text-slate-200">
                      Open Camera
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">
                      Uses the rear camera when available
                    </span>
                  </button>
                </div>

                <div>
                  <div className="block text-xs font-semibold text-slate-300 mb-2">
                    Choose an existing photo:
                  </div>
                  <label className="flex flex-col items-center justify-center h-32 px-4 rounded-xl border-2 border-dashed border-[#233f82] hover:border-blue-500 bg-[#091228] hover:bg-[#0f1d3f] transition cursor-pointer text-center">
                    <Upload className="w-6 h-6 text-blue-400 mb-1" />
                    <span className="text-xs font-medium text-slate-200">
                      Browse Files
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">
                      JPG, PNG, WebP (Max 15MB)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Optional Video Upload:
                  </label>
                  <label className="flex flex-col items-center justify-center h-32 px-4 rounded-xl border-2 border-dashed border-[#1f3770] hover:border-blue-500 bg-[#091228] hover:bg-[#0f1d3f] transition cursor-pointer text-center">
                    <Video className="w-6 h-6 text-purple-400 mb-1" />
                    <span className="text-xs font-medium text-slate-200">
                      {videoFile ? videoFile.name : 'Upload Dashcam / Video Clip'}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">
                      MP4, MOV, WebM (Optional)
                    </span>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Image Preview */}
              {imagePreview && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-400 mb-1.5">
                    Selected Image Preview:
                  </div>
                  <div className="relative aspect-4/3 max-h-72 w-full max-w-md rounded-xl overflow-hidden bg-slate-950 border border-slate-700">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imagePreview}
                      alt="Selected road defect"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 text-white font-mono text-[10px]">
                      {imageFilename}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 2: GPS TELEMETRY & LOCATION */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#162753]">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  2. GPS Location & Road Landmark
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">Step 2 of 4</span>
              </div>

              {/* Automatic Geolocation Trigger */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleGetLocation}
                  disabled={isLocating}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 transition"
                >
                  <Compass className={`w-4 h-4 ${isLocating ? 'animate-spin' : ''}`} />
                  {isLocating ? 'Acquiring GPS & Reverse Geocoding...' : 'Capture Current GPS Location'}
                </button>

                {geoSuccess && (
                  <span className="text-[11px] text-emerald-400 flex items-center gap-1 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" /> High Accuracy Coordinates & Road Identified
                  </span>
                )}
              </div>

              {geoError && (
                <div className="text-[11px] text-amber-300 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30">
                  {geoError}
                </div>
              )}

              {/* 1-Tap Quick Indian City Presets */}
              <div className="pt-1">
                <div className="text-[11px] font-semibold text-slate-400 mb-2 flex items-center gap-1.5">
                  <span>🇮🇳</span> Or select standard Indian metro corridor:
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'Outer Ring Road (ORR), Bellandur, Bengaluru',
                        '12.9279',
                        '77.6834',
                        'Near RMZ EcoSpace Tech Park Bus Stop'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🏢 Bengaluru (ORR)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'Mahatma Gandhi Ring Road near AIIMS, New Delhi',
                        '28.5690',
                        '77.2088',
                        'Near AIIMS Underpass Metro Pillar 42'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🌆 Delhi NCR (Ring Rd)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'Western Express Highway (WEH), Andheri East, Mumbai',
                        '19.1121',
                        '72.8709',
                        'Near Andheri Flyover Southbound Ramp'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🌊 Mumbai (WEH)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'Hitec City Main Road, Cyberabad, Hyderabad',
                        '17.4492',
                        '78.3829',
                        'Near Cyber Towers Junction'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🏛️ Hyderabad (Hitec City)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'OMR IT Highway, Sholinganallur, Chennai',
                        '12.9712',
                        '80.2443',
                        'Near Sholinganallur Signal Junction'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🌴 Chennai (OMR)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'NH-44 Express Corridor, Nagpur Bypass',
                        '21.1458',
                        '79.0882',
                        'Near Zero Mile Toll Plaza'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🛣️ Nagpur (NH-44)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'EM Bypass near Science City, Kolkata',
                        '22.5726',
                        '88.3639',
                        'Near Maa Flyover Interchange'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🏙️ Kolkata (EM Bypass)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      selectCityPreset(
                        'JM Road & FC Road Junction, Shivajinagar, Pune',
                        '18.5204',
                        '73.8567',
                        'Near Deccan Gymkhana Bus Stop'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#0e1b3d] hover:bg-blue-600 hover:text-white border border-[#213b7a] text-slate-200 transition"
                  >
                    🏎️ Pune (JM Road)
                  </button>
                </div>
              </div>

              {/* Coordinates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Latitude (Decimal Degrees) *
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={latitude}
                    onChange={(e) => {
                      submissionKeyRef.current = null;
                      setLatitude(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                    placeholder="e.g. 28.5690 (Delhi) or 12.9279 (Bengaluru)"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Longitude (Decimal Degrees) *
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    required
                    value={longitude}
                    onChange={(e) => {
                      submissionKeyRef.current = null;
                      setLongitude(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                    placeholder="e.g. 77.2088 (Delhi) or 77.6834 (Bengaluru)"
                  />
                </div>
              </div>

              {/* Road Name & Landmark */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Road Name / Street / Intersection *
                  </label>
                  <input
                    type="text"
                    required
                    value={roadName}
                    onChange={(e) => {
                      submissionKeyRef.current = null;
                      setRoadName(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none focus:border-blue-500"
                    placeholder="e.g. Mahatma Gandhi Ring Road or Western Express Highway"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Landmark or Cross-Street (Optional)
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => {
                      submissionKeyRef.current = null;
                      setLandmark(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none focus:border-blue-500"
                    placeholder="e.g. Near Metro Pillar #42 / Bus Shelter"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 3: DAMAGE CLASSIFICATION & NOTES */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#162753]">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-purple-400" />
                  3. Damage Type and Notes
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">Step 3 of 4</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="block text-xs font-semibold text-slate-300 mb-1.5">
                    AI-supported damage classes
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">
                    The model checks this photo for potholes and three crack types. Other damage types are not detected by this model.
                  </p>
                </div>

                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3" role="status">
                  <div className="text-xs font-semibold text-blue-200">Damage level: Image-based estimate</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                    The estimate uses supported model boxes, separately from confidence. It does not measure pothole depth or crack width; poorly localized boxes remain unassessed.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Your Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={reportedByName}
                    onChange={(e) => {
                      submissionKeyRef.current = null;
                      setReportedByName(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none focus:border-blue-500"
                    placeholder="e.g. Jane Doe"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => {
                    submissionKeyRef.current = null;
                    setNotes(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#091228] border border-[#1b2f63] text-white text-xs focus:outline-none focus:border-blue-500 resize-none"
                  placeholder="Describe where the damage is and anything road teams should know..."
                />
              </div>
            </div>

            {/* SECTION 4: LOCATION CONSENT & SUBMIT */}
            <div className="p-6 rounded-2xl bg-[#0c1633] border border-[#1b2f63] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#162753]">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                  4. Civic Sharing Consent & Verification
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">Step 4 of 4</span>
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={locationConsent}
                  aria-invalid={consentError}
                  aria-describedby={consentError ? 'location-consent-error' : undefined}
                  onInvalid={(event) => {
                    event.preventDefault();
                    setConsentError(true);
                  }}
                  onChange={(e) => {
                    setLocationConsent(e.target.checked);
                    if (e.target.checked) {
                      setConsentError(false);
                    }
                  }}
                  className="mt-1 w-4 h-4 rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs text-slate-300 leading-relaxed">
                  I consent to sharing this road damage photo and GPS coordinates with municipal road
                  authorities and public safety dispatchers for road repair prioritization and
                  duplicate clustering.
                </span>
              </label>
              {consentError && (
                <p id="location-consent-error" role="alert" className="text-xs text-red-300">
                  Please check the consent box above to share this photo and its location with road authorities before submitting.
                </p>
              )}

              <div className="pt-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-xl font-extrabold text-sm bg-gradient-to-r from-red-600 via-orange-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white shadow-xl shadow-red-500/20 transition transform active:scale-[0.99] flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Send Report and Check Photo
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
