import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "./styles.css";
import { Landing } from "./screens/Landing";
import { EventScreen } from "./screens/EventScreen";
import { LumaEvent, LumaHost } from "./screens/LumaMock";
import { LumaOnboarding } from "./screens/LumaOnboarding";

// Router mínimo por hash: #/  ·  #/e/:code  ·  #/luma  ·  #/luma/organizador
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
  if (route === "/luma") return <LumaEvent />;
  if (route === "/luma/onboarding") return <LumaOnboarding />;
  if (route === "/luma/organizador") return <LumaHost />;
  const m = route.match(/^\/e\/([\w-]+)(?:\/([\w-]+))?/);
  return <div className="app">{m ? <EventScreen code={m[1]} person={m[2]} /> : <Landing />}</div>;
}

createRoot(document.getElementById("root")!).render(<App />);
