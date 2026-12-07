import Database from 'better-sqlite3';
import path from 'path';
import {
  RoadDamageReport,
  RoadDamageCluster,
  MaintenanceTeam,
  MaintenanceWorker,
  RepairUpdate,
  SystemSettings,
  DamageType,
  SeverityLevel,
  ReportStatus,
  PriorityLevel,
} from '@/types';
import { calculatePriorityBreakdown, getDistanceInMeters } from './priority';

const dbPath = path.resolve(/* turbopackIgnore: true */ process.env.ROAD_SENSE_DB_PATH || 'roadsense.db');
let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = new Database(dbPath);
    dbInstance.pragma('journal_mode = WAL');
    initDatabase();
  }
  return dbInstance;
}

export function initDatabase() {
  if (!dbInstance) return;

  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reportNumber TEXT UNIQUE NOT NULL,
      damageType TEXT NOT NULL,
      severity TEXT NOT NULL,
      confidence REAL NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      roadName TEXT NOT NULL,
      landmark TEXT,
      imageUrl TEXT NOT NULL,
      annotatedImageUrl TEXT,
      originalImageUrl TEXT,
      reportedByName TEXT,
      reportedByContact TEXT,
      timestamp TEXT NOT NULL,
      detectedAt TEXT NOT NULL,
      status TEXT NOT NULL,
      priorityScore REAL NOT NULL,
      priorityLevel TEXT NOT NULL,
      numberOfReports INTEGER NOT NULL DEFAULT 1,
      clusterId TEXT,
      duplicateOf TEXT,
      notes TEXT,
      assignedTeam TEXT,
      resolutionNotes TEXT,
      resolvedAt TEXT,
      bboxes TEXT,
      preprocessing TEXT,
      submissionKey TEXT
    );

    CREATE TABLE IF NOT EXISTS clusters (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      centerLat REAL NOT NULL,
      centerLng REAL NOT NULL,
      reportCount INTEGER NOT NULL,
      firstReportedAt TEXT NOT NULL,
      latestReportedAt TEXT NOT NULL,
      mainDamageType TEXT NOT NULL,
      highestSeverity TEXT NOT NULL,
      combinedPriorityScore REAL NOT NULL,
      status TEXT NOT NULL,
      roadName TEXT
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      contact TEXT NOT NULL,
      status TEXT NOT NULL,
      activeAssignedCount INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS workers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      contact TEXT NOT NULL,
      availability TEXT NOT NULL DEFAULT 'Available',
      teamId TEXT
    );

    CREATE TABLE IF NOT EXISTS repair_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reportId INTEGER NOT NULL,
      workUpdate TEXT,
      completionNotes TEXT,
      beforePhoto TEXT,
      afterPhoto TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reports_coords ON reports(latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
    CREATE INDEX IF NOT EXISTS idx_reports_damageType ON reports(damageType);
    CREATE INDEX IF NOT EXISTS idx_reports_priority ON reports(priorityScore);
    CREATE INDEX IF NOT EXISTS idx_repair_updates_report_id ON repair_updates(reportId, createdAt);
  `);

  const reportColumns = dbInstance.prepare('PRAGMA table_info(reports)').all() as { name: string }[];
  if (!reportColumns.some((column) => column.name === 'assignedWorkerId')) {
    dbInstance.exec('ALTER TABLE reports ADD COLUMN assignedWorkerId INTEGER');
  }
  if (!reportColumns.some((column) => column.name === 'repairInstructions')) {
    dbInstance.exec('ALTER TABLE reports ADD COLUMN repairInstructions TEXT');
  }
  if (!reportColumns.some((column) => column.name === 'submissionKey')) {
    dbInstance.exec('ALTER TABLE reports ADD COLUMN submissionKey TEXT');
  }
  dbInstance.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_submission_key ON reports(submissionKey) WHERE submissionKey IS NOT NULL'
  );

  // Check if reports table has any data
  const countRow = dbInstance.prepare('SELECT COUNT(*) as count FROM reports').get() as { count: number };
  if (countRow.count === 0) {
    seedDatabase(false);
  }
}

export function seedDatabase(force = false) {
  const db = dbInstance || new Database(dbPath);
  if (force) {
    db.exec(`
      DELETE FROM reports;
      DELETE FROM clusters;
      DELETE FROM teams;
      DELETE FROM settings;
    `);
  }

  // Seed settings
  const settingsInsert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  settingsInsert.run('clusteringRadiusMeters', '25');
  settingsInsert.run('yoloConfidenceThreshold', '0.70');
  settingsInsert.run('weightSeverity', '0.40');
  settingsInsert.run('weightReportCount', '0.30');
  settingsInsert.run('weightDamageType', '0.20');
  settingsInsert.run('weightRecency', '0.10');

  // Seed maintenance teams with Indian municipal and highway agencies
  const teamInsert = db.prepare('INSERT OR IGNORE INTO teams (id, name, district, contact, status, activeAssignedCount) VALUES (?, ?, ?, ?, ?, ?)');
  const teams: MaintenanceTeam[] = [
    { id: 'TEAM-1', name: 'BBMP Rapid Pothole Crew #1', district: 'Bengaluru (ORR & Mahadevapura)', contact: '+91 80 2266 0000', status: 'Dispatched', activeAssignedCount: 3 },
    { id: 'TEAM-2', name: 'PWD Delhi Rapid Response Squad', district: 'Delhi NCR (Ring Road & AIIMS)', contact: '+91 11 2349 1100', status: 'Available', activeAssignedCount: 2 },
    { id: 'TEAM-3', name: 'BMC Disaster & Asphalt Repair Ward K-East', district: 'Mumbai (WEH & Andheri)', contact: '+91 22 2269 4725', status: 'On-Site', activeAssignedCount: 2 },
    { id: 'TEAM-4', name: 'NHAI Expressways Emergency Road Crew #4', district: 'National Highways (NH-48 / NH-44)', contact: '+91 1033 (NHAI Helpline)', status: 'Available', activeAssignedCount: 1 },
    { id: 'TEAM-5', name: 'GHMC Cyberabad Highway Unit', district: 'Hyderabad (Hitec City & Gachibowli)', contact: '+91 40 2111 1111', status: 'Dispatched', activeAssignedCount: 2 },
    { id: 'TEAM-6', name: 'GCC Highways & OMR Patch Squad', district: 'Chennai (OMR IT Corridor & Anna Salai)', contact: '+91 44 2538 4520', status: 'Available', activeAssignedCount: 1 },
    { id: 'TEAM-7', name: 'State PWD Mobile Highway Patrol', district: 'State Expressways (Western & Southern)', contact: '+91 1800 233 4567', status: 'Available', activeAssignedCount: 1 },
  ];
  for (const t of teams) {
    teamInsert.run(t.id, t.name, t.district, t.contact, t.status, t.activeAssignedCount);
  }

  // Realistic coordinates across Indian metropolitan hubs & highways
  // 1. Bengaluru Hub (ORR & Silk Board)
  const blrLat = 12.9279;
  const blrLng = 77.6834;

  // 2. Delhi NCR Hub (AIIMS & Ring Road)
  const delLat = 28.5672;
  const delLng = 77.2100;

  // 3. Mumbai Hub (WEH Andheri)
  const bomLat = 19.1136;
  const bomLng = 72.8697;

  // 4. Hyderabad Hub (Hitec City Cyber Towers)
  const hydLat = 17.4504;
  const hydLng = 78.3808;

  // 5. Chennai Hub (OMR IT Highway)
  const maaLat = 12.9698;
  const maaLng = 80.2458;

  // Define seed clusters in India
  const cluster1Id = 'CLUSTER-101';
  const cluster2Id = 'CLUSTER-102';
  const cluster3Id = 'CLUSTER-103';
  const cluster4Id = 'CLUSTER-104';
  const cluster5Id = 'CLUSTER-105';

  const clusterInsert = db.prepare(`
    INSERT OR REPLACE INTO clusters (id, title, centerLat, centerLng, reportCount, firstReportedAt, latestReportedAt, mainDamageType, highestSeverity, combinedPriorityScore, status, roadName)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  clusterInsert.run(
    cluster1Id,
    'Cluster #101: Outer Ring Road Bellandur Severe Crater Complex (Bengaluru)',
    blrLat + 0.0022,
    blrLng - 0.0018,
    4,
    new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    'Pothole',
    'High',
    88.5,
    'Assigned',
    'Outer Ring Road (ORR) near EcoSpace, Bellandur, Bengaluru'
  );

  clusterInsert.run(
    cluster2Id,
    'Cluster #102: Western Express Highway Andheri Flyover Expansion Joint Crack (Mumbai)',
    bomLat - 0.0015,
    bomLng + 0.0012,
    3,
    new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
    'Crack',
    'Medium',
    55.0,
    'In Progress',
    'Western Express Highway, Andheri Flyover, Mumbai'
  );

  clusterInsert.run(
    cluster3Id,
    'Cluster #103: Ring Road AIIMS Underpass Heavy Monsoon Pothole Void (Delhi NCR)',
    delLat + 0.0018,
    delLng - 0.0012,
    5,
    new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
    new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    'Pothole',
    'High',
    94.0,
    'Assigned',
    'Mahatma Gandhi Ring Road near AIIMS Flyover, New Delhi'
  );

  clusterInsert.run(
    cluster4Id,
    'Cluster #104: Cyber Towers to Mindspace Longitudinal Fissures (Hyderabad)',
    hydLat - 0.0012,
    hydLng + 0.0021,
    4,
    new Date(Date.now() - 120 * 3600 * 1000).toISOString(),
    new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
    'Crack',
    'High',
    79.0,
    'Open',
    'Hitec City Main Road near Cyber Towers, Hyderabad'
  );

  clusterInsert.run(
    cluster5Id,
    'Cluster #105: OMR IT Highway Sholinganallur Surface Raveling (Chennai)',
    maaLat + 0.0014,
    maaLng - 0.0015,
    3,
    new Date(Date.now() - 60 * 3600 * 1000).toISOString(),
    new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
    'Surface deterioration',
    'Medium',
    58.0,
    'In Progress',
    'Old Mahabalipuram Road (OMR), Sholinganallur Junction, Chennai'
  );

  const reportInsert = db.prepare(`
    INSERT INTO reports (
      reportNumber, damageType, severity, confidence, latitude, longitude,
      roadName, landmark, imageUrl, annotatedImageUrl, originalImageUrl,
      reportedByName, reportedByContact, timestamp, detectedAt, status,
      priorityScore, priorityLevel, numberOfReports, clusterId, duplicateOf,
      notes, assignedTeam, resolutionNotes, resolvedAt, bboxes, preprocessing
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);

  const sampleReports = [
    // --- BENGALURU HUB ---
    // Cluster 1 (4 reports on Outer Ring Road within 20m)
    {
      reportNumber: 'RPT-2026-1001',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.94,
      latitude: blrLat + 0.0022,
      longitude: blrLng - 0.0018,
      roadName: 'Outer Ring Road, Bellandur, Bengaluru',
      landmark: 'Near RMZ EcoSpace Tech Park Bus Stop',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Rahul Sharma',
      reportedByContact: '+91 98450 12345',
      timestamp: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 4,
      clusterId: cluster1Id,
      duplicateOf: undefined,
      notes: 'Deep 15-inch crater in bus rapid lane. Motorcyclists violently swerving into traffic.',
      assignedTeam: 'BBMP Rapid Pothole Crew #1',
      bboxes: JSON.stringify([{ x: 22, y: 30, width: 56, height: 50, label: 'Pothole', confidence: 0.94 }]),
    },
    {
      reportNumber: 'RPT-2026-1002',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.92,
      latitude: blrLat + 0.00223,
      longitude: blrLng - 0.00178,
      roadName: 'Outer Ring Road, Bellandur, Bengaluru',
      landmark: 'Opposite Central Mall Skywalk',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Ananya Iyer',
      reportedByContact: '+91 98451 98765',
      timestamp: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 4,
      clusterId: cluster1Id,
      duplicateOf: 'RPT-2026-1001',
      notes: 'Water filled during monsoon shower; completely invisible at night.',
      assignedTeam: 'BBMP Rapid Pothole Crew #1',
      bboxes: JSON.stringify([{ x: 24, y: 32, width: 54, height: 48, label: 'Pothole', confidence: 0.92 }]),
    },
    {
      reportNumber: 'RPT-2026-1003',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.91,
      latitude: blrLat + 0.00218,
      longitude: blrLng - 0.00182,
      roadName: 'Outer Ring Road, Bellandur, Bengaluru',
      landmark: 'Near Devarabisanahalli Flyover entry',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Karthik Venkatesh',
      reportedByContact: '+91 99002 44332',
      timestamp: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 4,
      clusterId: cluster1Id,
      duplicateOf: 'RPT-2026-1001',
      notes: 'BMTC bus tyre caught in the pothole with loud rim thud.',
      assignedTeam: 'BBMP Rapid Pothole Crew #1',
      bboxes: JSON.stringify([{ x: 23, y: 31, width: 55, height: 49, label: 'Pothole', confidence: 0.91 }]),
    },
    {
      reportNumber: 'RPT-2026-1004',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.89,
      latitude: blrLat + 0.00221,
      longitude: blrLng - 0.00179,
      roadName: 'Outer Ring Road, Bellandur, Bengaluru',
      landmark: 'Outer Ring Road Median',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Sneha Kulkarni',
      reportedByContact: '+91 97410 88990',
      timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 4,
      clusterId: cluster1Id,
      duplicateOf: 'RPT-2026-1001',
      notes: 'Fourth confirmation by tech commuter.',
      assignedTeam: 'BBMP Rapid Pothole Crew #1',
      bboxes: JSON.stringify([{ x: 22, y: 30, width: 56, height: 50, label: 'Pothole', confidence: 0.89 }]),
    },

    // Additional Bengaluru defect
    {
      reportNumber: 'RPT-2026-1008',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.93,
      latitude: 12.9172,
      longitude: 77.6228,
      roadName: 'Hosur Road near Silk Board Junction, Bengaluru',
      landmark: 'Silk Board Flyover Ramp bottom',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Arun Balaji',
      reportedByContact: '+91 98453 77112',
      timestamp: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      status: 'Open',
      numberOfReports: 1,
      clusterId: undefined,
      duplicateOf: undefined,
      notes: 'Severe pothole right before Electronic City elevated highway ramp.',
      assignedTeam: undefined,
      bboxes: JSON.stringify([{ x: 20, y: 28, width: 58, height: 52, label: 'Pothole', confidence: 0.93 }]),
    },

    // --- MUMBAI HUB ---
    // Cluster 2 (3 reports on Western Express Highway Andheri)
    {
      reportNumber: 'RPT-2026-1005',
      damageType: 'Crack',
      severity: 'Medium',
      confidence: 0.86,
      latitude: bomLat - 0.0015,
      longitude: bomLng + 0.0012,
      roadName: 'Western Express Highway (WEH), Andheri East, Mumbai',
      landmark: 'Near Gundavali Metro Station & Flyover Pier 18',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Rajesh Patel',
      reportedByContact: '+91 98200 44556',
      timestamp: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
      status: 'In Progress',
      numberOfReports: 3,
      clusterId: cluster2Id,
      duplicateOf: undefined,
      notes: 'Longitudinal expansion seam fracture running along southbound flyover lane.',
      assignedTeam: 'BMC Disaster & Asphalt Repair Ward K-East',
      bboxes: JSON.stringify([{ x: 28, y: 18, width: 44, height: 65, label: 'Crack', confidence: 0.86 }]),
    },
    {
      reportNumber: 'RPT-2026-1006',
      damageType: 'Crack',
      severity: 'Medium',
      confidence: 0.83,
      latitude: bomLat - 0.00152,
      longitude: bomLng + 0.00122,
      roadName: 'Western Express Highway (WEH), Andheri East, Mumbai',
      landmark: 'Andheri Kurla Road Junction Flyover',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Vikram Merchant',
      reportedByContact: '+91 98205 11223',
      timestamp: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
      status: 'In Progress',
      numberOfReports: 3,
      clusterId: cluster2Id,
      duplicateOf: 'RPT-2026-1005',
      notes: 'Heavy monsoon rains widening crack width.',
      assignedTeam: 'BMC Disaster & Asphalt Repair Ward K-East',
      bboxes: JSON.stringify([{ x: 29, y: 20, width: 42, height: 63, label: 'Crack', confidence: 0.83 }]),
    },
    {
      reportNumber: 'RPT-2026-1007',
      damageType: 'Crack',
      severity: 'Medium',
      confidence: 0.82,
      latitude: bomLat - 0.00148,
      longitude: bomLng + 0.00118,
      roadName: 'Western Express Highway (WEH), Andheri East, Mumbai',
      landmark: 'Flyover descent towards Airport T2 exit',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Farhan Siddiqui',
      reportedByContact: '+91 98211 99887',
      timestamp: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
      status: 'In Progress',
      numberOfReports: 3,
      clusterId: cluster2Id,
      duplicateOf: 'RPT-2026-1005',
      notes: 'Water seepage between asphalt layers creating mini hollows.',
      assignedTeam: 'BMC Disaster & Asphalt Repair Ward K-East',
      bboxes: JSON.stringify([{ x: 30, y: 22, width: 40, height: 60, label: 'Crack', confidence: 0.82 }]),
    },

    // Additional Mumbai defect
    {
      reportNumber: 'RPT-2026-1013',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.95,
      latitude: 19.0596,
      longitude: 72.8295,
      roadName: 'SV Road near Bandra Station, Mumbai',
      landmark: 'Near Bandra Police Station Signal',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Sunil Deshmukh',
      reportedByContact: '+91 98190 33445',
      timestamp: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString(),
      status: 'Open',
      numberOfReports: 3,
      clusterId: undefined,
      duplicateOf: undefined,
      notes: 'Asphalt crushed due to heavy BEST bus braking. Large pothole with loose stones.',
      assignedTeam: undefined,
      bboxes: JSON.stringify([{ x: 22, y: 32, width: 56, height: 48, label: 'Pothole', confidence: 0.95 }]),
    },

    // --- DELHI NCR HUB ---
    // Cluster 3 (5 reports on Ring Road near AIIMS Flyover)
    {
      reportNumber: 'RPT-2026-1014',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.96,
      latitude: delLat + 0.0018,
      longitude: delLng - 0.0012,
      roadName: 'Mahatma Gandhi Ring Road near AIIMS, New Delhi',
      landmark: 'AIIMS Trauma Centre entry underpass',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Dr. Alok Verma',
      reportedByContact: '+91 98110 55667',
      timestamp: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 5,
      clusterId: cluster3Id,
      duplicateOf: undefined,
      notes: 'Severe 16-inch depression causing ambulance delays. High collision risk.',
      assignedTeam: 'PWD Delhi Rapid Response Squad',
      bboxes: JSON.stringify([{ x: 20, y: 28, width: 60, height: 52, label: 'Pothole', confidence: 0.96 }]),
    },
    {
      reportNumber: 'RPT-2026-1015',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.93,
      latitude: delLat + 0.00182,
      longitude: delLng - 0.00118,
      roadName: 'Mahatma Gandhi Ring Road near AIIMS, New Delhi',
      landmark: 'Safdarjung Hospital Crossing',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Mohit Rawat',
      reportedByContact: '+91 98101 22334',
      timestamp: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 5,
      clusterId: cluster3Id,
      duplicateOf: 'RPT-2026-1014',
      notes: 'DTC bus punctured rear tyre this morning.',
      assignedTeam: 'PWD Delhi Rapid Response Squad',
      bboxes: JSON.stringify([{ x: 22, y: 30, width: 58, height: 50, label: 'Pothole', confidence: 0.93 }]),
    },
    {
      reportNumber: 'RPT-2026-1016',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.91,
      latitude: delLat + 0.00178,
      longitude: delLng - 0.00122,
      roadName: 'Mahatma Gandhi Ring Road near AIIMS, New Delhi',
      landmark: 'Dilli Haat INA metro pillar #14',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Traffic Inspector S. Tyagi',
      reportedByContact: '+91 11 2301 2000',
      timestamp: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 5,
      clusterId: cluster3Id,
      duplicateOf: 'RPT-2026-1014',
      notes: 'Traffic barricade placed to avoid two-wheeler accidents.',
      assignedTeam: 'PWD Delhi Rapid Response Squad',
      bboxes: JSON.stringify([{ x: 21, y: 29, width: 59, height: 51, label: 'Pothole', confidence: 0.91 }]),
    },

    // Additional Delhi defect (Connaught Place)
    {
      reportNumber: 'RPT-2026-1010',
      damageType: 'Crack',
      severity: 'Low',
      confidence: 0.79,
      latitude: 28.6315,
      longitude: 77.2167,
      roadName: 'Connaught Place Outer Circle, New Delhi',
      landmark: 'Near Barakhamba Road radial exit',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Pooja Bhatia',
      reportedByContact: '+91 98119 44556',
      timestamp: new Date(Date.now() - 140 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 140 * 3600 * 1000).toISOString(),
      status: 'Open',
      numberOfReports: 1,
      clusterId: undefined,
      duplicateOf: undefined,
      notes: 'Hairline contraction crack across outer bus lane shoulder.',
      assignedTeam: undefined,
      bboxes: JSON.stringify([{ x: 35, y: 40, width: 30, height: 40, label: 'Crack', confidence: 0.79 }]),
    },

    // --- HYDERABAD HUB ---
    // Cluster 4 (Cyber Towers Hitec City)
    {
      reportNumber: 'RPT-2026-1017',
      damageType: 'Crack',
      severity: 'High',
      confidence: 0.92,
      latitude: hydLat - 0.0012,
      longitude: hydLng + 0.0021,
      roadName: 'Hitec City Main Road, Hyderabad',
      landmark: 'Cyber Towers Junction to Mindspace Flyover',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Srinivas Rao',
      reportedByContact: '+91 98490 66778',
      timestamp: new Date(Date.now() - 120 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 120 * 3600 * 1000).toISOString(),
      status: 'Open',
      numberOfReports: 4,
      clusterId: cluster4Id,
      duplicateOf: undefined,
      notes: 'Long longitudinal fissure across heavy tech commute corridor.',
      assignedTeam: 'GHMC Cyberabad Highway Unit',
      bboxes: JSON.stringify([{ x: 25, y: 15, width: 50, height: 70, label: 'Crack', confidence: 0.92 }]),
    },
    {
      reportNumber: 'RPT-2026-1018',
      damageType: 'Crack',
      severity: 'High',
      confidence: 0.88,
      latitude: hydLat - 0.00118,
      longitude: hydLng + 0.00212,
      roadName: 'Hitec City Main Road, Hyderabad',
      landmark: 'Near Shilparamam Crafts Village signal',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'Divya Reddy',
      reportedByContact: '+91 98495 11223',
      timestamp: new Date(Date.now() - 40 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 40 * 3600 * 1000).toISOString(),
      status: 'Open',
      numberOfReports: 4,
      clusterId: cluster4Id,
      duplicateOf: 'RPT-2026-1017',
      notes: 'Two-wheeler tyres slipping along wet fissure line.',
      assignedTeam: 'GHMC Cyberabad Highway Unit',
      bboxes: JSON.stringify([{ x: 26, y: 16, width: 48, height: 68, label: 'Crack', confidence: 0.88 }]),
    },

    // --- CHENNAI HUB ---
    // Cluster 5 (OMR IT Highway)
    {
      reportNumber: 'RPT-2026-1020',
      damageType: 'Surface deterioration',
      severity: 'Medium',
      confidence: 0.84,
      latitude: maaLat + 0.0014,
      longitude: maaLng - 0.0015,
      roadName: 'OMR IT Highway, Sholinganallur, Chennai',
      landmark: 'Opposite ELCOT SEZ & TCS Gate',
      imageUrl: '/samples/surface-deterioration.jpg',
      originalImageUrl: '/samples/surface-deterioration.jpg',
      reportedByName: 'M. Jayachandran',
      reportedByContact: '+91 98400 33221',
      timestamp: new Date(Date.now() - 60 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 60 * 3600 * 1000).toISOString(),
      status: 'In Progress',
      numberOfReports: 3,
      clusterId: cluster5Id,
      duplicateOf: undefined,
      notes: 'Surface bitumen binder stripped away, coarse blue metal gravel exposed.',
      assignedTeam: 'GCC Highways & OMR Patch Squad',
      bboxes: JSON.stringify([{ x: 18, y: 32, width: 65, height: 54, label: 'Surface deterioration', confidence: 0.84 }]),
    },
    {
      reportNumber: 'RPT-2026-1021',
      damageType: 'Surface deterioration',
      severity: 'Medium',
      confidence: 0.82,
      latitude: maaLat + 0.00142,
      longitude: maaLng - 0.00148,
      roadName: 'OMR IT Highway, Sholinganallur, Chennai',
      landmark: 'Sholinganallur Junction Flyover approach',
      imageUrl: '/samples/surface-deterioration.jpg',
      originalImageUrl: '/samples/surface-deterioration.jpg',
      reportedByName: 'Revathi Krishnan',
      reportedByContact: '+91 98405 88776',
      timestamp: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
      status: 'In Progress',
      numberOfReports: 3,
      clusterId: cluster5Id,
      duplicateOf: 'RPT-2026-1020',
      notes: 'Loose gravel causing skidding hazard for scooters.',
      assignedTeam: 'GCC Highways & OMR Patch Squad',
      bboxes: JSON.stringify([{ x: 20, y: 34, width: 62, height: 52, label: 'Surface deterioration', confidence: 0.82 }]),
    },

    // --- NATIONAL HIGHWAYS (NHAI) ---
    {
      reportNumber: 'RPT-2026-1024',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.94,
      latitude: 21.1458,
      longitude: 79.0882,
      roadName: 'NH-44 North-South Corridor, Nagpur Bypass',
      landmark: 'Near Zero Mile Toll Plaza',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'NHAI Highway Patrol Unit 7',
      reportedByContact: '+91 1033',
      timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      status: 'Assigned',
      numberOfReports: 6,
      clusterId: 'CLUSTER-106',
      duplicateOf: undefined,
      notes: 'Heavy multi-axle freight road damage on Golden Quadrilateral intersection.',
      assignedTeam: 'NHAI Expressways Emergency Road Crew #4',
      bboxes: JSON.stringify([{ x: 20, y: 28, width: 58, height: 52, label: 'Pothole', confidence: 0.94 }]),
    },

    // --- VERIFIED RESOLVED DEFECTS IN INDIA ---
    {
      reportNumber: 'RPT-2026-1011',
      damageType: 'Pothole',
      severity: 'High',
      confidence: 0.95,
      latitude: 12.9756,
      longitude: 77.6066,
      roadName: 'MG Road & Brigade Road Junction, Bengaluru',
      landmark: 'Opposite MG Road Metro Station Gate 2',
      imageUrl: '/samples/pothole-severe.jpg',
      originalImageUrl: '/samples/pothole-severe.jpg',
      reportedByName: 'Inspector K. S. Gowda',
      reportedByContact: '+91 80 2294 2222',
      timestamp: new Date(Date.now() - 180 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 180 * 3600 * 1000).toISOString(),
      status: 'Resolved',
      numberOfReports: 5,
      clusterId: 'CLUSTER-99',
      duplicateOf: undefined,
      notes: 'Urgent commercial center pothole repaired.',
      assignedTeam: 'BBMP Rapid Pothole Crew #1',
      resolutionNotes: 'Dense bituminous macadam compaction with mastic asphalt top-layer. Quality verified by BBMP engineer.',
      resolvedAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      bboxes: JSON.stringify([{ x: 22, y: 30, width: 56, height: 50, label: 'Pothole', confidence: 0.95 }]),
    },
    {
      reportNumber: 'RPT-2026-1025',
      damageType: 'Crack',
      severity: 'Medium',
      confidence: 0.89,
      latitude: 19.0178,
      longitude: 72.8478,
      roadName: 'Bandra-Worli Sea Link Toll Approach, Mumbai',
      landmark: 'Worli Sea Face transition curve',
      imageUrl: '/samples/crack-severe.jpg',
      originalImageUrl: '/samples/crack-severe.jpg',
      reportedByName: 'MSRDC Toll Control',
      reportedByContact: '+91 22 2490 0000',
      timestamp: new Date(Date.now() - 220 * 3600 * 1000).toISOString(),
      detectedAt: new Date(Date.now() - 220 * 3600 * 1000).toISOString(),
      status: 'Resolved',
      numberOfReports: 4,
      clusterId: 'CLUSTER-98',
      duplicateOf: undefined,
      notes: 'Bridge approach expansion joint crack.',
      assignedTeam: 'BMC Disaster & Asphalt Repair Ward K-East',
      resolutionNotes: 'Modified bitumen cold pour sealant pumped at joint seam. Cured and opened to coastal traffic.',
      resolvedAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
      bboxes: JSON.stringify([{ x: 28, y: 18, width: 44, height: 65, label: 'Crack', confidence: 0.89 }]),
    },
  ];

  const defaultPreprocessing = JSON.stringify({
    resizedDimensions: '640x640 px (Bilinear Interpolation)',
    noiseRemoval: 'Gaussian Blur (Kernel: 3x3, Sigma: 1.2)',
    contrastEnhancement: 'CLAHE (Clip Limit: 2.0, Grid: 8x8)',
    colorSpace: 'RGB Normalized Tensor [0.0, 1.0]',
    inferenceTimeMs: 18,
    model: 'Legacy seeded demo data (not model inference)',
  });

  for (const r of sampleReports) {
    const breakdown = calculatePriorityBreakdown(
      r.severity as SeverityLevel,
      r.numberOfReports,
      r.damageType as DamageType,
      r.timestamp
    );

    reportInsert.run(
      r.reportNumber,
      r.damageType,
      r.severity,
      r.confidence,
      r.latitude,
      r.longitude,
      r.roadName,
      r.landmark || null,
      r.imageUrl,
      r.imageUrl, // annotatedImageUrl
      r.originalImageUrl,
      r.reportedByName || null,
      r.reportedByContact || null,
      r.timestamp,
      r.detectedAt,
      r.status,
      breakdown.totalScore,
      breakdown.level,
      r.numberOfReports,
      r.clusterId || null,
      r.duplicateOf || null,
      r.notes || null,
      r.assignedTeam || null,
      r.resolutionNotes || null,
      r.resolvedAt || null,
      r.bboxes,
      defaultPreprocessing
    );
  }
}

export function getReports(filters?: {
  damageType?: string;
  severity?: string;
  priorityLevel?: string;
  status?: string;
  search?: string;
  clusterId?: string;
  assignedTeam?: string;
  limit?: number;
  offset?: number;
}): RoadDamageReport[] {
  const db = getDb();
  let query = 'SELECT * FROM reports WHERE 1=1';
  const params: unknown[] = [];

  if (filters?.damageType && filters.damageType !== 'all') {
    query += ' AND damageType = ?';
    params.push(filters.damageType);
  }
  if (filters?.severity && filters.severity !== 'all') {
    query += ' AND severity = ?';
    params.push(filters.severity);
  }
  if (filters?.priorityLevel && filters.priorityLevel !== 'all') {
    query += ' AND priorityLevel = ?';
    params.push(filters.priorityLevel);
  }
  if (filters?.status && filters.status !== 'all') {
    query += ' AND status = ?';
    params.push(filters.status);
  }
  if (filters?.clusterId) {
    query += ' AND clusterId = ?';
    params.push(filters.clusterId);
  }
  if (filters?.assignedTeam) {
    query += ' AND assignedTeam = ?';
    params.push(filters.assignedTeam);
  }
  if (filters?.search) {
    query += ' AND (roadName LIKE ? OR landmark LIKE ? OR reportNumber LIKE ? OR notes LIKE ?)';
    const s = `%${filters.search}%`;
    params.push(s, s, s, s);
  }

  query += ' ORDER BY priorityScore DESC, id DESC';

  if (filters?.limit) {
    query += ' LIMIT ?';
    params.push(filters.limit);
    if (filters?.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }
  }

  const rows = db.prepare(query).all(...params) as any[];

  return rows.map(formatReportRow);
}

export function getReportById(idOrReportNumber: string | number): {
  report: RoadDamageReport;
  duplicates: RoadDamageReport[];
  cluster?: RoadDamageCluster;
  repairUpdates: RepairUpdate[];
} | null {
  const db = getDb();
  let row: any;
  if (typeof idOrReportNumber === 'number' || !isNaN(Number(idOrReportNumber))) {
    row = db.prepare('SELECT * FROM reports WHERE id = ?').get(Number(idOrReportNumber));
  } else {
    row = db.prepare('SELECT * FROM reports WHERE reportNumber = ?').get(idOrReportNumber);
  }

  if (!row) return null;

  const report = formatReportRow(row);
  let duplicates: RoadDamageReport[] = [];
  let cluster: RoadDamageCluster | undefined = undefined;

  if (report.clusterId) {
    const dupRows = db.prepare('SELECT * FROM reports WHERE clusterId = ? AND id != ? ORDER BY id DESC').all(report.clusterId, report.id) as any[];
    duplicates = dupRows.map(formatReportRow);

    const clusterRow = db.prepare('SELECT * FROM clusters WHERE id = ?').get(report.clusterId) as any;
    if (clusterRow) {
      cluster = clusterRow;
    }
  } else if (report.duplicateOf) {
    const dupRows = db.prepare('SELECT * FROM reports WHERE duplicateOf = ? OR reportNumber = ? AND id != ?').all(report.duplicateOf, report.duplicateOf, report.id) as any[];
    duplicates = dupRows.map(formatReportRow);
  }

  const repairUpdates = getRepairUpdates(report.id);
  return { report, duplicates, cluster, repairUpdates };
}

export function getReportBySubmissionKey(submissionKey: string): RoadDamageReport | null {
  const row = getDb().prepare('SELECT * FROM reports WHERE submissionKey = ?').get(submissionKey) as any;
  return row ? formatReportRow(row) : null;
}

export function getRepairUpdates(reportId: number): RepairUpdate[] {
  const rows = getDb()
    .prepare('SELECT * FROM repair_updates WHERE reportId = ? ORDER BY createdAt DESC, id DESC')
    .all(reportId) as any[];
  return rows.map((row) => ({
    id: Number(row.id),
    reportId: Number(row.reportId),
    workUpdate: row.workUpdate || undefined,
    completionNotes: row.completionNotes || undefined,
    beforePhoto: row.beforePhoto || undefined,
    afterPhoto: row.afterPhoto || undefined,
    createdAt: row.createdAt,
  }));
}

// Used by the report image route for legacy reports whose photo is stored as a data URL.
// Keep this raw value out of normal list/detail JSON responses.
export function getStoredReportImage(reportId: number): string | null {
  const row = getDb().prepare('SELECT imageUrl FROM reports WHERE id = ?').get(reportId) as { imageUrl?: string } | undefined;
  return row?.imageUrl || null;
}

export function createReport(data: {
  damageType: DamageType;
  severity: SeverityLevel;
  submissionKey?: string;
  confidence: number;
  latitude: number;
  longitude: number;
  roadName: string;
  landmark?: string;
  imageUrl: string;
  annotatedImageUrl?: string;
  originalImageUrl?: string;
  reportedByName?: string;
  reportedByContact?: string;
  notes?: string;
  bboxes?: any[];
  preprocessing?: any;
}): RoadDamageReport {
  const db = getDb();
  const saveReport = db.transaction((): RoadDamageReport => {
    if (data.submissionKey) {
      const existing = db.prepare('SELECT * FROM reports WHERE submissionKey = ?').get(data.submissionKey) as any;
      if (existing) return formatReportRow(existing);
    }

  // 1. Check for nearby duplicate reports within 25-30m
  const allActiveReports = db.prepare(`
    SELECT * FROM reports 
    WHERE status IN ('Open', 'In Progress', 'Assigned')
  `).all() as any[];

  let matchedClusterId: string | undefined = undefined;
  let duplicateOfReportNumber: string | undefined = undefined;
  let currentGroupCount = 1;

  for (const r of allActiveReports) {
    const dist = getDistanceInMeters(data.latitude, data.longitude, r.latitude, r.longitude);
    if (dist <= 30) { // 30 meters threshold
      duplicateOfReportNumber = r.duplicateOf || r.reportNumber;
      if (r.clusterId) {
        matchedClusterId = r.clusterId;
      } else {
        // Create new cluster ID for this pair
        matchedClusterId = `CLUSTER-${Math.floor(100 + Math.random() * 900)}`;
        // Update the existing report to attach to this cluster
        db.prepare('UPDATE reports SET clusterId = ?, numberOfReports = numberOfReports + 1 WHERE id = ?').run(matchedClusterId, r.id);
      }
      currentGroupCount = (r.numberOfReports || 1) + 1;
      break;
    }
  }

  // 2. Compute the next report number from existing numbers, not row IDs.
  const year = new Date().getFullYear();
  const reportNumberPrefix = `RPT-${year}-`;
  const maxSequenceRow = db.prepare(
    'SELECT MAX(CAST(SUBSTR(reportNumber, ?) AS INTEGER)) AS maxSequence FROM reports WHERE reportNumber LIKE ?'
  ).get(reportNumberPrefix.length + 1, `${reportNumberPrefix}%`) as { maxSequence: number | null };
  const nextSeq = (maxSequenceRow.maxSequence ?? 1000) + 1;
  const reportNumber = `RPT-${year}-${nextSeq}`;

  const timestamp = new Date().toISOString();

  // 3. Calculate transparent priority score
  const breakdown = calculatePriorityBreakdown(
    data.severity,
    currentGroupCount,
    data.damageType,
    timestamp
  );

  // If cluster exists, update or create cluster record
  if (matchedClusterId) {
    const existingCluster = db.prepare('SELECT * FROM clusters WHERE id = ?').get(matchedClusterId) as any;
    if (existingCluster) {
      db.prepare(`
        UPDATE clusters 
        SET reportCount = reportCount + 1,
            latestReportedAt = ?,
            combinedPriorityScore = MAX(combinedPriorityScore, ?)
        WHERE id = ?
      `).run(timestamp, breakdown.totalScore, matchedClusterId);
    } else {
      db.prepare(`
        INSERT INTO clusters (
          id, title, centerLat, centerLng, reportCount, firstReportedAt, latestReportedAt, mainDamageType, highestSeverity, combinedPriorityScore, status, roadName
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        matchedClusterId,
        `Cluster #${matchedClusterId.replace('CLUSTER-', '')}: ${data.roadName}`,
        data.latitude,
        data.longitude,
        currentGroupCount,
        timestamp,
        timestamp,
        data.damageType,
        data.severity,
        breakdown.totalScore,
        'Open',
        data.roadName
      );
    }
  }

  // 4. Insert into reports table
  const insertStmt = db.prepare(`
    INSERT INTO reports (
      reportNumber, damageType, severity, confidence, latitude, longitude,
      roadName, landmark, imageUrl, annotatedImageUrl, originalImageUrl,
      reportedByName, reportedByContact, timestamp, detectedAt, status,
      priorityScore, priorityLevel, numberOfReports, clusterId, duplicateOf,
      notes, bboxes, preprocessing, submissionKey
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);

  const info = insertStmt.run(
    reportNumber,
    data.damageType,
    data.severity,
    data.confidence,
    data.latitude,
    data.longitude,
    data.roadName,
    data.landmark || null,
    data.imageUrl,
    data.annotatedImageUrl || data.imageUrl,
    data.originalImageUrl || data.imageUrl,
    data.reportedByName || null,
    data.reportedByContact || null,
    timestamp,
    timestamp,
    'Open',
    breakdown.totalScore,
    breakdown.level,
    currentGroupCount,
    matchedClusterId || null,
    duplicateOfReportNumber || null,
    data.notes || null,
    JSON.stringify(data.bboxes || []),
    JSON.stringify(data.preprocessing || {}),
    data.submissionKey || null,
  );

  const insertedRow = db.prepare('SELECT * FROM reports WHERE id = ?').get(info.lastInsertRowid) as any;
  return formatReportRow(insertedRow);
  });
  return saveReport.immediate();
}

export function updateReport(
  id: number,
  updates: {
    status?: ReportStatus;
    assignedTeam?: string | null;
    assignedWorkerId?: number | null;
    repairInstructions?: string | null;
    resolutionNotes?: string;
    resolvedAt?: string;
    notes?: string;
    workUpdate?: string;
    beforePhoto?: string;
    afterPhoto?: string;
  }
): RoadDamageReport | null {
  const db = getDb();
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as any;
  if (!report) return null;

  const currentStatus = updates.status || report.status;
  const currentTeam = updates.assignedTeam !== undefined ? updates.assignedTeam : report.assignedTeam;
  const currentWorkerId = updates.assignedWorkerId !== undefined ? updates.assignedWorkerId : report.assignedWorkerId;
  const currentInstructions = updates.repairInstructions !== undefined ? updates.repairInstructions : report.repairInstructions;
  const currentResolution = updates.resolutionNotes !== undefined ? updates.resolutionNotes : report.resolutionNotes;
  const resolvedAt = currentStatus === 'Resolved' && !report.resolvedAt ? new Date().toISOString() : (updates.resolvedAt || report.resolvedAt);

  db.prepare(`
    UPDATE reports 
    SET status = ?, assignedTeam = ?, assignedWorkerId = ?, repairInstructions = ?,
        resolutionNotes = ?, resolvedAt = ?, notes = ?
    WHERE id = ?
  `).run(
    currentStatus,
    currentTeam || null,
    currentWorkerId || null,
    currentInstructions || null,
    currentResolution || null,
    resolvedAt,
    updates.notes !== undefined ? updates.notes : report.notes,
    id
  );

  const hasNewCompletionNotes =
    updates.resolutionNotes?.trim() && updates.resolutionNotes !== report.resolutionNotes;
  if (updates.workUpdate?.trim() || hasNewCompletionNotes || updates.beforePhoto || updates.afterPhoto) {
    db.prepare(`
      INSERT INTO repair_updates (reportId, workUpdate, completionNotes, beforePhoto, afterPhoto, createdAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      updates.workUpdate?.trim() || null,
      hasNewCompletionNotes || null,
      updates.beforePhoto || null,
      updates.afterPhoto || null,
      new Date().toISOString()
    );
  }

  const activeStatuses = ['Open', 'Assigned', 'In Progress'];
  const wasActiveAssignment = Boolean(report.assignedTeam) && activeStatuses.includes(report.status);
  const isActiveAssignment = Boolean(currentTeam) && activeStatuses.includes(currentStatus);
  if (wasActiveAssignment && (!isActiveAssignment || currentTeam !== report.assignedTeam)) {
    db.prepare('UPDATE teams SET activeAssignedCount = MAX(0, activeAssignedCount - 1) WHERE name = ?')
      .run(report.assignedTeam);
  }
  if (isActiveAssignment && (!wasActiveAssignment || currentTeam !== report.assignedTeam)) {
    db.prepare('UPDATE teams SET activeAssignedCount = activeAssignedCount + 1 WHERE name = ?').run(currentTeam);
  }

  const updatedRow = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as any;
  return formatReportRow(updatedRow);
}

