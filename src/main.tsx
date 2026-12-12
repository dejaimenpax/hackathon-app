import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "./fonts.css";
import "./styles.css";
import { Landing } from "./screens/Landing";
import { EventScreen } from "./screens/EventScreen";
import { LumaEvent, LumaHost } from "./screens/LumaMock";
import { DemoHub } from "./screens/DemoHub";
import { ProfileScreen } from "./screens/Profile";
import { ChatScreen, InboxScreen } from "./screens/Messages";
import { AfterScreen } from "./screens/After";

// Router mínimo por hash: #/  ·  #/demo  ·  #/e/:code[/:persona | /perfil | /despues | /mensajes | /chat/:persona | /encuentro/:persona/:código]  ·  #/luma  ·  #/luma/organizador[/sala]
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
  if (route === "/luma/organizador/sala") return <LumaHost focus="sala" />;
  if (route === "/demo") return <DemoHub />;
  const profile = route.match(/^\/e\/([\w-]+)\/perfil$/);
  if (profile) return <div className="app"><ProfileScreen key={route} code={profile[1]} /></div>;
  const after = route.match(/^\/e\/([\w-]+)\/despues$/);
  if (after) return <div className="app"><AfterScreen key={route} code={after[1]} /></div>;
  const inbox = route.match(/^\/e\/([\w-]+)\/mensajes$/);
  if (inbox) return <div className="app"><InboxScreen key={route} code={inbox[1]} /></div>;
  const chat = route.match(/^\/e\/([\w-]+)\/chat\/([\w-]+)$/);
  if (chat) return <div className="app"><ChatScreen key={route} code={chat[1]} otherId={chat[2]} /></div>;
  const meet = route.match(/^\/e\/([\w-]+)\/encuentro\/([\w-]+)\/(\d{4})/);
  if (meet) return <div className="app"><EventScreen key={route} code={meet[1]} person={meet[2]} meetPin={meet[3]} /></div>;
  const m = route.match(/^\/e\/([\w-]+)(?:\/([\w-]+))?/);
  return <div className="app">{m ? <EventScreen key={route} code={m[1]} person={m[2]} /> : <Landing />}</div>;
}

createRoot(document.getElementById("root")!).render(<App />);
