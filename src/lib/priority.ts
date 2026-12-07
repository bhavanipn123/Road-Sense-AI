import { DamageType, SeverityLevel, PriorityLevel, PriorityBreakdown } from '@/types';

/**
 * Calculates normalized scores and weighted priority score (0-100)
 * according to the RoadSense AI transparent formula.
 */
export function calculatePriorityBreakdown(
  severity: SeverityLevel,
  numberOfReports: number,
  damageType: DamageType,
  timestamp: string | Date
): PriorityBreakdown {
  // 1. Severity Score (40% weight)
  let severityScore: number | null = 25;
  if (severity === 'High') {
    severityScore = 100;
  } else if (severity === 'Medium') {
    severityScore = 60;
  } else if (severity === 'Low') {
    severityScore = 25;
  } else {
    severityScore = null;
  }

  // 2. Report Count Score (30% weight)
  let reportCountScore = 20;
  if (numberOfReports >= 8) {
    reportCountScore = 100;
  } else if (numberOfReports >= 4) {
    reportCountScore = 75;
  } else if (numberOfReports >= 2) {
    reportCountScore = 50;
  } else {
    reportCountScore = 20;
  }

  // 3. Damage Type Score (20% weight)
  let damageTypeScore = 30;
  if (damageType === 'Pothole') {
    damageTypeScore = 100;
  } else if (damageType === 'Surface deterioration') {
    damageTypeScore = 70;
  } else if (damageType === 'Crack') {
    damageTypeScore = 45;
  } else {
    damageTypeScore = 30;
  }

  // 4. Recency Score (10% weight)
  const reportDate = new Date(timestamp);
  const now = new Date();
  const diffHours = Math.max(0, (now.getTime() - reportDate.getTime()) / (1000 * 60 * 60));

  let recencyScore = 15;
  if (diffHours <= 24) {
    recencyScore = 100; // Within 24 hours
  } else if (diffHours <= 24 * 7) {
    recencyScore = 70; // Within 7 days
  } else if (diffHours <= 24 * 30) {
    recencyScore = 40; // Within 30 days
  } else {
    recencyScore = 15; // Older than 30 days
  }

  const severityWeighted = severityScore === null
    ? null
    : Math.round(severityScore * 0.40 * 10) / 10;
  const reportCountWeighted = Math.round(reportCountScore * 0.30 * 10) / 10;
  const damageTypeWeighted = Math.round(damageTypeScore * 0.20 * 10) / 10;
  const recencyWeighted = Math.round(recencyScore * 0.10 * 10) / 10;

  const rawTotal =
    (severityScore === null ? 0 : severityScore * 0.40) +
    (reportCountScore * 0.30) +
    (damageTypeScore * 0.20) +
    (recencyScore * 0.10);
  const totalScore = Math.min(100, Math.max(0, Math.round(rawTotal * 10) / 10));

  let level: PriorityLevel = 'Low';
  if (totalScore >= 66) {
    level = 'High';
  } else if (totalScore >= 31) {
    level = 'Medium';
  } else {
    level = 'Low';
  }

  return {
    severityScore,
    severityWeighted,
    reportCountScore,
    reportCountWeighted,
    damageTypeScore,
    damageTypeWeighted,
    recencyScore,
    recencyWeighted,
    totalScore,
    level,
  };
}

/**
 * Calculates Haversine distance in meters between two lat/lng coordinates.
 */
export function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}
