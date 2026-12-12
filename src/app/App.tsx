import { EventScreen } from "@/features/event/EventScreen";
import { EVENT_PAGE, HOSTS, HostOnboarding, Organizer } from "@/features/hosts";
import { Landing } from "@/features/landing/Landing";
import { useRoute } from "./router";

export function App() {
  const route = useRoute();
  switch (route.name) {
    case "host": {
      const host = HOSTS[route.host];
      if (route.view === "onboarding") return <HostOnboarding key={host.id} host={host} />;
      if (route.view === "organizador") return <Organizer key={host.id} host={host} />;
      const Page = EVENT_PAGE[host.id];
      return <Page />;
    }
    case "event": return <div className="app"><EventScreen code={route.code} person={route.person} /></div>;
    default: return <div className="app"><Landing /></div>;
  }
}
