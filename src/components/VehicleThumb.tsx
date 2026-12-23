import { useState } from 'react';
import { CarFront } from 'lucide-react';
import { SAMPLE_IMAGE_PATHS } from '../constants';
import type { Vehicle } from '../types';

interface VehicleThumbProps {
  vehicle: Pick<Vehicle, 'name' | 'photoDataUrl' | 'sampleImage'>;
  className?: string;
}

export function VehicleThumb({
  vehicle,
  className = 'h-[44px] w-[59px]',
}: VehicleThumbProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src =
    vehicle.photoDataUrl ||
    (vehicle.sampleImage ? SAMPLE_IMAGE_PATHS[vehicle.sampleImage]?.src : '');

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt={vehicle.name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`${className} shrink-0 rounded-lg border border-[#e3e8ee] bg-[#f4f1ed] object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} grid shrink-0 place-items-center rounded-lg border border-[#e3e8ee] bg-[#f0f2f5] text-[#6c7688]`}
    >
      <CarFront size={19} aria-hidden="true" />
    </div>
  );
}