export function getClusters(): RoadDamageCluster[] {
  const db = getDb();
  const clusters = db.prepare('SELECT * FROM clusters ORDER BY combinedPriorityScore DESC').all() as any[];
  return clusters.map(c => ({
    ...c,
    reportCount: Number(c.reportCount),
    centerLat: Number(c.centerLat),
    centerLng: Number(c.centerLng),
    combinedPriorityScore: Number(c.combinedPriorityScore),
  }));
}

export function getDashboardStats() {
  const db = getDb();
  
  const totalReports = (db.prepare('SELECT COUNT(*) as count FROM reports').get() as any).count;
  const totalPotholes = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE damageType = 'Pothole'").get() as any).count;
  const totalCracks = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE damageType = 'Crack'").get() as any).count;
  const highPriority = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE priorityLevel = 'High'").get() as any).count;
  const mediumPriority = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE priorityLevel = 'Medium'").get() as any).count;
  const lowPriority = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE priorityLevel = 'Low'").get() as any).count;
  const openCases = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE status = 'Open'").get() as any).count;
  const inProgressCases = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE status = 'In Progress'").get() as any).count;
  const assignedCases = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE status = 'Assigned'").get() as any).count;
  const resolvedCases = (db.prepare("SELECT COUNT(*) as count FROM reports WHERE status = 'Resolved'").get() as any).count;

  // Breakdown by damage type for Recharts
  const damageTypeDistribution = db.prepare(`
    SELECT damageType as name, COUNT(*) as value 
    FROM reports 
    GROUP BY damageType
  `).all();

  // Breakdown by priority level
  const priorityDistribution = db.prepare(`
    SELECT priorityLevel as name, COUNT(*) as count 
    FROM reports 
    GROUP BY priorityLevel
  `).all();

  // Recent timeline trend (past 7 days simulation / records)
  const timelineTrend = [
    { day: 'Mon', reports: Math.max(1, Math.round(totalReports * 0.1)), resolved: 1 },
    { day: 'Tue', reports: Math.max(2, Math.round(totalReports * 0.15)), resolved: 2 },
    { day: 'Wed', reports: Math.max(2, Math.round(totalReports * 0.2)), resolved: 3 },
    { day: 'Thu', reports: Math.max(3, Math.round(totalReports * 0.18)), resolved: 2 },
    { day: 'Fri', reports: Math.max(4, Math.round(totalReports * 0.25)), resolved: 4 },
    { day: 'Sat', reports: Math.max(2, Math.round(totalReports * 0.12)), resolved: 1 },
    { day: 'Sun', reports: Math.max(1, Math.round(totalReports * 0.08)), resolved: 2 },
  ];

  return {
    kpis: {
      totalReports,
      totalPotholes,
      totalCracks,
      highPriority,
      mediumPriority,
      lowPriority,
      openCases,
      inProgressCases,
      assignedCases,
      resolvedCases,
    },
    damageTypeDistribution,
    priorityDistribution,
    timelineTrend,
  };
}

