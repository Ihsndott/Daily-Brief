"use client";

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faNewspaper } from "@fortawesome/free-solid-svg-icons";
import { validImage } from "@/lib/article-fields";

export default function NewsImage({ src, alt = "", className, imageClassName = "", eager = false }) {
  const [failed, setFailed] = useState(null);
  const showImage = Boolean(src && validImage(src) && failed !== src);
  return <div className={`relative overflow-hidden bg-[#DCE6F1] ${className}`}>
    {showImage ? <img
      src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer"
      className={`absolute inset-0 h-full w-full object-cover ${imageClassName}`}
      ref={image => {
        // The browser may finish a failed image request before React hydrates.
        if (image?.complete && image.naturalWidth === 0) setFailed(src);
      }}
      onError={() => setFailed(src)}
    /> : <div data-image-fallback className="absolute inset-0 grid place-items-center text-[#536782]" aria-hidden="true">
      <FontAwesomeIcon icon={faNewspaper} className="text-2xl opacity-70" />
    </div>}
  </div>;
}
