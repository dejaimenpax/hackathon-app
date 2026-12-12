import { EventScreen } from "@/features/event/EventScreen";
import { Landing } from "@/features/landing/Landing";
import { LumaEvent } from "@/features/luma/LumaEvent";
import { LumaHost } from "@/features/luma/LumaHost";
import { useRoute } from "./router";

export function App() {
  const route = useRoute();
  switch (route.name) {
    case "luma-event": return <LumaEvent />;
    case "luma-host": return <LumaHost />;
    case "event": return <div className="app"><EventScreen code={route.code} person={route.person} /></div>;
    default: return <div className="app"><Landing /></div>;
  }
}
