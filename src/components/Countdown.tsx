"use client";

import { useEffect, useState } from "react";
import { formatRemaining } from "@/lib/format";

/** Таймер считается от серверного времени (serverNow), а не от часов устройства. */
export default function Countdown({ endsAt, serverNow }: { endsAt: string; serverNow: string }) {
  const [text, setText] = useState(() => formatRemaining(new Date(endsAt).getTime() - new Date(serverNow).getTime()));
  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setText(formatRemaining(new Date(endsAt).getTime() - (Date.now() + offset)));
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [endsAt, serverNow]);
  return <span>{text}</span>;
}
