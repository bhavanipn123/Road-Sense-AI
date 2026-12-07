'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { LocateFixed, MapPin, X } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { DamageType, RoadDamageReport, SeverityLevel } from '@/types';

type Coordinates = { lat: number; lng: number };
type Filters = { damageType: string; severity: string; priority: string; status: string; place: string; search: string };

const DEFAULT_FILTERS: Filters = {
  damageType: 'all', severity: 'all', priority: 'all', status: 'all', place: '', search: '',
};

function damageColor(damageType: string) {
  const type = damageType.toLowerCase();
  if (type === 'deep hole' || type === 'deep pothole') return '#991b1b';
  if (type === 'pothole') return '#ef4444';
  if (type === 'crack') return '#f59e0b';
  if (type === 'surface damage' || type === 'surface deterioration') return '#3b82f6';
  if (type === 'waterlogging') return '#a855f7';
  return '#64748b';
}

function markerColor(report: RoadDamageReport) {
  return damageColor(String(report.damageType));
}

function reportIcon(report: RoadDamageReport) {
  const color = markerColor(report);
  return L.divIcon({
    className: 'roadsense-marker-icon',
    html: `<span style="display:block;position:relative;width:28px;height:28px;margin:2px 0 0 1px;border:3px solid #fff;border-radius:50% 50% 50% 0;background:${color};box-shadow:0 2px 9px #020617aa;transform:rotate(-45deg)"><span style="position:absolute;inset:6px;border:2px solid #ffffffd9;border-radius:50%"></span></span>`,
    iconSize: [30, 38],
    iconAnchor: [15, 36],
    popupAnchor: [0, -34],
  });
}

function reportClusterIcon(cluster: unknown) {
  const markers = (cluster as { getAllChildMarkers: () => Array<{ options: { title?: string } }> }).getAllChildMarkers();
  const colors = [...new Set(markers.map((marker) => damageColor(marker.options.title || 'Other')))];
  const colorDots = colors.map((color) => `<i style="display:block;width:8px;height:8px;border:1px solid white;border-radius:50%;background:${color}"></i>`).join('');
  return L.divIcon({
    className: 'roadsense-marker-icon',
    html: `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:48px;height:48px;border:3px solid white;border-radius:50%;background:#10234d;color:white;box-shadow:0 2px 10px #020617aa;font:700 13px/1 sans-serif"><span>${markers.length}</span><span style="display:flex;gap:2px">${colorDots}</span></div>`,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
}

const userIcon = L.divIcon({
  className: 'roadsense-marker-icon',
  html: '<span style="display:grid;width:26px;height:26px;place-items:center;border:3px solid white;border-radius:50%;background:#2563eb;box-shadow:0 0 0 7px #3b82f644,0 2px 9px #020617aa"><span style="width:7px;height:7px;border-radius:50%;background:white"></span></span>',
  iconSize: [30, 38],
  iconAnchor: [15, 19],
});
const draftIcon = L.divIcon({
  className: 'roadsense-marker-icon',
  html: '<span style="display:block;position:relative;width:28px;height:28px;margin:2px 0 0 1px;border:3px solid #fff;border-radius:50% 50% 50% 0;background:#f8fafc;box-shadow:0 2px 9px #020617aa;transform:rotate(-45deg)"><span style="position:absolute;inset:6px;border:2px solid #ffffffd9;border-radius:50%"></span></span>',
  iconSize: [30, 38],
  iconAnchor: [15, 36],
});

function MapClickHandler({ enabled, onPick }: { enabled: boolean; onPick: (point: Coordinates) => void }) {
  useMapEvents({
    click(event) {
      if (enabled) onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function Recenter({ point }: { point: Coordinates | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.flyTo([point.lat, point.lng], 15, { duration: 0.8 });
  }, [map, point]);
  return null;
}

function FocusReport({ report }: { report?: RoadDamageReport | null }) {
  const map = useMap();
  useEffect(() => {
    if (report) map.flyTo([report.latitude, report.longitude], 15, { duration: 0.8 });
  }, [map, report]);
  return null;
}

function KeepMapSized() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver.observe(container);
    const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
    };
  }, [map]);
  return null;
}

function formatDate(date: string) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleString();
}

