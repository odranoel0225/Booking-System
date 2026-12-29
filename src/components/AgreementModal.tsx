import { useState } from 'react';
import { Pencil, Printer, Save, X } from 'lucide-react';
import type { AgreementRecord, Booking, Vehicle } from '../types';
import {
  buildAgreementFromBooking,
  formatDateTimePHT,
  formatShortDate,
  tokenizeAgreementParagraph,
} from '../utils';

interface AgreementModalProps {
  booking: Booking;
  vehicle: Vehicle | undefined;
  readOnly?: boolean;
  onSaveAgreement: (bookingId: string, agreement: AgreementRecord) => void;
  onClose: () => void;
}

export function AgreementModal({
  booking,
  vehicle,
  readOnly = false,
  onSaveAgreement,
  onClose,
}: AgreementModalProps) {
  const [agreement, setAgreement] = useState<AgreementRecord>(() =>
    buildAgreementFromBooking(booking, vehicle)
  );
  const [editing, setEditing] = useState(false);

  const handleSave = () => {
    const updated: AgreementRecord = {
      ...agreement,
      updatedAt: new Date().toISOString(),
    };
    setAgreement(updated);
    onSaveAgreement(booking.id, updated);
    setEditing(false);
  };

  const handlePrint = () => {
    window.print();
  };

  const drivingLabel =
    agreement.driving === 'provided'
      ? 'With Provided Driver'
      : agreement.driving === 'designated'
      ? 'Self-Drive (with Designated Driver)'
      : 'Self-Drive';

  return (
    <div
      className="agreement-print-root fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agreement-modal-title"
    >
      <div className="agreement-print-root flex max-h-[calc(100dvh-32px)] w-full max-w-[880px] flex-col overflow-hidden rounded-2xl bg-[#f4efe9] shadow-2xl">
        {/* Header */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dcd3] bg-white px-5 py-4">
          <div>
            <h2
              id="agreement-modal-title"
              className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              Vehicle Use Agreement
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              {booking.reference} · {agreement.customer} · Ready to print on A4 paper
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d9d1c9] bg-white px-3 text-xs font-semibold text-[#332824] hover:bg-[#faf6f2]"
              >
                <Pencil size={14} aria-hidden="true" />
                {editing ? 'Preview document' : 'Edit details'}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-3.5 text-xs font-semibold text-white hover:bg-[#a93411]"
            >
              <Printer size={14} aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close agreement"
              className="grid h-9 w-9 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="agreement-print-root flex-1 overflow-y-auto p-4 sm:p-6">
          {editing ? (
            <div className="no-print space-y-4">
              <section className="rounded-xl border border-[#e0d8d1] bg-white p-4">
                <h3 className="mb-3 text-sm font-bold text-[#211d1b]">
                  Agreement and owner
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#332824]">
                    Owner name
                    <input
                      type="text"
                      value={agreement.owner.name}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          owner: { ...agreement.owner, name: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Agreement date
                    <input
                      type="date"
                      value={agreement.documentDate}
                      onChange={(e) =>
                        setAgreement({ ...agreement, documentDate: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824] sm:col-span-2">
                    Owner address
                    <input
                      type="text"
                      value={agreement.owner.address}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          owner: { ...agreement.owner, address: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824] sm:col-span-2">
                    Owner contact
                    <input
                      type="text"
                      value={agreement.owner.contact}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          owner: { ...agreement.owner, contact: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                </div>
              </section>

              <section className="rounded-xl border border-[#e0d8d1] bg-white p-4">
                <h3 className="mb-3 text-sm font-bold text-[#211d1b]">User details</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#332824]">
                    Full name
                    <input
                      type="text"
                      value={agreement.customer}
                      onChange={(e) =>
                        setAgreement({ ...agreement, customer: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Contact number
                    <input
                      type="text"
                      value={agreement.phone}
                      onChange={(e) =>
                        setAgreement({ ...agreement, phone: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824] sm:col-span-2">
                    Address
                    <input
                      type="text"
                      value={agreement.details.user.address}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          details: {
                            ...agreement.details,
                            user: { ...agreement.details.user, address: e.target.value },
                          },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Valid ID presented
                    <input
                      type="text"
                      value={agreement.details.user.validId}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          details: {
                            ...agreement.details,
                            user: { ...agreement.details.user, validId: e.target.value },
                          },
                        })
                      }
                      placeholder="e.g. PhilSys / Passport"
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Driver’s license no.
                    <input
                      type="text"
                      value={agreement.details.user.license}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          details: {
                            ...agreement.details,
                            user: { ...agreement.details.user, license: e.target.value },
                          },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                </div>
              </section>

              <section className="rounded-xl border border-[#e0d8d1] bg-white p-4">
                <h3 className="mb-3 text-sm font-bold text-[#211d1b]">Vehicle details</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#332824]">
                    Make / Model
                    <input
                      type="text"
                      value={agreement.vehicle.name}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          vehicle: { ...agreement.vehicle, name: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Plate number
                    <input
                      type="text"
                      value={agreement.vehicle.plate}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          vehicle: { ...agreement.vehicle, plate: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Year
                    <input
                      type="text"
                      maxLength={4}
                      value={agreement.vehicle.year}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          vehicle: { ...agreement.vehicle, year: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#332824]">
                    Color
                    <input
                      type="text"
                      value={agreement.vehicle.color}
                      onChange={(e) =>
                        setAgreement({
                          ...agreement,
                          vehicle: { ...agreement.vehicle, color: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                    />
                  </label>
                </div>
              </section>

              {agreement.driving === 'designated' && (
                <section className="rounded-xl border border-[#e0d8d1] bg-white p-4">
                  <h3 className="mb-3 text-sm font-bold text-[#211d1b]">
                    Designated driver details
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#332824]">
                      Driver name
                      <input
                        type="text"
                        value={agreement.details.driver.name}
                        onChange={(e) =>
                          setAgreement({
                            ...agreement,
                            details: {
                              ...agreement.details,
                              driver: { ...agreement.details.driver, name: e.target.value },
                            },
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#332824]">
                      Driver contact
                      <input
                        type="text"
                        value={agreement.details.driver.contact}
                        onChange={(e) =>
                          setAgreement({
                            ...agreement,
                            details: {
                              ...agreement.details,
                              driver: { ...agreement.details.driver, contact: e.target.value },
                            },
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#332824]">
                      License no.
                      <input
                        type="text"
                        value={agreement.details.driver.license}
                        onChange={(e) =>
                          setAgreement({
                            ...agreement,
                            details: {
                              ...agreement.details,
                              driver: { ...agreement.details.driver, license: e.target.value },
                            },
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#332824]">
                      Expiry date
                      <input
                        type="date"
                        value={agreement.details.driver.expiry}
                        onChange={(e) =>
                          setAgreement({
                            ...agreement,
                            details: {
                              ...agreement.details,
                              driver: { ...agreement.details.driver, expiry: e.target.value },
                            },
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#cfc5bd] px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  </div>
                </section>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-[42px] rounded-lg border border-[#d9d1c9] bg-white px-4 text-sm font-semibold text-[#332824]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411]"
                >
                  <Save size={15} aria-hidden="true" />
                  Save agreement
                </button>
              </div>
            </div>
          ) : (
            <article className="agreement-paper mx-auto max-w-[780px] rounded-sm border border-[#e0d8d1] bg-white p-7 font-serif text-[13.5px] leading-[1.45] text-[#171717] shadow-sm sm:p-10">
              <div className="mb-4 border-b border-[#333] pb-3 text-center">
                <h2 className="text-[20px] font-bold tracking-wide">
                  VEHICLE USE AGREEMENT
                </h2>
                <p className="mt-1 font-sans text-xs text-[#555]">
                  RJEY Car Rental Services · {agreement.owner.place} · Ref: {booking.reference}
                </p>
              </div>

              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <section>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-[#222]">
                    BETWEEN OWNER:
                  </h3>
                  <p>
                    <strong>Name:</strong> {agreement.owner.name}
                  </p>
                  <p>
                    <strong>Address:</strong> {agreement.owner.address}
                  </p>
                  <p>
                    <strong>Contact:</strong> {agreement.owner.contact}
                  </p>
                </section>

                <section>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-[#222]">
                    AND USER:
                  </h3>
                  <p>
                    <strong>Name:</strong> {agreement.customer || '_________________________'}
                  </p>
                  <p>
                    <strong>Address:</strong>{' '}
                    {agreement.details.user.address || '_________________________'}
                  </p>
                  <p>
                    <strong>Contact:</strong> {agreement.phone || '_________________________'}
                  </p>
                  <p>
                    <strong>Valid ID:</strong>{' '}
                    {agreement.details.user.validId || '__________________'} ·{' '}
                    <strong>License:</strong>{' '}
                    {agreement.details.user.license || '__________________'}
                  </p>
                </section>

                <section>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-[#222]">
                    1. VEHICLE DETAILS
                  </h3>
                  <p>
                    <strong>Unit:</strong> {agreement.vehicle.name}
                  </p>
                  <p>
                    <strong>Plate No.:</strong> {agreement.vehicle.plate || '________'} ·{' '}
                    <strong>Year:</strong> {agreement.vehicle.year || '____'} ·{' '}
                    <strong>Color:</strong> {agreement.vehicle.color || '________'}
                  </p>
                  <p>
                    <strong>Arrangement:</strong> {drivingLabel}
                  </p>
                </section>

                <section>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-[#222]">
                    2. BORROW PERIOD
                  </h3>
                  <p>
                    <strong>Release / Pickup:</strong> {formatDateTimePHT(agreement.start)}
                  </p>
                  <p>
                    <strong>Agreed Return:</strong> {formatDateTimePHT(agreement.end)}
                  </p>
                  <p>
                    <strong>Date Executed:</strong> {formatShortDate(agreement.documentDate)}
                  </p>
                </section>
              </div>

              {agreement.driving === 'designated' && (
                <section className="mb-4 rounded border border-[#ddd] p-2.5 text-xs">
                  <h3 className="mb-1 font-bold uppercase">
                    DRIVER (If provided by the USER)
                  </h3>
                  <p>
                    <strong>Name:</strong> {agreement.details.driver.name || '______________'} ·{' '}
                    <strong>Contact:</strong>{' '}
                    {agreement.details.driver.contact || '______________'} ·{' '}
                    <strong>License:</strong>{' '}
                    {agreement.details.driver.license || '______________'}
                  </p>
                </section>
              )}

              <div className="space-y-3">
                {agreement.terms.map((term) => (
                  <section key={term.number} className="break-inside-avoid">
                    <h3 className="mb-0.5 text-[12.5px] font-bold">
                      {term.number}. {term.title}
                    </h3>
                    {term.paragraphs.map((para, idx) => (
                      <p key={idx} className="mb-1 text-[12.5px] leading-[1.4]">
                        {tokenizeAgreementParagraph(para).map((seg, sIdx) => (
                          <span
                            key={sIdx}
                            className={`${
                              seg.red ? 'agreement-highlight text-[#a32720]' : ''
                            } ${seg.bold ? 'font-bold' : ''}`}
                          >
                            {seg.text}
                          </span>
                        ))}
                      </p>
                    ))}
                  </section>
                ))}
              </div>

              <div className="mt-10 grid grid-cols-2 gap-8 text-center text-xs">
                <div>
                  <div className="mb-2 h-8 border-b border-[#333]" />
                  <h3 className="font-bold">OWNER/REPRESENTATIVE</h3>
                  <p className="mt-0.5 text-[#444]">{agreement.owner.name}</p>
                </div>
                <div>
                  <div className="mb-2 h-8 border-b border-[#333]" />
                  <h3 className="font-bold">USER / DRIVER</h3>
                  <p className="mt-0.5 text-[#444]">{agreement.customer}</p>
                </div>
              </div>

              <p className="mt-6 border-t border-[#ddd] pt-2 text-center font-sans text-[11px] text-[#555]">
                Signed on {formatShortDate(agreement.documentDate)} in {agreement.owner.place} ·
                RJEY Car Rental Services
              </p>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
