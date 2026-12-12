import { useEffect, useRef, useState } from "react";

// Dictado con el reconocimiento de voz del navegador (Chrome, Edge y Safari). La API de Claude
// no recibe audio, así que se transcribe aquí y a Claude le llega el texto.
interface Rec {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type Ctor = new () => Rec;
const getCtor = () => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

const ERRORS: Record<string, string> = {
  "not-allowed": "El navegador no tiene permiso para usar el micrófono. Actívalo o escribe tu respuesta.",
  "service-not-allowed": "Este navegador no permite dictar aquí. Abre la página en Chrome o Safari, o escribe tu respuesta.",
  "audio-capture": "No encuentro ningún micrófono. Conecta uno o escribe tu respuesta.",
  network: "No he podido transcribir el audio. Abre la página en Chrome o Safari, o escribe tu respuesta.",
};

export function useDictation(onDone: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const s = useRef({ rec: null as Rec | null, mode: "idle" as "idle" | "on" | "send" | "drop", done: "", live: "" });
  const cb = useRef(onDone);
  cb.current = onDone;

  useEffect(() => {
    if (!listening) return;
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [listening]);
  useEffect(() => () => { s.current.mode = "drop"; s.current.rec?.abort(); }, []);

  function start() {
    const C = getCtor();
    if (!C) { setError("Este navegador no puede transcribir audio. Abre la página en Chrome o Safari, o escribe tu respuesta."); return; }
    if (!window.isSecureContext) { setError("El micrófono solo funciona en localhost o con https. Aquí puedes escribir tu respuesta."); return; }
    const st = s.current;
    const rec = new C();
    Object.assign(st, { rec, mode: "on", done: "", live: "" });
    setText(""); setSeconds(0); setError("");
    rec.lang = "es-ES"; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e) => {
      st.live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) st.done = `${st.done} ${t}`.trim(); else st.live += t;
      }
      setText(`${st.done} ${st.live}`.trim());
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      setError(ERRORS[e.error] ?? "El micrófono ha fallado. Vuelve a intentarlo o escribe tu respuesta.");
      if (st.mode === "on") st.mode = "send"; // lo ya dictado no se pierde
    };
    rec.onend = () => {
      if (st.mode === "on") { // el navegador corta tras un silencio: seguimos hasta que la persona pare
        st.done = `${st.done} ${st.live}`.trim(); st.live = "";
        try { rec.start(); return; } catch { st.mode = "send"; }
      }
      const out = `${st.done} ${st.live}`.trim();
      const send = st.mode === "send" && out;
      st.mode = "idle"; st.rec = null;
      setListening(false); setText("");
      if (send) cb.current(out);
    };
    try { rec.start(); setListening(true); } catch { setError("No he podido abrir el micrófono. Escribe tu respuesta."); }
  }
  const finish = (mode: "send" | "drop") => { s.current.mode = mode; if (mode === "send") s.current.rec?.stop(); else s.current.rec?.abort(); };

  return { listening, text, seconds, error, start, send: () => finish("send"), cancel: () => finish("drop"), clearError: () => setError("") };
}
