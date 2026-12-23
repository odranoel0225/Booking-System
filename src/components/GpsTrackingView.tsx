import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { BUSINESS_PROFILE } from '../constants';
import type { Booking, TraccarConfig, Vehicle } from '../types';
import {
  formatDateTimePHT,
  getManilaNowInput,
  getVehicleRentalStatus,
} from '../utils';
import { StatusBadge } from './StatusBadge';

interface GpsTrackingViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  traccar: TraccarConfig;
  onUpdateTraccar: (next: TraccarConfig) => void;
  onUpdateVehicleLocation: (vehicleId: string, location: string) => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onToast: (message: string) => void;
}

const DEFAULT_MAP_CENTER = { lat: 13.9414, lng: 121.6234 };

export function GpsTrackingView({
  vehicles,
  bookings,
  traccar,
  onUpdateTraccar,
  onUpdateVehicleLocation,
  onEditVehicle,
  onToast,
}: GpsTrackingViewProps) {
  const [selectedId, setSelectedId] = useState<string>(vehicles[0]?.id || '');
  const [serverUrl, setServerUrl] = useState(traccar.serverUrl);
  const [token, setToken] = useState('');
  const [zoom, setZoom] = useState(1);
  const [manualLocation, setManualLocation] = useState('');
  const nowInput = getManilaNowInput();

  const stats = useMemo(() => {
    const assigned = vehicles.filter((v) => v.imei || v.traccarId).length;
    const located = vehicles.filter((v) => Boolean(v.location)).length;
    const unassigned = vehicles.length - assigned;
    return { assigned, located, unassigned };
  }, [vehicles]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedId) || vehicles[0],
    [vehicles, selectedId]
  );

  // Project lat/lng onto our clean Lucena/Quezon vector canvas (0..100%)
  const projectPoint = (lat?: number, lng?: number) => {
    const useLat = lat ?? DEFAULT_MAP_CENTER.lat;
    const useLng = lng ?? DEFAULT_MAP_CENTER.lng;
    const x = 50 + (useLng - DEFAULT_MAP_CENTER.lng) * 90 * zoom;
    const y = 50 - (useLat - DEFAULT_MAP_CENTER.lat) * 210 * zoom;
    return {
      left: `${Math.max(10, Math.min(90, x))}%`,
      top: `${Math.max(12, Math.min(88, y))}%`,
    };
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = serverUrl.trim();
    if (!cleaned) {
      onUpdateTraccar({ serverUrl: '', connected: false });
      onToast('Traccar server settings cleared.');
      return;
    }
    onUpdateTraccar({
      serverUrl: cleaned,
      connected: true,
      lastChecked: getManilaNowInput(),
    });
    setToken('');
    onToast('Traccar connection preferences saved locally.');
  };

  const handleSaveManualLocation = () => {
    if (!selectedVehicle || !manualLocation.trim()) return;
    onUpdateVehicleLocation(selectedVehicle.id, manualLocation.trim());
    setManualLocation('');
    onToast(`Updated location for ${selectedVehicle.name}.`);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
          GPS tracking
        </h1>
        <p className="mt-1.5 text-[15px] text-[#667085]">
          Monitor GT02 trackers, update vehicle locations, or open your DAGPS portal.
        </p>
      </div>

      {/* Dark GPS Hero Banner */}
      <section className="flex flex-wrap items-center gap-5 rounded-[14px] bg-[#202532] p-6 text-white">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#383c4b] text-[#ff933e]">
          <Radio size={30} aria-hidden="true" />
        </div>
        <div className="min-w-[240px] flex-1">
          <h2 className="text-[22px] font-bold tracking-[-0.02em]">
            Fleet GPS tracking
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#c3c8d2]">
            {traccar.connected
              ? `Configured for ${traccar.serverUrl}. Manage tracker IDs and check-in positions below.`
              : 'Connect a private Traccar server to bring your GT02 trackers into one dashboard, or continue using your DAGPS account with manual location logs.'}
          </p>
          <div className="mt-2.5 text-xs font-semibold text-[#ffd4a0]">
            {traccar.connected
              ? 'Traccar preferences saved (local workspace)'
              : 'Manual location mode · API not connected'}
          </div>
        </div>
        <a
          href={BUSINESS_PROFILE.dagpsPortalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#202635] transition hover:bg-[#f2f4f7]"
        >
          Open DAGPS
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      </section>

      {/* 3-Column GPS Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Assigned trackers</div>
          <div className="tabular-nums mt-2.5 text-[30px] font-bold tracking-[-0.03em] text-[#262321]">
            {stats.assigned}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            Vehicles with IMEI or Traccar ID
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Locations logged</div>
          <div className="tabular-nums mt-2.5 text-[30px] font-bold tracking-[-0.03em] text-[#262321]">
            {stats.located}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            Latest manual or GPS checkpoints
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-[18px]">
          <div className="text-sm font-semibold text-[#5c6575]">Unassigned vehicles</div>
          <div className="tabular-nums mt-2.5 text-[30px] font-bold tracking-[-0.03em] text-[#262321]">
            {stats.unassigned}
          </div>
          <div className="mt-1 text-xs text-[#778091]">
            GPS assignments are optional
          </div>
        </div>
      </div>

      {/* Vehicle Map + Detail Grid */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)]">
        <section className="flex flex-col overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                Vehicle map
              </h2>
              <p className="mt-0.5 text-[13px] text-[#667085]">
                Quezon / CALABARZON overview centered on Lucena City
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[#e9e1da] text-[#5c6575] hover:bg-[#f7f8fa]"
              >
                <Minus size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={() => setZoom(1)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[#e9e1da] text-[#5c6575] hover:bg-[#f7f8fa]"
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[#e9e1da] text-[#5c6575] hover:bg-[#f7f8fa]"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative mx-5 mb-5 min-h-[340px] flex-1 overflow-hidden rounded-xl border border-[#e0dbd4] bg-[#eef2ec]">
            {/* Stylized regional grid & roads SVG */}
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 800 420"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              <rect width="800" height="420" fill="#eef2ec" />
              {/* Tayabas Bay coastline */}
              <path
                d="M0 320 Q180 300 360 335 T800 305 L800 420 L0 420 Z"
                fill="#d5e5f0"
              />
              {/* Subtle grid */}
              {Array.from({ length: 11 }, (_, i) => (
                <line
                  key={`v-${i}`}
                  x1={i * 80}
                  y1={0}
                  x2={i * 80}
                  y2={420}
                  stroke="#dde3da"
                  strokeWidth="1"
                />
              ))}
              {Array.from({ length: 6 }, (_, i) => (
                <line
                  key={`h-${i}`}
                  x1={0}
                  y1={i * 80}
                  x2={800}
                  y2={i * 80}
                  stroke="#dde3da"
                  strokeWidth="1"
                />
              ))}
              {/* Maharlika Hwy & SLEX stylized corridor */}
              <path
                d="M40 80 Q210 150 390 215 T740 165"
                fill="none"
                stroke="#f5c38b"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M390 215 Q380 120 420 20"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <text x="120" y="102" fill="#7c8779" fontSize="11" fontWeight="600">
                Sto. Tomas / SLEX
              </text>
              <text x="355" y="242" fill="#4f5b4e" fontSize="12" fontWeight="700">
                Lucena City
              </text>
              <text x="615" y="185" fill="#7c8779" fontSize="11" fontWeight="600">
                Pagbilao
              </text>
              <text x="480" y="378" fill="#5e7f96" fontSize="11" fontWeight="600">
                Tayabas Bay
              </text>
            </svg>

            {/* Vehicle pins */}
            {vehicles.map((v) => {
              const pos = projectPoint(v.lat, v.lng);
              const isSelected = selectedVehicle?.id === v.id;
              return (
                <button
                  type="button"
                  key={v.id}
                  style={{ left: pos.left, top: pos.top }}
                  onClick={() => setSelectedId(v.id)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold shadow-sm transition ${
                    isSelected
                      ? 'z-20 border-[#211d1b] bg-[#c3430c] text-white scale-105'
                      : 'z-10 border-[#d4cec7] bg-white text-[#262321] hover:border-[#c3430c]'
                  }`}
                >
                  <Navigation size={11} aria-hidden="true" />
                  <span className="max-w-[90px] truncate">{v.plate || v.name}</span>
                </button>
              );
            })}

            {vehicles.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <h3 className="text-base font-semibold text-[#262321]">
                  Waiting for GPS positions
                </h3>
                <p className="mt-1 max-w-xs text-sm text-[#5c6575]">
                  Add vehicles to plot tracker coordinates and manual check-ins.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Selected Vehicle Telemetry */}
        <section className="flex flex-col rounded-[13px] border border-[#e9e1da] bg-white p-5">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Selected vehicle
          </h2>
          {selectedVehicle ? (
            <div className="mt-4 flex flex-1 flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#262321]">
                    {selectedVehicle.name}
                  </h3>
                  <p className="font-mono-tabular mt-0.5 text-xs text-[#667085]">
                    {selectedVehicle.plate || 'No plate'} ·{' '}
                    {selectedVehicle.traccarId || selectedVehicle.imei || 'No tracker'}
                  </p>
                </div>
                <StatusBadge
                  value={getVehicleRentalStatus(selectedVehicle, bookings, nowInput)}
                />
              </div>

              <div className="space-y-2.5 border-y border-[#edf0f3] py-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#667085]">Last location</span>
                  <strong className="text-right font-semibold text-[#262321]">
                    {selectedVehicle.location || 'Not recorded'}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#667085]">Updated (PHT)</span>
                  <span className="tabular-nums text-[#344054]">
                    {formatDateTimePHT(selectedVehicle.locationUpdated)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#667085]">Last speed</span>
                  <span className="tabular-nums text-[#344054]">
                    {selectedVehicle.speedKph ?? 0} km/h
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#667085]">Coordinates</span>
                  <span className="font-mono-tabular text-xs text-[#344054]">
                    {selectedVehicle.lat && selectedVehicle.lng
                      ? `${selectedVehicle.lat.toFixed(4)}, ${selectedVehicle.lng.toFixed(4)}`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  Log manual location update
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualLocation}
                    onChange={(e) => setManualLocation(e.target.value)}
                    placeholder="e.g. SM City Lucena"
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#d8dde5] bg-white px-3 text-sm text-[#262321]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveManualLocation}
                    disabled={!manualLocation.trim()}
                    className="min-h-[40px] whitespace-nowrap rounded-lg bg-[#c3430c] px-3.5 text-sm font-semibold text-white hover:bg-[#a93411]"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                {selectedVehicle.lat && selectedVehicle.lng && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedVehicle.lat},${selectedVehicle.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                  >
                    <MapPin size={14} aria-hidden="true" />
                    Open in Google Maps
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onEditVehicle(selectedVehicle)}
                  className="inline-flex min-h-[38px] items-center rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                >
                  Edit tracker ID
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#667085]">
              Add a vehicle to inspect tracking details.
            </p>
          )}
        </section>
      </div>

      {/* Live Tracker Directory */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Live tracker directory
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Vehicle tracker assignments and last known positions
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Vehicle</th>
                <th className="px-4 py-3">Tracker ID / IMEI</th>
                <th className="px-4 py-3">Last location</th>
                <th className="px-4 py-3">Updated</th>
                <th className="py-3 pl-4 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-[#fafbfc]">
                  <td className="py-3 pl-5 pr-4">
                    <div className="font-semibold text-[#262321]">{v.name}</div>
                    <div className="font-mono-tabular text-xs text-[#667085]">
                      {v.plate || '—'}
                    </div>
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-xs text-[#344054]">
                    <div>{v.traccarId || 'Unassigned'}</div>
                    {v.imei && <div className="text-[#667085]">{v.imei}</div>}
                  </td>
                  <td className="px-4 py-3 text-[#344054]">
                    {v.location || <span className="text-[#87909d]">No location</span>}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-xs text-[#667085]">
                    {formatDateTimePHT(v.locationUpdated)}
                  </td>
                  <td className="py-3 pl-4 pr-5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedId(v.id)}
                      className="rounded-lg border border-[#e9e1da] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                    >
                      Select
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Traccar Setup Card */}
      <section className="rounded-[13px] border border-[#e9e1da] bg-white p-5">
        <div className="mb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Vehicle tracker assignments
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            New to Traccar? Follow these steps before migrating GT02 units from DAGPS.
          </p>
        </div>

        <ol className="mb-5 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#455164]">
          <li>
            Prepare a{' '}
            <a
              href="https://www.traccar.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#c3430c] underline"
            >
              self-hosted Traccar
            </a>{' '}
            instance for private fleet telemetry.
          </li>
          <li>
            In Traccar, add one GT02 device using its unique tracker ID. Confirm the
            supported protocol and original DAGPS server settings before changing any tracker.
          </li>
          <li>
            Generate a Traccar access token in your account settings, then connect here.
          </li>
          <li>
            Match your RJEY Car Rental Services vehicle’s IMEI or Traccar device ID. Verify
            one vehicle updates reliably before moving others.
          </li>
        </ol>

        <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-[#f4f7f5] p-3 text-xs leading-relaxed text-[#355245]">
          <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#078461]" aria-hidden="true" />
          <span>
            Keep DAGPS active during migration so you always have uninterrupted location
            recovery for active rentals.
          </span>
        </div>

        <form onSubmit={handleConnectSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#344054]">
            Traccar server URL
            <input
              type="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="https://gps.yourdomain.com"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Access token (optional)
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Stored only in session memory"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              Save connection preferences
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
