import { EventScreen } from "@/features/event/EventScreen";
import { PlanScreen } from "@/features/focus";
import { EVENT_PAGE, HOSTS, HostOnboarding, Organizer } from "@/features/hosts";
import { Landing } from "@/features/landing/Landing";
import { PrintTags, ScreenWall, ZoneScreen } from "@/features/zones";
import { PiiNotice } from "./PiiNotice";
import { useRoute } from "./router";

export function App() {
  return <><Screen /><PiiNotice /></>;
}

function Screen() {
  const route = useRoute();
  switch (route.name) {
    case "host": {
      const host = HOSTS[route.host];
      if (route.view === "onboarding") return <HostOnboarding key={host.id} host={host} />;
      if (route.view === "organizador") return <Organizer key={host.id} host={host} />;
      const Page = EVENT_PAGE[host.id];
      return <Page />;
    }
    case "zone": return <div className="app"><ZoneScreen key={route.zone} code={route.code} zoneId={route.zone} /></div>;
    case "screen": return <ScreenWall code={route.code} />;
    case "tags": return <PrintTags code={route.code} />;
    case "plan": return <div className="app"><PlanScreen code={route.code} /></div>;
    case "event": return <div className="app"><EventScreen code={route.code} person={route.person} /></div>;
    default: return <div className="app"><Landing /></div>;
  }
}
