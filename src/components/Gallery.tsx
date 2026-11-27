"use client";

import { useState } from "react";

export default function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const list = images.length ? images : ["/images/hero-mobile.jpg"];
  return (
    <div>
      <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-beige">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={list[i]} alt={alt} className="h-full w-full object-cover" />
      </div>
      {list.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto">
          {list.map((src, idx) => (
            <button
              key={src + idx}
              type="button"
              onClick={() => setI(idx)}
              aria-label={`Фото ${idx + 1}`}
              className={`h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${idx === i ? "border-olive" : "border-transparent"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
