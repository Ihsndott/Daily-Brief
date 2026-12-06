"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const pixelsPerSecond = 40;

export default function BreakingNewsTrack({ headlines }) {
  const viewport = useRef(null);
  const original = useRef(null);
  const [loop, setLoop] = useState(null);

  useEffect(() => {
    const viewportElement = viewport.current;
    const originalElement = original.current;
    if (!viewportElement || !originalElement) return;
    const observer = new ResizeObserver(() => {
      if (!viewportElement.isConnected || !originalElement.isConnected) return;
      const width = originalElement.getBoundingClientRect().width;
      if (!width) return;
      const repeats = Math.max(1, Math.ceil(viewportElement.clientWidth / width));
      const duration = width * repeats / pixelsPerSecond;
      setLoop(previous => previous?.repeats === repeats && previous.duration === duration ? previous : { repeats, duration });
    });
    observer.observe(viewportElement);
    observer.observe(originalElement);
    return () => observer.disconnect();
  }, []);

  function sequence(copy) {
    return <div ref={copy ? undefined : original} aria-hidden={copy || undefined}
      className={`breaking-news-sequence flex shrink-0 ${copy ? "breaking-news-copy" : ""}`}>
      {headlines.map((article, index) => <div key={article.id} className="flex items-center">
        <Link href={article.href} prefetch={false} tabIndex={copy ? -1 : undefined}
          className="whitespace-nowrap px-1 py-2 hover:text-[#E51C2A] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#071B3B] sm:px-2">{article.title}</Link>
        <span className={`px-2 text-[#E51C2A] sm:px-4 ${index === headlines.length - 1 ? "breaking-news-seam" : ""}`} aria-hidden="true">|</span>
      </div>)}
    </div>;
  }

  const copies = Array.from({ length: (loop?.repeats ?? 1) - 1 }, (_, index) => <div key={index} className="contents">{sequence(true)}</div>);

  return <div ref={viewport} className="breaking-news-viewport min-w-0 flex-1">
    <div className="breaking-news-track flex w-max items-center text-xs font-semibold text-[#536782] sm:text-sm"
      data-loop={loop ? "ready" : undefined} style={loop ? { "--ticker-duration": `${loop.duration}s` } : undefined}>
      <div className="flex shrink-0">{sequence(false)}{copies}</div>
      {loop && <div className="breaking-news-copy breaking-news-repeat flex shrink-0" aria-hidden="true">
        {sequence(true)}{copies}
      </div>}
    </div>
  </div>;
}
