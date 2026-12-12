import { createRoot } from "react-dom/client";
import "./styles/global.css";
import { App } from "./app/App";
import { isHost } from "./features/hosts";
import { embedHost } from "./integrations/embed";

// Embebido en una plataforma (?embed=luma), Coincide toma su tema con los bloques [data-host] de global.css.
if (isHost(embedHost)) document.documentElement.dataset.host = embedHost;

createRoot(document.getElementById("root")!).render(<App />);
