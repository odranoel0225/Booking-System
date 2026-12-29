import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { VEHICLE_CATEGORIES } from '../constants';
import type { SampleImageKey, Vehicle } from '../types';
import { getNorthBicolRate } from '../utils';
import { VehicleThumb } from './VehicleThumb';

interface SubconVehicleEditModalProps {
  vehicle: Vehicle;
  onSave: (
    vehicle: Vehicle,
    updates: Partial<
      Pick<
        Vehicle,
        | 'name'
        | 'plate'
        | 'year'
        | 'color'
        | 'type'
        | 'seats'
        | 'rate12'
        | 'rate'
        | 'rateNorthBicol'
        | 'photoDataUrl'
        | 'sampleImage'
        | 'notes'
      >
    >
  ) => Promise<void> | void;
  onClose: () => void;
}

const SAMPLE_PRESETS: Array<{ key: SampleImageKey; label: string }> = [
  { key: 'vios-2026', label: 'Vios Sedan' },
  { key: 'honda-city', label: 'Honda City' },
  { key: 'sonet', label: 'Kia Sonet' },
  { key: 'veloz', label: 'Veloz White' },
  { key: 'veloz-black', label: 'Veloz Black' },
  { key: 'xpander', label: 'Xpander' },
  { key: 'xpander-cross', label: 'Xpander Cross' },
  { key: 'hiace', label: 'Hiace Van' },
];

