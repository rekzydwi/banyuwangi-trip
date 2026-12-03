"use client";

import { useState } from "react";
import Image from "next/image";

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80";

interface ArticleCoverImageProps {
  src: string;
  alt: string;
  priority?: boolean;
}

export function ArticleCoverImage({ src, alt, priority = false }: ArticleCoverImageProps) {
  const initial = src?.trim() ? src : FALLBACK_COVER;
  const [imgSrc, setImgSrc] = useState<string>(initial);

  return (
    <div className="relative aspect-[16/9] w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-md mb-8 bg-slate-100 border border-slate-200/60">
      <Image
        src={imgSrc}
        alt={alt || "Cover artikel Banyuwangi Trip"}
        fill
        priority={priority}
        sizes="(max-width: 896px) 100vw, 896px"
        className="object-cover"
        onError={() => setImgSrc(FALLBACK_COVER)}
      />
    </div>
  );
}

