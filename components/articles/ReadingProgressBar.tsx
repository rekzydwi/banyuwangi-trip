"use client";

import { useEffect, useState } from "react";

export function ReadingProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const docElement = document.documentElement;
          const body = document.body;
          const scrollTop = window.scrollY || docElement.scrollTop || body.scrollTop;
          const scrollHeight =
            (docElement.scrollHeight || body.scrollHeight) - window.innerHeight;

          if (scrollHeight > 0) {
            const currentProgress = Math.min(
              100,
              Math.max(0, (scrollTop / scrollHeight) * 100)
            );
            setProgress(currentProgress);
          } else {
            setProgress(0);
          }

          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  if (progress <= 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-1 z-[60] bg-transparent pointer-events-none"
    >
      <div
        className="h-full bg-gradient-to-r from-sky-400 via-teal-400 to-sky-600 transition-all duration-75 ease-out shadow-xs"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

