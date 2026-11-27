import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Discreet banner while the device is offline; pending registrations stay queued. */
export function OfflineNotice() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-md">
      <WifiOff className="h-3.5 w-3.5 text-primary" />
      Sem conexão — seus registros serão enviados quando voltar
    </div>
  );
}
