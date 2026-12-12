import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "./styles.css";
import { Landing } from "./screens/Landing";
import { EventScreen } from "./screens/EventScreen";
import { HOSTS, isHost } from "./hosts/hosts";
import { LumaEvent } from "./hosts/LumaEvent";
import { EventbriteEvent } from "./hosts/EventbriteEvent";
import { MeetupEvent } from "./hosts/MeetupEvent";
import { Organizer } from "./hosts/Organizer";
import { Onboarding } from "./hosts/Onboarding";

const EVENT_PAGE = { luma: LumaEvent, eventbrite: EventbriteEvent, meetup: MeetupEvent };

// Router mínimo por hash: #/  ·  #/e/:code  ·  #/{luma|eventbrite|meetup}[/onboarding|/organizador]
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => { setHash(location.hash); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return hash.replace(/^#/, "") || "/";
}

function App() {
  const route = useHash();
  const [, hostId, view] = route.split("/");
  if (isHost(hostId)) {
    const host = HOSTS[hostId];
    if (view === "onboarding") return <Onboarding key={hostId} host={host} />;
    if (view === "organizador") return <Organizer key={hostId} host={host} />;
    const Page = EVENT_PAGE[hostId];
    return <Page />;
  }
  const m = route.match(/^\/e\/([\w-]+)(?:\/([\w-]+))?/);
  return <div className="app">{m ? <EventScreen code={m[1]} person={m[2]} /> : <Landing />}</div>;
}

const embed = new URLSearchParams(location.search).get("embed");
if (isHost(embed)) document.documentElement.dataset.host = embed;

createRoot(document.getElementById("root")!).render(<App />);