export function SubconVehicleEditModal({
  vehicle,
  onSave,
  onClose,
}: SubconVehicleEditModalProps) {
  const [name, setName] = useState(vehicle.name);
  const [plate, setPlate] = useState(vehicle.plate);
  const [year, setYear] = useState(vehicle.year || '');
  const [color, setColor] = useState(vehicle.color || '');
  const [type, setType] = useState(vehicle.type || 'Sedan');
  const [seats, setSeats] = useState(vehicle.seats || '');
  const [rate12, setRate12] = useState(String(vehicle.rate12 ?? 0));
  const [rate, setRate] = useState(String(vehicle.rate ?? 0));
  const [rateNorthBicol, setRateNorthBicol] = useState(
    String(getNorthBicolRate(vehicle))
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    vehicle.photoDataUrl
  );
  const [sampleImage, setSampleImage] = useState<SampleImageKey | undefined>(
    vehicle.sampleImage
  );
  const [notes, setNotes] = useState(vehicle.notes || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const previewVehicle: Vehicle = {
    ...vehicle,
    name: name || vehicle.name,
    photoDataUrl,
    sampleImage,
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Vehicle name is required.');
      return;
    }
    const parsed12 = Number(rate12);
    const parsed24 = Number(rate);
    const parsedNB = Number(rateNorthBicol);
    if (!Number.isFinite(parsed12) || parsed12 < 0) {
      setError('South Luzon 12-hour rate must be ₱0 or higher.');
      return;
    }
    if (!Number.isFinite(parsed24) || parsed24 < 0) {
      setError('South Luzon 24-hour rate must be ₱0 or higher.');
      return;
    }
    if (!Number.isFinite(parsedNB) || parsedNB < 0) {
      setError('North Luzon / Bicol 24-hour rate must be ₱0 or higher.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(vehicle, {
        name: cleanName,
        plate: plate.trim(),
        year: year.trim() || undefined,
        color: color.trim() || undefined,
        type,
        seats: seats.trim() || undefined,
        rate12: Math.round(parsed12),
        rate: Math.round(parsed24),
        rateNorthBicol: Math.round(parsedNB),
        photoDataUrl,
        sampleImage,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save vehicle updates.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181412]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subcon-vehicle-edit-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-[#e9e1da] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2
              id="subcon-vehicle-edit-title"
              className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              Edit vehicle rates &amp; photo
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Updates sync automatically to RJEY&apos;s booking system and public website.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-8 w-8 place-items-center rounded-lg text-[#667085] transition hover:bg-[#f5f2ee] hover:text-[#262321]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded-lg border border-[#f5c2c7] bg-[#fff5f6] px-3.5 py-2.5 text-xs font-medium text-[#b42336]">
              {error}
            </div>
          )}

          {/* Vehicle Photo Section */}
          <div className="rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4">
            <div className="flex flex-wrap items-center gap-4">
              <VehicleThumb
                vehicle={previewVehicle}
                className="h-[76px] w-[112px] shrink-0 rounded-lg border border-[#e4dbd2]"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-xs font-semibold text-[#344054]">
                  Vehicle photo
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:border-[#c3430c] hover:text-[#c3430c]">
                    <Upload size={13} aria-hidden="true" />
                    Upload photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(undefined)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#f2c3cb] bg-white px-2.5 text-xs font-semibold text-[#b42336] hover:bg-[#fff5f6]"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      Remove photo
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <ImageIcon size={13} className="shrink-0 text-[#87909d]" aria-hidden="true" />
                  <select
                    value={sampleImage || ''}
                    onChange={(e) =>
                      setSampleImage(
                        (e.target.value || undefined) as SampleImageKey | undefined
                      )
                    }
                    aria-label="Fallback preset image"
                    className="h-[32px] rounded-md border border-[#d9dde5] bg-white px-2 text-xs text-[#344054]"
                  >
                    <option value="">Default preset image…</option>
                    {SAMPLE_PRESETS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Vehicle Details */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sub-veh-name"
                className="mb-1 block text-xs font-semibold text-[#344054]"
              >
                Vehicle name
              </label>
              <input
                id="sub-veh-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>

            <div>
              <label
                htmlFor="sub-veh-plate"
                className="mb-1 block text-xs font-semibold text-[#344054]"
              >
                Plate number
              </label>
              <input
                id="sub-veh-plate"
                type="text"
                maxLength={40}
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                className="font-mono-tabular h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>

            <div>
              <label
                htmlFor="sub-veh-type"
                className="mb-1 block text-xs font-semibold text-[#344054]"
              >
                Category
              </label>
              <select
                id="sub-veh-type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              >
                {VEHICLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="sub-veh-year"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  Year
                </label>
                <input
                  id="sub-veh-year"
                  type="text"
                  maxLength={10}
                  placeholder="2025"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-2.5 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
              <div>
                <label
                  htmlFor="sub-veh-color"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  Color
                </label>
                <input
                  id="sub-veh-color"
                  type="text"
                  maxLength={60}
                  placeholder="White"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-2.5 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
              <div>
                <label
                  htmlFor="sub-veh-seats"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  Seats
                </label>
                <input
                  id="sub-veh-seats"
                  type="text"
                  maxLength={20}
                  placeholder="5"
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-2.5 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
            </div>
          </div>

          {/* Rental Rates */}
          <div className="rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-[#5c4b40]">
              Rental rates (₱)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="sub-veh-rate12"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  South Luzon 12h
                </label>
                <input
                  id="sub-veh-rate12"
                  type="number"
                  min="0"
                  step="50"
                  required
                  value={rate12}
                  onChange={(e) => setRate12(e.target.value)}
                  className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
              <div>
                <label
                  htmlFor="sub-veh-rate24"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  South Luzon 24h
                </label>
                <input
                  id="sub-veh-rate24"
                  type="number"
                  min="0"
                  step="50"
                  required
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
              <div>
                <label
                  htmlFor="sub-veh-ratenb"
                  className="mb-1 block text-xs font-semibold text-[#344054]"
                >
                  North Luzon / Bicol 24h
                </label>
                <input
                  id="sub-veh-ratenb"
                  type="number"
                  min="0"
                  step="50"
                  required
                  value={rateNorthBicol}
                  onChange={(e) => setRateNorthBicol(e.target.value)}
                  className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="sub-veh-notes"
              className="mb-1 block text-xs font-semibold text-[#344054]"
            >
              Unit notes <span className="font-normal text-[#87909d]">(optional)</span>
            </label>
            <textarea
              id="sub-veh-notes"
              rows={2}
              maxLength={1000}
              placeholder="Fuel type, transmission, coding day, or pickup instructions…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#d9dde5] bg-white px-3 py-2 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[#edf0f3] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411] disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save vehicle updates'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