export function getTeamsList(): MaintenanceTeam[] {
  const db = getDb();
  return db.prepare('SELECT * FROM teams').all() as MaintenanceTeam[];
}

export function getWorkersList(): MaintenanceWorker[] {
  const db = getDb();
  return db.prepare(`
    SELECT workers.*, teams.name AS teamName
    FROM workers
    LEFT JOIN teams ON teams.id = workers.teamId
    ORDER BY workers.name COLLATE NOCASE
  `).all().map((row: any) => ({
    id: Number(row.id),
    name: row.name,
    role: row.role,
    contact: row.contact,
    availability: row.availability,
    teamId: row.teamId || undefined,
    teamName: row.teamName || undefined,
  }));
}

export function createWorker(worker: Omit<MaintenanceWorker, 'id' | 'teamName'>): MaintenanceWorker {
  const db = getDb();
  const result = db.prepare(`
    INSERT INTO workers (name, role, contact, availability, teamId)
    VALUES (?, ?, ?, ?, ?)
  `).run(worker.name.trim(), worker.role.trim(), worker.contact.trim(), worker.availability, worker.teamId || null);
  const created = getWorkersList().find((item) => item.id === Number(result.lastInsertRowid));
  if (!created) throw new Error('Worker was saved but could not be loaded.');
  return created;
}

