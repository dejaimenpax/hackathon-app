import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "./styles.css";
import { Landing } from "./screens/Landing";
import { EventScreen } from "./screens/EventScreen";
import { LumaEvent, LumaHost } from "./screens/LumaMock";
import { LumaSignup } from "./screens/LumaSignup";

// Router mínimo por hash: #/  ·  #/e/:code  ·  #/luma  ·  #/luma/organizador  ·  #/luma/inscripcion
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
  if (route === "/luma/inscripcion") return <LumaSignup />;
  const m = route.match(/^\/e\/([\w-]+)/);
  return <div className="app">{m ? <EventScreen code={m[1]} /> : <Landing />}</div>;
}

createRoot(document.getElementById("root")!).render(<App />);
