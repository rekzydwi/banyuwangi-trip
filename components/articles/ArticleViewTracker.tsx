"use client";

import { useEffect } from "react";

interface ArticleViewTrackerProps {
  slug: string;
}

export function ArticleViewTracker({ slug }: ArticleViewTrackerProps) {
  useEffect(() => {
    if (!slug || typeof window === "undefined") return;

    const sessionKey = `tb_view_${slug}`;
    if (sessionStorage.getItem(sessionKey)) {
      return;
    }

    // Tandai di sesi browser client agar re-render React tidak memicu fetch berulang
    sessionStorage.setItem(sessionKey, "1");

    fetch(`/api/articles/${encodeURIComponent(slug)}/view`, {
      method: "POST",
    }).catch(() => {
      // Abaikan error secara silent agar pengalaman membaca artikel tidak terganggu
    });
  }, [slug]);

  return null;
}