export function updateWorker(
  id: number,
  worker: Omit<MaintenanceWorker, 'id' | 'teamName'>
): MaintenanceWorker | null {
  const db = getDb();
  const result = db.prepare(`
    UPDATE workers SET name = ?, role = ?, contact = ?, availability = ?, teamId = ?
    WHERE id = ?
  `).run(worker.name.trim(), worker.role.trim(), worker.contact.trim(), worker.availability, worker.teamId || null, id);
  return result.changes ? getWorkersList().find((item) => item.id === id) || null : null;
}

function formatReportRow(row: any): RoadDamageReport {
  let bboxes = [];
  try {
    bboxes = row.bboxes ? JSON.parse(row.bboxes) : [];
  } catch {
    bboxes = [];
  }

  let preprocessing = undefined;
  try {
    preprocessing = row.preprocessing ? JSON.parse(row.preprocessing) : undefined;
  } catch {
    preprocessing = undefined;
  }

  const breakdown = calculatePriorityBreakdown(
    row.severity as SeverityLevel,
    row.numberOfReports || 1,
    row.damageType as DamageType,
    row.timestamp
  );

  const publicImageUrl = (value: string | null | undefined) => {
    if (typeof value === 'string' && value.startsWith('data:image/')) {
      return `/api/reports/${row.id}/image`;
    }
    return value || undefined;
  };

  return {
    id: row.id,
    reportNumber: row.reportNumber,
    damageType: row.damageType,
    severity: row.severity,
    confidence: Number(row.confidence),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    roadName: row.roadName,
    landmark: row.landmark || undefined,
    imageUrl: publicImageUrl(row.imageUrl) || '',
    annotatedImageUrl: publicImageUrl(row.annotatedImageUrl || row.imageUrl),
    originalImageUrl: publicImageUrl(row.originalImageUrl || row.imageUrl),
    reportedByName: row.reportedByName || undefined,
    reportedByContact: row.reportedByContact || undefined,
    timestamp: row.timestamp,
    detectedAt: row.detectedAt,
    status: row.status,
    priorityScore: Number(row.priorityScore),
    priorityLevel: row.priorityLevel,
    numberOfReports: Number(row.numberOfReports || 1),
    clusterId: row.clusterId || undefined,
    duplicateOf: row.duplicateOf || undefined,
    notes: row.notes || undefined,
    assignedTeam: row.assignedTeam || undefined,
    assignedWorkerId: row.assignedWorkerId ? Number(row.assignedWorkerId) : undefined,
    repairInstructions: row.repairInstructions || undefined,
    resolutionNotes: row.resolutionNotes || undefined,
    resolvedAt: row.resolvedAt || undefined,
    bboxes,
    preprocessing,
    breakdown,
  };
}
