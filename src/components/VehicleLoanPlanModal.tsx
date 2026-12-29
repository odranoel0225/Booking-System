import { useState, type FormEvent } from 'react';
import { Landmark, Radio, X } from 'lucide-react';
import type { Vehicle } from '../types';
import { formatPHP } from '../utils';

interface VehicleLoanPlanModalProps {
  vehicle: Vehicle;
  onSave: (updatedVehicle: Vehicle) => void;
  onClose: () => void;
}

export function VehicleLoanPlanModal({
  vehicle,
  onSave,
  onClose,
}: VehicleLoanPlanModalProps) {
  const [loanBank, setLoanBank] = useState(vehicle.loanBank || '');
  const [monthlyAmortization, setMonthlyAmortization] = useState(
    vehicle.monthlyAmortization ? String(vehicle.monthlyAmortization) : ''
  );
  const [loanDueDay, setLoanDueDay] = useState(
    vehicle.loanDueDay ? String(vehicle.loanDueDay) : ''
  );
  const [loanStartMonth, setLoanStartMonth] = useState(vehicle.loanStartMonth || '');
  const [loanEndMonth, setLoanEndMonth] = useState(vehicle.loanEndMonth || '');
  const [monthlyGpsLoad, setMonthlyGpsLoad] = useState(
    vehicle.monthlyGpsLoad ? String(vehicle.monthlyGpsLoad) : ''
  );
  const [error, setError] = useState('');

  const amortNum = Number(monthlyAmortization) || 0;
  const gpsNum = Number(monthlyGpsLoad) || 0;
  const totalFixedMonthly = Math.round((amortNum + gpsNum) * 100) / 100;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAmort =
      monthlyAmortization.trim() === '' ? 0 : Number(monthlyAmortization);
    const parsedGps = monthlyGpsLoad.trim() === '' ? 0 : Number(monthlyGpsLoad);
    const parsedDueDay = loanDueDay.trim() === '' ? undefined : Number(loanDueDay);

    if (!Number.isFinite(parsedAmort) || parsedAmort < 0) {
      setError('Monthly bank amortization must be ₱0 or higher.');
      return;
    }
    if (!Number.isFinite(parsedGps) || parsedGps < 0) {
      setError('Monthly GPS data load must be ₱0 or higher.');
      return;
    }
    if (
      parsedDueDay !== undefined &&
      (!Number.isFinite(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31)
    ) {
      setError('Monthly due day must be between 1 and 31.');
      return;
    }
    if (loanStartMonth && loanEndMonth && loanEndMonth < loanStartMonth) {
      setError('Loan end month cannot be earlier than loan start month.');
      return;
    }

    const updated: Vehicle = {
      ...vehicle,
      loanBank: loanBank.trim() || undefined,
      monthlyAmortization:
        parsedAmort > 0 ? Math.round(parsedAmort * 100) / 100 : undefined,
      loanDueDay:
        parsedDueDay !== undefined ? Math.round(parsedDueDay) : undefined,
      loanStartMonth: loanStartMonth || undefined,
      loanEndMonth: loanEndMonth || undefined,
      monthlyGpsLoad:
        parsedGps > 0 ? Math.round(parsedGps * 100) / 100 : undefined,
    };

    onSave(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181412]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-plan-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-[#e9e1da] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2
              id="loan-plan-modal-title"
              className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              Monthly bank amortization &amp; GPS plan
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              {vehicle.name} · {vehicle.plate || 'No plate'}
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

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-[#f5c2c7] bg-[#fff5f6] px-3.5 py-2.5 text-xs font-medium text-[#b42336]">
              {error}
            </div>
          )}

          {/* Bank Amortization Section */}
          <div className="rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#5c4b40]">
              <Landmark size={14} className="text-[#c3430c]" aria-hidden="true" />
              Bank auto-loan amortization
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="loan-amort"
                  className="mb-1.5 block text-xs font-semibold text-[#344054]"
                >
                  Monthly amortization (₱)
                </label>
                <input
                  id="loan-amort"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 22500"
                  value={monthlyAmortization}
                  onChange={(e) => {
                    setMonthlyAmortization(e.target.value);
                    setError('');
                  }}
                  className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-bank"
                  className="mb-1.5 block text-xs font-semibold text-[#344054]"
                >
                  Bank / lender
                </label>
                <input
                  id="loan-bank"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. BDO, BPI, EastWest, PSBank"
                  value={loanBank}
                  onChange={(e) => setLoanBank(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="loan-due"
                  className="mb-1.5 block text-xs font-semibold text-[#344054]"
                >
                  Due day (1–31)
                </label>
                <input
                  id="loan-due"
                  type="number"
                  min="1"
                  max="31"
                  step="1"
                  placeholder="e.g. 15"
                  value={loanDueDay}
                  onChange={(e) => setLoanDueDay(e.target.value)}
                  className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-start"
                  className="mb-1.5 block text-xs font-semibold text-[#344054]"
                >
                  Start month <span className="font-normal text-[#87909d]">(opt.)</span>
                </label>
                <input
                  id="loan-start"
                  type="month"
                  value={loanStartMonth}
                  onChange={(e) => setLoanStartMonth(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-medium text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-end"
                  className="mb-1.5 block text-xs font-semibold text-[#344054]"
                >
                  End month <span className="font-normal text-[#87909d]">(opt.)</span>
                </label>
                <input
                  id="loan-end"
                  type="month"
                  value={loanEndMonth}
                  onChange={(e) => setLoanEndMonth(e.target.value)}
                  className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-medium text-[#262321] outline-none focus:border-[#c3430c]"
                />
              </div>
            </div>
          </div>

          {/* Monthly GPS Data Load Section */}
          <div className="rounded-xl border border-[#e9e1da] bg-white p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#5c4b40]">
              <Radio size={14} className="text-[#c3430c]" aria-hidden="true" />
              Fixed monthly GPS tracker data load
            </div>
            <p className="text-xs leading-relaxed text-[#667085]">
              Optional recurring SIM data promo per month (auto-deducted alongside bank
              amortization). You can also log ad-hoc GPS top-ups anytime in the ledger.
            </p>
            <div className="max-w-[240px]">
              <label
                htmlFor="loan-gps"
                className="mb-1.5 block text-xs font-semibold text-[#344054]"
              >
                Monthly GPS load (₱)
              </label>
              <input
                id="loan-gps"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 300"
                value={monthlyGpsLoad}
                onChange={(e) => {
                  setMonthlyGpsLoad(e.target.value);
                  setError('');
                }}
                className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>
          </div>

          {/* Live Monthly Fixed Summary */}
          <div className="flex items-center justify-between rounded-xl border border-[#f0d0b9] bg-[#fff8f3] px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[#8c3b12]">
                Total fixed monthly deduction
              </div>
              <div className="text-[11px] text-[#8c5a3c]">
                Auto-deducted from this unit’s income each active month
              </div>
            </div>
            <div className="tabular-nums text-lg font-bold text-[#a3370c]">
              {formatPHP(totalFixedMonthly)}
              <span className="text-xs font-medium text-[#8c5a3c]"> / mo</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-[#edf0f3] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#a93411]"
            >
              Save monthly plan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
