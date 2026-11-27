"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleFavorite } from "@/app/actions/user";

export default function FavoriteButton({
  campaignId,
  initial,
  loggedIn,
  large,
}: {
  campaignId: number;
  initial: boolean;
  loggedIn: boolean;
  large?: boolean;
}) {
  const [fav, setFav] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={fav ? "Убрать из избранного" : "В избранное"}
      aria-pressed={fav}
      disabled={pending}
      onClick={() => {
        if (!loggedIn) {
          router.push("/login?next=/favorites");
          return;
        }
        setFav(!fav);
        start(async () => {
          await toggleFavorite(campaignId);
        });
      }}
      className={`grid place-items-center rounded-full bg-white/95 text-ink transition hover:bg-white ${large ? "h-12 w-12 border border-line" : "h-9 w-9"}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill={fav ? "#73765d" : "none"} stroke={fav ? "#73765d" : "currentColor"} strokeWidth="1.8">
        <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.3 3 5 6.3 5c2 0 3.6 1.1 5.7 3.3C14.100 6.100 15.700 5 17.700 5 21 5 23 8.300 21.500 11.800 19.500 16.400 12 21 12 21z" />
      </svg>
    </button>
  );
}
