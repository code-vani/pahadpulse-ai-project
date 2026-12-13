import React, { useState } from 'react';
import { Mountain } from 'lucide-react';

export const APP_IMAGES = {
  hero: '/src/assets/images/hero_uttarakhand_himalayas_1796633121447.jpg',
  apples: '/src/assets/images/orchard_himalayan_apples_1796633121434.jpg',
  chopta: '/src/assets/images/eco_tourism_chopta_valley_1796633122741.jpg',
  cuisine: '/src/assets/images/plant_based_himalayan_cuisine_1796633122697.jpg',
  honey: '/src/assets/images/local_produce_raw_honey_spices_1796633122477.jpg',
  nainital: '/src/assets/images/nainital_lake_valley_1796633123407.jpg',
} as const;

export type AppImageKey = keyof typeof APP_IMAGES;

interface ResilientImageProps {
  imageKey: AppImageKey;
  alt: string;
  className?: string;
  titleFallback?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  imageKey,
  alt,
  className = 'w-full h-full object-cover',
  titleFallback,
}) => {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#173F35] via-[#285B48] to-[#252C29] text-[#F7F5ED] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Mountain className="w-8 h-8 text-[#C5A66A] mb-2" />
        <span className="text-sm font-medium">{titleFallback || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={APP_IMAGES[imageKey]}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
};
