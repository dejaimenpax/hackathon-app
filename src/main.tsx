import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "./fonts.css";
import "./styles.css";
import { Landing } from "./screens/Landing";
import { EventScreen } from "./screens/EventScreen";
import { LumaEvent, LumaHost } from "./screens/LumaMock";
import { DemoHub } from "./screens/DemoHub";

// Router mínimo por hash: #/  ·  #/demo  ·  #/e/:code[/:persona | /encuentro/:persona/:código]  ·  #/luma  ·  #/luma/organizador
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
  if (route === "/luma/organizador") return <LumaHost />;
  if (route === "/demo") return <DemoHub />;
  const meet = route.match(/^\/e\/([\w-]+)\/encuentro\/([\w-]+)\/(\d{4})/);
  if (meet) return <div className="app"><EventScreen key={route} code={meet[1]} person={meet[2]} meetPin={meet[3]} /></div>;
  const m = route.match(/^\/e\/([\w-]+)(?:\/([\w-]+))?/);
  return <div className="app">{m ? <EventScreen key={route} code={m[1]} person={m[2]} /> : <Landing />}</div>;
}

createRoot(document.getElementById("root")!).render(<App />);
