import { useEffect, useRef, useState } from "react";

export function saoPauloToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

/** Current São Paulo date, refreshed when the app returns to the foreground. */
export function useSaoPauloToday(): string {
  const [today, setToday] = useState(saoPauloToday);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") setToday(saoPauloToday()); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return today;
}

/** Calls onRollover(oldToday, newToday) once each time the calendar day changes. */
export function useDayRollover(today: string, onRollover: (oldToday: string, newToday: string) => void) {
  const previous = useRef(today);
  useEffect(() => {
    if (previous.current === today) return;
    const old = previous.current;
    previous.current = today;
    onRollover(old, today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
}