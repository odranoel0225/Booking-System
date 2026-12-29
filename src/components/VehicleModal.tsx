import { useState } from 'react';
import { AlertCircle, CalendarOff, Plus, Trash2, Upload, X } from 'lucide-react';
import { SAMPLE_IMAGE_PATHS, VEHICLE_CATEGORIES } from '../constants';
import type {
  CategoryRatesMap,
  SampleImageKey,
  Vehicle,
  VehicleCondition,
  VehicleOwnership,
  VehicleUnavailableRange,
} from '../types';
import {
  formatDateTimePHT,
  formatDuration,
  getCategoryDefaultRate,
  getManilaNowInput,
  getNorthBicolRate,
} from '../utils';

interface VehicleModalProps {
  vehicle?: Vehicle;
  categoryRates: CategoryRatesMap;
  onSave: (vehicle: Vehicle) => void;
  onDelete?: (vehicleId: string) => void;
  onClose: () => void;
}

export function VehicleModal({
  vehicle,
  categoryRates,
  onSave,
  onDelete,
  onClose,
}: VehicleModalProps) {
  const isNew = !vehicle;
  const initialRates = getCategoryDefaultRate('Sedan', categoryRates);

  const [draft, setDraft] = useState<Vehicle>(() =>
    vehicle
      ? {
          ...vehicle,
          rateNorthBicol: getNorthBicolRate(vehicle),
          unavailableDates: [...(vehicle.unavailableDates || [])].sort((a, b) =>
            a.start.localeCompare(b.start)
          ),
        }
      : {
          id: `veh-${Date.now()}`,
          name: '',
          plate: '',
          year: '',
          color: '',
          type: 'Sedan',
          ownership: 'owned',
          seats: '5',
          rate12: initialRates.rate12,
          rate: initialRates.rate,
          rateNorthBicol: initialRates.rateNorthBicol,
          condition: 'Ready',
          unavailableDates: [],
          draft: false,
          onlineBooking: true,
          sampleImage: 'vios',
          imei: '',
          traccarId: '',
          location: 'Lucena City',
          locationUpdated: getManilaNowInput(),
          lat: 13.9414,
          lng: 121.6234,
          notes: '',
        }
  );
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockError, setBlockError] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nowInput = getManilaNowInput();
  const unavailableRanges = draft.unavailableDates || [];
  const pastRangeCount = unavailableRanges.filter((r) => r.end <= nowInput).length;

  const update = (patch: Partial<Vehicle>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const handleAddUnavailableRange = () => {
    setBlockError('');
    if (!blockStart || !blockEnd) {
      setBlockError('Select both start and end date & time.');
      return;
    }
    if (blockEnd <= blockStart) {
      setBlockError('End date & time must be after the start date & time.');
      return;
    }
    if (unavailableRanges.length >= 50) {
      setBlockError('Maximum of 50 blocked ranges per vehicle. Clear past entries first.');
      return;
    }
    const nextRange: VehicleUnavailableRange = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start: blockStart,
      end: blockEnd,
      reason: blockReason.trim() || undefined,
    };
    const nextList = [...unavailableRanges, nextRange].sort((a, b) =>
      a.start.localeCompare(b.start)
    );
    update({ unavailableDates: nextList });
    setBlockStart('');
    setBlockEnd('');
    setBlockReason('');
  };

  const handleRemoveUnavailableRange = (rangeId: string) => {
    update({
      unavailableDates: unavailableRanges.filter((r) => r.id !== rangeId),
    });
  };

  const handleClearPastUnavailable = () => {
    update({
      unavailableDates: unavailableRanges.filter((r) => r.end > nowInput),
    });
  };

  const handleCategoryChange = (nextCategory: string) => {
    const defaults = getCategoryDefaultRate(nextCategory, categoryRates);
    update({
      type: nextCategory,
      rate12: defaults.rate12,
      rate: defaults.rate,
      rateNorthBicol: defaults.rateNorthBicol,
    });
  };

  const handlePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Photo must be under 2 MB for local storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update({ photoDataUrl: reader.result });
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!draft.name.trim()) {
      setError('Enter a vehicle name.');
      return;
    }
    if (draft.year && !/^\d{4}$/.test(draft.year.trim())) {
      setError('Enter a valid four-digit vehicle year (e.g. 2024).');
      return;
    }
    if (
      draft.rate12 < 0 ||
      draft.rate < 0 ||
      (draft.rateNorthBicol ?? 0) < 0 ||
      draft.rate12 > draft.rate
    ) {
      setError('Enter valid rates. The 12-hour rate cannot exceed the 24-hour rate.');
      return;
    }
    if (
      draft.condition === 'Maintenance' &&
      draft.maintenanceStart &&
      draft.maintenanceEnd &&
      draft.maintenanceEnd <= draft.maintenanceStart
    ) {
      setError('Maintenance end date must be after the start date.');
      return;
    }

    let finalUnavailable = [...unavailableRanges];
    if (blockStart || blockEnd) {
      if (!blockStart || !blockEnd) {
        setError('Complete both start and end date & time for the blocked schedule, or clear the field.');
        return;
      }
      if (blockEnd <= blockStart) {
        setError('Blocked schedule end date & time must be after the start date & time.');
        return;
      }
      if (finalUnavailable.length < 50) {
        finalUnavailable = [
          ...finalUnavailable,
          {
            id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            start: blockStart,
            end: blockEnd,
            reason: blockReason.trim() || undefined,
          },
        ].sort((a, b) => a.start.localeCompare(b.start));
      }
    }

    onSave({
      ...draft,
      name: draft.name.trim(),
      plate: draft.plate.trim().toUpperCase(),
      year: draft.year?.trim() || '',
      color: draft.color?.trim() || '',
      seats: draft.seats?.trim() || '',
      maintenanceStart:
        draft.condition === 'Maintenance' && draft.maintenanceStart
          ? draft.maintenanceStart
          : undefined,
      maintenanceEnd:
        draft.condition === 'Maintenance' && draft.maintenanceEnd
          ? draft.maintenanceEnd
          : undefined,
      maintenanceNote:
        draft.condition === 'Maintenance' && draft.maintenanceNote?.trim()
          ? draft.maintenanceNote.trim()
          : undefined,
      unavailableDates: finalUnavailable.length > 0 ? finalUnavailable : undefined,
      imei: draft.imei.trim(),
      traccarId: draft.traccarId.trim(),
      location: draft.location.trim(),
      locationUpdated: draft.location ? getManilaNowInput() : draft.locationUpdated,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-modal-title"
    >
      <div className="max-h-[calc(100dvh-32px)] w-full max-w-[660px] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e9e1da] bg-white px-6 py-5">
          <div>
            <h2
              id="vehicle-modal-title"
              className="text-[22px] font-bold tracking-[-0.02em] text-[#262321]"
            >
              {isNew ? 'Add vehicle' : `Edit ${vehicle.name}`}
            </h2>
            <p className="mt-0.5 text-sm text-[#667085]">
              Update vehicle details, rental rates, photo, and optional GPS tracker ID.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-9 w-9 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-semibold text-[#344054]">
              Vehicle name
              <input
                required
                autoFocus
                type="text"
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
                placeholder="e.g. Toyota Vios"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Plate number
              <input
                type="text"
                value={draft.plate}
                onChange={(e) => update({ plate: e.target.value })}
                placeholder="e.g. ABC 1234"
                className="font-mono-tabular mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Vehicle year (for agreement)
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={draft.year || ''}
                onChange={(e) => update({ year: e.target.value })}
                placeholder="e.g. 2024"
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Vehicle color (for agreement)
              <input
                type="text"
                maxLength={80}
                value={draft.color || ''}
                onChange={(e) => update({ color: e.target.value })}
                placeholder="e.g. Silver Metallic"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <p className="text-xs text-[#667085] sm:col-span-2">
              Year and color are used to automatically fill the Vehicle Use Agreement.
            </p>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Vehicle category
              <select
                value={draft.type}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                {VEHICLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Ownership
              <select
                value={draft.ownership}
                onChange={(e) =>
                  update({ ownership: e.target.value as VehicleOwnership })
                }
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                <option value="owned">Owned</option>
                <option value="subcon">Subcon</option>
              </select>
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Seats
              <input
                type="text"
                value={draft.seats || ''}
                onChange={(e) => update({ seats: e.target.value })}
                placeholder="e.g. 7 or 12-15"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Condition
              <select
                value={draft.condition}
                onChange={(e) =>
                  update({ condition: e.target.value as VehicleCondition })
                }
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                <option value="Ready">Ready</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </label>
            {draft.condition === 'Maintenance' && (
              <div className="space-y-3 rounded-xl border border-[#f2d38a] bg-[#fffaf0] p-4 sm:col-span-2">
                <div>
                  <h3 className="text-sm font-bold text-[#744800]">
                    Scheduled repair / maintenance dates
                  </h3>
                  <p className="mt-0.5 text-xs text-[#875400]">
                    Set a date range so the unit is blocked only during repair and stays
                    bookable for future dates. Leave both dates blank to block indefinitely.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#5c3c05]">
                    Repair starts (PHT, optional)
                    <input
                      type="datetime-local"
                      value={draft.maintenanceStart || ''}
                      onChange={(e) => update({ maintenanceStart: e.target.value })}
                      className="tabular-nums mt-1 min-h-[40px] w-full rounded-lg border border-[#e7c980] bg-white px-3 text-sm font-normal text-[#262321]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#5c3c05]">
                    Back available / ends (PHT, optional)
                    <input
                      type="datetime-local"
                      value={draft.maintenanceEnd || ''}
                      onChange={(e) => update({ maintenanceEnd: e.target.value })}
                      className="tabular-nums mt-1 min-h-[40px] w-full rounded-lg border border-[#e7c980] bg-white px-3 text-sm font-normal text-[#262321]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#5c3c05] sm:col-span-2">
                    Repair note (optional)
                    <input
                      type="text"
                      value={draft.maintenanceNote || ''}
                      onChange={(e) => update({ maintenanceNote: e.target.value })}
                      placeholder="e.g. Under repair until Dec 24 — PMS / brake pads"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-[#e7c980] bg-white px-3 text-sm font-normal text-[#262321]"
                    />
                  </label>
                </div>
              </div>
            )}
            <label className="block text-[13px] font-semibold text-[#344054]">
              South Luzon 12h rate (₱)
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.rate12}
                onChange={(e) => update({ rate12: Number(e.target.value) || 0 })}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              South Luzon 24h rate (₱)
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.rate}
                onChange={(e) => update({ rate: Number(e.target.value) || 0 })}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054] sm:col-span-2">
              North Luzon / Bicol 24h rate (₱) — no 12-hour rate
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.rateNorthBicol ?? getNorthBicolRate(draft)}
                onChange={(e) =>
                  update({ rateNorthBicol: Number(e.target.value) || 0 })
                }
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#e6b99f] bg-[#fffaf6] px-3 text-sm font-normal text-[#262321]"
              />
            </label>
          </div>

          {/* Blocked / Unavailable Date & Time Ranges */}
          <div className="space-y-3.5 rounded-xl border border-[#e8cbb6] bg-[#fffaf5] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#ffedd5] text-[#c3430c]">
                  <CalendarOff size={16} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#262321]">
                    Blocked / unavailable dates &amp; times
                  </h3>
                  <p className="mt-0.5 text-xs text-[#667085]">
                    Block one or more schedules when this {draft.ownership === 'subcon' ? 'subcon' : 'owned'} unit
                    is booked with another company, used personally, or unavailable. Blocked ranges prevent
                    both admin and online bookings.
                  </p>
                </div>
              </div>
              {pastRangeCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearPastUnavailable}
                  className="text-xs font-semibold text-[#c3430c] hover:underline"
                >
                  Clear {pastRangeCount} past
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#455164]">
                Unavailable from (PHT)
                <input
                  type="datetime-local"
                  value={blockStart}
                  onChange={(e) => {
                    setBlockStart(e.target.value);
                    setBlockError('');
                  }}
                  className="tabular-nums mt-1 min-h-[40px] w-full rounded-lg border border-[#e2cbb9] bg-white px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#455164]">
                Unavailable until (PHT)
                <input
                  type="datetime-local"
                  min={blockStart || undefined}
                  value={blockEnd}
                  onChange={(e) => {
                    setBlockEnd(e.target.value);
                    setBlockError('');
                  }}
                  className="tabular-nums mt-1 min-h-[40px] w-full rounded-lg border border-[#e2cbb9] bg-white px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#455164]">
                  Reason (internal note only — hidden from customers)
                  <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      maxLength={160}
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="e.g. Booked with another rental, Owner personal use"
                      className="min-h-[40px] flex-1 rounded-lg border border-[#e2cbb9] bg-white px-3 text-sm font-normal text-[#262321]"
                    />
                    <button
                      type="button"
                      onClick={handleAddUnavailableRange}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#c3430c] px-3.5 text-xs font-semibold text-white transition hover:bg-[#a93411]"
                    >
                      <Plus size={14} aria-hidden="true" />
                      Add blocked range
                    </button>
                  </div>
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#667085]">Quick fill:</span>
                  {['Booked with another rental', 'Personal use', 'Subcon unavailable'].map(
                    (preset) => (
                      <button
                        type="button"
                        key={preset}
                        onClick={() => setBlockReason(preset)}
                        className="rounded border border-[#e2cbb9] bg-white px-2 py-0.5 font-medium text-[#5c4030] transition hover:border-[#c3430c] hover:text-[#c3430c]"
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {blockError && (
              <p className="flex items-center gap-1.5 rounded-lg bg-[#fff0f2] px-3 py-2 text-xs font-medium text-[#b42336]">
                <AlertCircle size={14} aria-hidden="true" />
                {blockError}
              </p>
            )}

            {unavailableRanges.length > 0 ? (
              <div className="divide-y divide-[#efe2d8] overflow-hidden rounded-lg border border-[#e9d8ca] bg-white">
                {unavailableRanges.map((range) => {
                  const isPast = range.end <= nowInput;
                  const isActiveNow = range.start <= nowInput && range.end > nowInput;
                  return (
                    <div
                      key={range.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                        isPast ? 'bg-[#fafafa] opacity-70' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="tabular-nums font-semibold text-[#262321]">
                            {formatDateTimePHT(range.start)} → {formatDateTimePHT(range.end)}
                          </span>
                          <span className="text-[11px] text-[#667085]">
                            ({formatDuration(range.start, range.end)})
                          </span>
                          {isActiveNow ? (
                            <span className="font-bold text-[#c3430c]">· Active now</span>
                          ) : isPast ? (
                            <span className="text-[#87909d]">· Past</span>
                          ) : (
                            <span className="font-medium text-[#985408]">· Upcoming</span>
                          )}
                        </div>
                        {range.reason && (
                          <div className="mt-0.5 truncate text-[11px] text-[#5c4b40]">
                            {range.reason}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveUnavailableRange(range.id)}
                        aria-label={`Remove blocked range ${formatDateTimePHT(range.start)}`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[#87909d] transition hover:bg-[#fff0f2] hover:text-[#d4253a]"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#87909d]">
                No blocked dates set. This unit is open whenever it has no overlapping bookings.
              </p>
            )}
          </div>

          {/* Photo Picker */}
          <div className="space-y-3 rounded-xl border border-[#dce2e9] bg-[#fbfcfe] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#262321]">Vehicle photo</h3>
                <p className="text-xs text-[#667085]">
                  Select a studio sample photo or upload your own.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 py-1.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]">
                <Upload size={13} aria-hidden="true" />
                Upload photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {(Object.keys(SAMPLE_IMAGE_PATHS) as SampleImageKey[]).map((key) => {
                const selected = !draft.photoDataUrl && draft.sampleImage === key;
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => update({ sampleImage: key, photoDataUrl: undefined })}
                    className={`overflow-hidden rounded-lg border text-center transition ${
                      selected
                        ? 'border-[#c3430c] ring-2 ring-[#f3c4a6]'
                        : 'border-[#dce2e9] hover:border-[#adb5c2]'
                    }`}
                  >
                    <img
                      src={SAMPLE_IMAGE_PATHS[key].src}
                      alt={SAMPLE_IMAGE_PATHS[key].label}
                      className="h-12 w-full object-cover"
                    />
                    <span className="block truncate px-1 py-1 text-[10px] font-medium text-[#455164]">
                      {SAMPLE_IMAGE_PATHS[key].label.split(' ').slice(-1)[0]}
                    </span>
                  </button>
                );
              })}
            </div>
            {draft.photoDataUrl && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#dce2e9] bg-white p-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={draft.photoDataUrl}
                    alt="Uploaded vehicle preview"
                    className="h-10 w-14 rounded object-cover"
                  />
                  <span className="text-xs font-medium text-[#344054]">
                    Custom photo selected
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => update({ photoDataUrl: undefined })}
                  className="text-xs font-semibold text-[#d4253a] hover:underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#e9e1da] p-3 text-xs">
              <input
                type="checkbox"
                checked={draft.onlineBooking}
                onChange={(e) => update({ onlineBooking: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#c3430c]"
              />
              <span>
                <strong className="block text-[#262321]">List for online booking</strong>
                <span className="text-[#667085]">Visible on the customer booking site.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#e9e1da] p-3 text-xs">
              <input
                type="checkbox"
                checked={draft.draft}
                onChange={(e) => update({ draft: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#c3430c]"
              />
              <span>
                <strong className="block text-[#262321]">Save as draft</strong>
                <span className="text-[#667085]">Hides vehicle from active availability.</span>
              </span>
            </label>
          </div>

          {/* GPS Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-semibold text-[#344054]">
              Traccar device ID (optional)
              <input
                type="text"
                value={draft.traccarId}
                onChange={(e) => update({ traccarId: e.target.value })}
                placeholder="e.g. GT02-01"
                className="font-mono-tabular mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Tracker IMEI (optional)
              <input
                type="text"
                value={draft.imei}
                onChange={(e) => update({ imei: e.target.value })}
                placeholder="e.g. 864209051234011"
                className="font-mono-tabular mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054] sm:col-span-2">
              Last known location
              <input
                type="text"
                value={draft.location}
                onChange={(e) => update({ location: e.target.value })}
                placeholder="e.g. Mayao Crossing, Lucena City"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054] sm:col-span-2">
              Notes
              <textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => update({ notes: e.target.value })}
                placeholder="RFID status, accessories, maintenance notes…"
                className="mt-1.5 w-full rounded-lg border border-[#d8dde5] bg-white px-3 py-2 text-sm font-normal text-[#262321]"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg bg-[#fff0f2] px-3 py-2.5 text-sm text-[#b42336]">
              <AlertCircle size={16} aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#e9e1da] bg-white pt-4">
            <div>
              {!isNew && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDelete(vehicle.id)}
                      className="min-h-[40px] rounded-lg bg-[#d4253a] px-3 text-xs font-semibold text-white"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[40px] rounded-lg border border-[#d9dde5] px-3 text-xs font-semibold text-[#344054]"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#f2c3cb] bg-white px-3 text-xs font-semibold text-[#d4253a] hover:bg-[#fff5f6]"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                )
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411]"
              >
                {isNew ? 'Add vehicle' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
