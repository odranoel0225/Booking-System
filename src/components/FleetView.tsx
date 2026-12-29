import { useMemo, useState } from 'react';
import { CalendarOff, CarFront, MapPin, Pencil, Plus, Search } from 'lucide-react';
import type { Booking, Vehicle } from '../types';
import {
  formatDateTimePHT,
  formatPHP,
  formatVehicleTypeLabel,
  getManilaNowInput,
  getNorthBicolRate,
  getUpcomingUnavailableRanges,
  getVehicleRentalStatus,
  isVehicleUnavailableAt,
} from '../utils';
import { StatusBadge } from './StatusBadge';
import { VehicleThumb } from './VehicleThumb';

interface FleetViewProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  canEditFleet?: boolean;
  canCreateEditBookings?: boolean;
  onAddVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onNewBooking: (vehicleId: string) => void;
}

const STATUS_TABS = [
  'All',
  'Available',
  'On rent',
  'Reserved',
  'Unavailable',
  'Maintenance',
  'Draft',
];

export function FleetView({
  vehicles,
  bookings,
  canEditFleet = true,
  canCreateEditBookings = true,
  onAddVehicle,
  onEditVehicle,
  onNewBooking,
}: FleetViewProps) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'subcon'>('all');
  const [query, setQuery] = useState('');
  const nowInput = getManilaNowInput();

  const enriched = useMemo(
    () =>
      vehicles.map((v) => ({
        vehicle: v,
        status: getVehicleRentalStatus(v, bookings, nowInput),
      })),
    [vehicles, bookings, nowInput]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ vehicle, status }) => {
      if (statusFilter !== 'All' && status !== statusFilter) return false;
      if (ownershipFilter !== 'all' && vehicle.ownership !== ownershipFilter) return false;
      if (!q) return true;
      return (
        vehicle.name.toLowerCase().includes(q) ||
        vehicle.plate.toLowerCase().includes(q) ||
        vehicle.type.toLowerCase().includes(q) ||
        vehicle.imei.toLowerCase().includes(q) ||
        vehicle.location.toLowerCase().includes(q)
      );
    });
  }, [enriched, statusFilter, ownershipFilter, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Fleet
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Manage vehicles, rental rates, ownership, photos, and GPS tracker assignments.
          </p>
        </div>
        {canEditFleet && (
          <button
            type="button"
            onClick={onAddVehicle}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
          >
            <Plus size={18} aria-hidden="true" />
            Add vehicle
          </button>
        )}
      </div>

      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#f3efea] p-1">
            {STATUS_TABS.map((tab) => {
              const count =
                tab === 'All'
                  ? enriched.length
                  : enriched.filter((e) => e.status === tab).length;
              const active = statusFilter === tab;
              return (
                <button
                  type="button"
                  key={tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  {tab} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-5 pb-4">
          <div className="flex min-h-[42px] w-full max-w-[320px] items-center gap-2 rounded-lg border border-[#dce0e7] bg-white px-3 text-[#8b93a1] focus-within:border-[#c3430c]">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vehicle, plate, or IMEI"
              className="w-full min-w-0 bg-transparent py-2 text-sm text-[#262321] outline-none"
            />
          </div>
          <select
            aria-label="Filter by ownership"
            value={ownershipFilter}
            onChange={(e) =>
              setOwnershipFilter(e.target.value as 'all' | 'owned' | 'subcon')
            }
            className="min-h-[42px] rounded-lg border border-[#dce0e7] bg-white px-3 py-2 text-sm text-[#344054]"
          >
            <option value="all">All ownership</option>
            <option value="owned">Owned units</option>
            <option value="subcon">Subcon units</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                <th className="py-3 pl-5 pr-4">Vehicle</th>
                <th className="px-4 py-3">Plate</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Rates (12h / 24h)</th>
                <th className="px-4 py-3">Online booking</th>
                <th className="px-4 py-3">Tracker & location</th>
                <th className="py-3 pl-4 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f3] text-sm">
              {filtered.map(({ vehicle, status }) => (
                <tr key={vehicle.id} className="hover:bg-[#fafbfc]">
                  <td className="py-3.5 pl-5 pr-4">
                    <div className="flex items-center gap-3">
                      <VehicleThumb vehicle={vehicle} />
                      <div>
                        <div className="font-semibold text-[#262321]">{vehicle.name}</div>
                        <div className="mt-0.5 text-xs text-[#667085]">
                          {formatVehicleTypeLabel(vehicle.type, vehicle.seats)} ·{' '}
                          {vehicle.color || 'Color N/A'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="font-mono-tabular px-4 py-3.5 text-[13px] font-medium text-[#344054]">
                    <div>{vehicle.plate || '—'}</div>
                    <div className="mt-0.5 font-sans text-xs text-[#667085]">
                      {vehicle.ownership === 'subcon' ? 'Subcon' : 'Owned'}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge value={status} />
                    {vehicle.condition === 'Maintenance' &&
                      (vehicle.maintenanceEnd || vehicle.maintenanceStart) &&
                      (status === 'Maintenance' ||
                        (vehicle.maintenanceStart &&
                          vehicle.maintenanceStart > nowInput)) && (
                        <div className="mt-1 text-[11px] font-medium text-[#875400]">
                          {vehicle.maintenanceStart &&
                          vehicle.maintenanceStart > nowInput
                            ? `Repair ${formatDateTimePHT(vehicle.maintenanceStart)}`
                            : vehicle.maintenanceEnd
                            ? `Until ${formatDateTimePHT(vehicle.maintenanceEnd)}`
                            : 'Scheduled repair'}
                        </div>
                      )}
                    {(() => {
                      const activeBlock = isVehicleUnavailableAt(vehicle, nowInput);
                      const upcomingBlocks = getUpcomingUnavailableRanges(vehicle, nowInput);
                      if (activeBlock) {
                        return (
                          <div className="mt-1 text-[11px] font-medium text-[#9a3412]">
                            Until {formatDateTimePHT(activeBlock.end)}
                            {activeBlock.reason ? ` · ${activeBlock.reason}` : ''}
                            {upcomingBlocks.length > 1
                              ? ` (+${upcomingBlocks.length - 1} more)`
                              : ''}
                          </div>
                        );
                      }
                      if (upcomingBlocks.length > 0) {
                        return (
                          <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#9a3412]">
                            <CalendarOff size={11} className="shrink-0" aria-hidden="true" />
                            <span>
                              {upcomingBlocks.length} blocked · Next{' '}
                              {formatDateTimePHT(upcomingBlocks[0].start)}
                            </span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </td>
                  <td className="tabular-nums px-4 py-3.5">
                    <div className="font-semibold text-[#262321]">
                      {formatPHP(vehicle.rate)}
                      <span className="ml-1 text-[11px] font-normal text-[#667085]">
                        /24h
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#667085]">
                      12h: {vehicle.rate12 > 0 ? formatPHP(vehicle.rate12) : '—'}
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-[#985408]">
                      N/Bicol: {formatPHP(getNorthBicolRate(vehicle))}/24h
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[13px] text-[#455164]">
                    {vehicle.onlineBooking && !vehicle.draft ? 'Listed online' : 'Hidden'}
                  </td>
                  <td className="px-4 py-3.5">
                    {vehicle.traccarId || vehicle.imei ? (
                      <div>
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#262321]">
                          <MapPin size={13} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
                          <span className="max-w-[190px] truncate">
                            {vehicle.location || 'No location yet'}
                          </span>
                        </div>
                        <div className="font-mono-tabular mt-0.5 text-xs text-[#667085]">
                          {vehicle.traccarId || vehicle.imei}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[13px] text-[#87909d]">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3.5 pl-4 pr-5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {canCreateEditBookings && (
                        <button
                          type="button"
                          onClick={() => onNewBooking(vehicle.id)}
                          className="whitespace-nowrap rounded-lg border border-[#e9e1da] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
                        >
                          Book
                        </button>
                      )}
                      {canEditFleet && (
                        <button
                          type="button"
                          onClick={() => onEditVehicle(vehicle)}
                          aria-label={`Edit ${vehicle.name}`}
                          className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-4 py-8 text-center">
              <div className="mb-3 grid h-[52px] w-[52px] place-items-center rounded-[13px] bg-[#f0f2f6] text-[#9aa4b3]">
                <CarFront size={24} aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#262321]">
                {vehicles.length === 0 ? 'No vehicles yet' : 'No matching vehicles'}
              </h3>
              <p className="mt-1 mb-4 text-sm text-[#667085]">
                {vehicles.length === 0
                  ? 'Add your first vehicle to begin accepting bookings.'
                  : 'Try adjusting your search or filter tabs.'}
              </p>
              {vehicles.length === 0 && (
                <button
                  type="button"
                  onClick={onAddVehicle}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                >
                  <Plus size={16} aria-hidden="true" />
                  Add vehicle
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
