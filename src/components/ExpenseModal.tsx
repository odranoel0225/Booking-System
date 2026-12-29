import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import { EXPENSE_CATEGORY_OPTIONS } from '../constants';
import type { ExpenseCategory, Vehicle, VehicleExpense } from '../types';
import { getManilaNowInput, getManilaTodayDate } from '../utils';

interface ExpenseModalProps {
  expense?: VehicleExpense;
  preselectedVehicleId?: string;
  preselectedCategory?: ExpenseCategory;
  ownedVehicles: Vehicle[];
  hideFleetWideOption?: boolean;
  unitLabel?: string;
  onSave: (expense: VehicleExpense) => void;
  onDelete?: (expenseId: string) => void;
  onClose: () => void;
}

export function ExpenseModal({
  expense,
  preselectedVehicleId,
  preselectedCategory,
  ownedVehicles,
  hideFleetWideOption = false,
  unitLabel = 'Owned unit',
  onSave,
  onDelete,
  onClose,
}: ExpenseModalProps) {
  const isEditing = Boolean(expense);

  const defaultVehicleId =
    expense?.vehicleId ||
    preselectedVehicleId ||
    (ownedVehicles.length > 0 ? ownedVehicles[0].id : 'fleet');

  const [vehicleId, setVehicleId] = useState<string>(defaultVehicleId);
  const [category, setCategory] = useState<ExpenseCategory>(
    expense?.category || preselectedCategory || 'maintenance'
  );
  const [date, setDate] = useState<string>(expense?.date || getManilaTodayDate());
  const [amount, setAmount] = useState<string>(
    expense && expense.amount > 0 ? String(expense.amount) : ''
  );
  const [title, setTitle] = useState<string>(expense?.title || '');
  const [vendor, setVendor] = useState<string>(expense?.vendor || '');
  const [odometerKm, setOdometerKm] = useState<string>(
    expense?.odometerKm !== undefined ? String(expense.odometerKm) : ''
  );
  const [notes, setNotes] = useState<string>(expense?.notes || '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedCatMeta =
    EXPENSE_CATEGORY_OPTIONS.find((c) => c.key === category) ||
    EXPENSE_CATEGORY_OPTIONS[0];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid expense amount greater than ₱0.');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a short description or title for this expense.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please pick a valid expense date.');
      return;
    }

    const parsedOdo = odometerKm.trim() === '' ? undefined : Number(odometerKm);
    if (
      parsedOdo !== undefined &&
      (!Number.isFinite(parsedOdo) || parsedOdo < 0)
    ) {
      setError('Odometer reading must be a valid non-negative number.');
      return;
    }

    const record: VehicleExpense = {
      id:
        expense?.id ||
        `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      vehicleId: vehicleId || 'fleet',
      category,
      date,
      amount: Math.round(numericAmount * 100) / 100,
      title: cleanTitle,
      notes: notes.trim(),
      createdAt: expense?.createdAt || getManilaNowInput(),
    };
    if (vendor.trim()) record.vendor = vendor.trim();
    if (parsedOdo !== undefined) record.odometerKm = Math.round(parsedOdo);

    onSave(record);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181412]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-[#e9e1da] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#edf0f3] px-5 py-4">
          <div>
            <h2
              id="expense-modal-title"
              className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              {hideFleetWideOption
                ? isEditing
                  ? 'Edit unit expense'
                  : 'Log unit expense'
                : isEditing
                ? 'Edit owned expense'
                : 'Log owned unit expense'}
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Record maintenance, GPS tracker data load, insurance, or repair costs.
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

          {/* Owned Vehicle */}
          <div>
            <label
              htmlFor="exp-vehicle"
              className="mb-1.5 block text-xs font-semibold text-[#344054]"
            >
              {unitLabel}
            </label>
            <select
              id="exp-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
            >
              {ownedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.plate ? `(${v.plate})` : ''}
                </option>
              ))}
              {!hideFleetWideOption && (
                <option value="fleet">General / Fleet-wide (Owned)</option>
              )}
            </select>
          </div>

          {/* Category */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#344054]">
              Expense category
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {EXPENSE_CATEGORY_OPTIONS.map((opt) => {
                const active = category === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setCategory(opt.key)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? 'border-[#c3430c] bg-[#fff4ec] text-[#a3370c]'
                        : 'border-[#e4e7ec] bg-white text-[#4b5563] hover:bg-[#f8f9fb]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Amount */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="exp-date"
                className="mb-1.5 block text-xs font-semibold text-[#344054]"
              >
                Date (PHT)
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>

            <div>
              <label
                htmlFor="exp-amount"
                className="mb-1.5 block text-xs font-semibold text-[#344054]"
              >
                Amount (₱)
              </label>
              <input
                id="exp-amount"
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="e.g. 2500"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
                className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>
          </div>

          {/* Title / Description */}
          <div>
            <label
              htmlFor="exp-title"
              className="mb-1.5 block text-xs font-semibold text-[#344054]"
            >
              Description / item
            </label>
            <input
              id="exp-title"
              type="text"
              maxLength={160}
              required
              placeholder={selectedCatMeta.placeholder}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError('');
              }}
              className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
            />
          </div>

          {/* Vendor & Odometer */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="exp-vendor"
                className="mb-1.5 block text-xs font-semibold text-[#344054]"
              >
                Shop / provider <span className="font-normal text-[#87909d]">(optional)</span>
              </label>
              <input
                id="exp-vendor"
                type="text"
                maxLength={120}
                placeholder={
                  category === 'gps_load'
                    ? 'e.g. Smart / Globe / DITO'
                    : 'e.g. Toyota Lucena / Shell'
                }
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>

            <div>
              <label
                htmlFor="exp-odometer"
                className="mb-1.5 block text-xs font-semibold text-[#344054]"
              >
                Odometer km <span className="font-normal text-[#87909d]">(optional)</span>
              </label>
              <input
                id="exp-odometer"
                type="number"
                min="0"
                step="1"
                placeholder="e.g. 42500"
                value={odometerKm}
                onChange={(e) => setOdometerKm(e.target.value)}
                className="tabular-nums h-[40px] w-full rounded-lg border border-[#d9dde5] bg-white px-3 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="exp-notes"
              className="mb-1.5 block text-xs font-semibold text-[#344054]"
            >
              Notes <span className="font-normal text-[#87909d]">(optional)</span>
            </label>
            <textarea
              id="exp-notes"
              rows={2}
              maxLength={1000}
              placeholder="Receipt number, parts replaced, or SIM card reference…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#d9dde5] bg-white px-3 py-2 text-sm text-[#262321] outline-none focus:border-[#c3430c]"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f3] pt-4">
            {isEditing && onDelete && expense ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDelete(expense.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#b42336] px-3 text-xs font-semibold text-white hover:bg-[#911b2a]"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-[#d9dde5] px-2.5 text-xs font-semibold text-[#4b5563]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#b42336] transition hover:bg-[#fff5f6]"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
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
                {isEditing ? 'Save changes' : 'Save expense'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