export default function InteractiveMap({
  reports,
  selectedReport,
  onSelectReport,
  onReportCreated,
}: {
  reports: RoadDamageReport[];
  selectedReport?: RoadDamageReport | null;
  onSelectReport?: (report: RoadDamageReport) => void;
  onReportCreated?: (report: RoadDamageReport) => void;
}) {
  const { role } = useRole();
  const canCreate = role === 'admin' || role === 'operator';
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [tileProvider, setTileProvider] = useState<'osm' | 'carto'>('osm');
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [draftPoint, setDraftPoint] = useState<Coordinates | null>(null);
  const [roadName, setRoadName] = useState('');
  const [damageType, setDamageType] = useState<DamageType>('Pothole');
  const [severity, setSeverity] = useState<SeverityLevel>('Medium');
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');
  const [recenterPoint, setRecenterPoint] = useState<Coordinates | null>(null);

  const filteredReports = useMemo(() => reports.filter((report) => {
    if (!Number.isFinite(report.latitude) || !Number.isFinite(report.longitude)) return false;
    const match = (value: string, query: string) => value.toLowerCase().includes(query.toLowerCase());
    if (filters.damageType !== 'all' && !match(String(report.damageType), filters.damageType)) return false;
    if (filters.severity !== 'all' && report.severity !== filters.severity) return false;
    if (filters.priority !== 'all' && report.priorityLevel !== filters.priority) return false;
    if (filters.status !== 'all' && report.status !== filters.status) return false;
    if (filters.place && !match(`${report.roadName} ${report.landmark || ''}`, filters.place)) return false;
    if (filters.search && !match(`${report.reportNumber} ${report.id} ${report.damageType} ${report.severity} ${report.status} ${report.roadName} ${report.landmark || ''} ${report.notes || ''}`, filters.search)) return false;
    return true;
  }), [reports, filters]);

  const useMyLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('This browser does not support GPS location.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lng: coords.longitude };
        setUserLocation(point);
        setRecenterPoint(point);
        setLocating(false);
      },
      (error) => {
        setGeoError(error.code === error.PERMISSION_DENIED ? 'Location permission was denied.' : 'Could not get your location. Try again.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  };

  const handleCreateReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftPoint) return;
    setSaving(true);
    setCreateError('');
    try {
      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: draftPoint.lat,
          longitude: draftPoint.lng,
          roadName: roadName.trim(),
          damageType,
          severity,
          imageUrl: '/samples/pothole-severe.jpg',
          notes: 'Report created from the live map pin.',
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not create report.');
      onReportCreated?.(data.report);
      setDraftPoint(null);
      setRoadName('');
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create report.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = 'min-w-0 rounded-lg border border-[#294174] bg-[#0b1734] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-400';
  const setFilter = (key: keyof Filters, value: string) => setFilters((current) => ({ ...current, [key]: value }));

  return (
    <div className="flex h-full min-h-[580px] flex-col overflow-hidden rounded-xl border border-[#1b2f63] bg-[#09132d]">
      <div className="grid grid-cols-1 gap-2 border-b border-[#1b2f63] p-3 sm:grid-cols-2 xl:grid-cols-6">
        <input className={fieldClass} value={filters.search} onChange={(e) => setFilter('search', e.target.value)} placeholder="Search reports..." aria-label="Search reports" />
        <select className={fieldClass} value={filters.damageType} onChange={(e) => setFilter('damageType', e.target.value)} aria-label="Filter by damage type">
          <option value="all">All damage types</option><option>Pothole</option><option>Deep hole</option><option>Crack</option><option>Surface damage</option><option>Surface deterioration</option><option>Waterlogging</option><option>Other</option>
        </select>
        <select className={fieldClass} value={filters.severity} onChange={(e) => setFilter('severity', e.target.value)} aria-label="Filter by severity">
          <option value="all">All severity</option><option>High</option><option>Medium</option><option>Low</option>
        </select>
        <select className={fieldClass} value={filters.priority} onChange={(e) => setFilter('priority', e.target.value)} aria-label="Filter by priority">
          <option value="all">All priority scores</option><option value="High">High (66–100)</option><option value="Medium">Medium (31–65)</option><option value="Low">Low (0–30)</option>
        </select>
        <select className={fieldClass} value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option><option>Open</option><option>In Progress</option><option>Assigned</option><option>Resolved</option><option>Rejected</option>
        </select>
        <input className={fieldClass} value={filters.place} onChange={(e) => setFilter('place', e.target.value)} placeholder="City / state / area" aria-label="Filter by city, state, or area" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1b2f63] px-3 py-2 text-xs">
        <span className="text-slate-300">Showing {filteredReports.length} of {reports.length} reports <span className="text-slate-500">· Click a numbered cluster or zoom in for labeled pins</span></span>
        <div className="flex items-center gap-2">
          {canCreate && <span className="hidden text-slate-400 sm:inline">Click map to drop a report pin</span>}
          <button type="button" onClick={useMyLocation} disabled={locating} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/40 bg-blue-500/15 px-3 py-2 font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-60">
            <LocateFixed className="h-3.5 w-3.5" />{locating ? 'Locating…' : 'Use My Location'}
          </button>
        </div>
      </div>
      {geoError && <p className="px-3 pt-2 text-xs text-amber-300" role="status">{geoError}</p>}

      <div className="relative min-h-[420px] flex-1">
        <div className="absolute inset-0">
        <MapContainer center={[22.5, 79]} zoom={5} minZoom={4} maxBounds={[[5, 66], [38, 100]]} maxBoundsViscosity={0.75} scrollWheelZoom style={{ height: '100%', width: '100%' }} zoomControl>
          <TileLayer
            key={tileProvider}
            attribution={tileProvider === 'osm'
              ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              : '&copy; OpenStreetMap contributors &copy; CARTO'}
            url={tileProvider === 'osm'
              ? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
              : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'}
            maxZoom={19}
            eventHandlers={{ tileerror: () => setTileProvider((current) => current === 'osm' ? 'carto' : current) }}
          />
          <MapClickHandler enabled={canCreate} onPick={(point) => { setDraftPoint(point); setCreateError(''); }} />
          <KeepMapSized />
          <Recenter point={recenterPoint} />
          <FocusReport report={selectedReport} />
          <MarkerClusterGroup {...({
            chunkedLoading: true,
            maxClusterRadius: 36,
            zoomToBoundsOnClick: true,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: true,
            iconCreateFunction: reportClusterIcon,
          } as any)}>
            {filteredReports.map((report) => (
              <Marker
                key={report.id}
                position={[report.latitude, report.longitude]}
                icon={reportIcon(report)}
                title={report.damageType}
                eventHandlers={{ click: () => onSelectReport?.(report) }}
              >
                <Tooltip permanent direction="right" offset={[10, -10]} className="roadsense-report-label">
                  {report.damageType}
                </Tooltip>
                <Popup minWidth={250} maxWidth={280}>
                  <div className="w-[250px] space-y-2 text-slate-100">
                    <div className="flex items-start justify-between gap-2">
                      <div><div className="text-[10px] text-slate-400">ID #{report.id} · {report.reportNumber}</div><h3 className="font-bold">{report.damageType}</h3></div>
                      <span className="rounded bg-blue-500/20 px-2 py-1 text-xs font-bold text-blue-200">{report.priorityScore} pts</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-slate-300">
                      <span>Damage level: <b>{report.severity}</b></span><span>Status: <b>{report.status}</b></span>
                      <span>Priority: <b>{report.priorityLevel}</b></span><span>Date: <b>{formatDate(report.timestamp)}</b></span>
                    </div>
                    <p className="text-xs text-slate-300">{report.roadName}{report.landmark ? ` · ${report.landmark}` : ''}<br /><span className="text-[10px] text-slate-400">{report.latitude.toFixed(6)}, {report.longitude.toFixed(6)}</span></p>
                    {report.imageUrl && <img src={report.imageUrl} alt={`${report.damageType} report`} className="h-28 w-full rounded-lg object-cover" />}
                    <div className="flex gap-2">
                      <Link href={`/reports/${report.id}`} className="flex-1 rounded bg-blue-600 px-2 py-2 text-center text-xs font-bold text-white hover:bg-blue-500">View Report</Link>
                      <a href={`https://www.google.com/maps/dir/?api=1&destination=${report.latitude},${report.longitude}`} target="_blank" rel="noreferrer" className="flex-1 rounded bg-slate-700 px-2 py-2 text-center text-xs font-bold text-white hover:bg-slate-600">Get Directions</a>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MarkerClusterGroup>
          {userLocation && <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon}><Popup>Your current location</Popup></Marker>}
          {draftPoint && <Marker position={[draftPoint.lat, draftPoint.lng]} icon={draftIcon}><Popup>New report location</Popup></Marker>}
        </MapContainer>
        </div>

        <div className="absolute bottom-3 left-3 z-[1000] max-h-[45%] overflow-auto rounded-xl border border-[#294174] bg-[#08132bea] p-3 text-[11px] shadow-xl backdrop-blur">
          <div className="mb-2 font-bold text-white">Map key</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-200">
            {[
              ['#ef4444', 'Pothole'], ['#991b1b', 'Deep hole'], ['#f59e0b', 'Crack'], ['#3b82f6', 'Surface damage / deterioration'],
              ['#a855f7', 'Waterlogging'], ['#64748b', 'Other'], ['#2563eb', 'Your location'],
            ].map(([color, label]) => <span key={label} className="flex items-center gap-2"><i className="h-3 w-3 rounded-full border border-white/70" style={{ backgroundColor: color }} />{label}</span>)}
          </div>
          <p className="mt-2 border-t border-[#294174] pt-2 text-[10px] text-slate-400">Open a map pin to see report details and status.</p>
        </div>

        {canCreate && draftPoint && (
          <div className="absolute inset-0 z-[1100] flex items-center justify-center bg-slate-950/55 p-4">
            <form onSubmit={handleCreateReport} className="w-full max-w-md space-y-4 rounded-2xl border border-[#294174] bg-[#0c1837] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-white">Report damage at this location</h2><p className="mt-1 text-xs text-slate-400">{draftPoint.lat.toFixed(6)}, {draftPoint.lng.toFixed(6)}</p></div><button type="button" onClick={() => setDraftPoint(null)} aria-label="Close" className="text-slate-400 hover:text-white"><X className="h-5 w-5" /></button></div>
              <label className="block space-y-1 text-xs text-slate-300">Road / location name<input required value={roadName} onChange={(e) => setRoadName(e.target.value)} className={`${fieldClass} w-full`} placeholder="e.g. MG Road, Bengaluru" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-slate-300">Damage type<select value={damageType} onChange={(e) => setDamageType(e.target.value as DamageType)} className={`${fieldClass} w-full`}><option>Pothole</option><option>Deep hole</option><option>Crack</option><option>Surface damage</option><option>Surface deterioration</option><option>Waterlogging</option><option>Other</option></select></label>
                <label className="space-y-1 text-xs text-slate-300">Damage level<select value={severity} onChange={(e) => setSeverity(e.target.value as SeverityLevel)} className={`${fieldClass} w-full`}><option>High</option><option>Medium</option><option>Low</option></select></label>
              </div>
              {createError && <p className="text-xs text-red-300" role="alert">{createError}</p>}
              <button disabled={saving} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-60">{saving ? 'Saving report…' : 'Send Report'}</button>
            </form>
          </div>
        )}

        {!canCreate && <div className="pointer-events-none absolute right-3 top-3 z-[900] rounded-lg bg-[#08132bea] px-3 py-2 text-[11px] text-slate-300"><MapPin className="mr-1 inline h-3.5 w-3.5" />You can view map pins but not add reports</div>}
      </div>
    </div>
  );
}
