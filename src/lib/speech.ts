import { useCallback, useEffect, useRef, useState } from "react";

// Dictado con la Web Speech API del navegador. La API de Claude no recibe audio:
// se transcribe aquí y se envía el texto. Si no hay soporte o falla, se escribe.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = any;
const SR: (new () => Rec) | undefined =
  typeof window === "undefined" ? undefined : (window as Rec).SpeechRecognition ?? (window as Rec).webkitSpeechRecognition;

const ERRORS: Record<string, string> = {
  "not-allowed": "No hay permiso para el micrófono. Escribe tu respuesta.",
  "service-not-allowed": "El dictado no está disponible aquí. Escribe tu respuesta.",
  "no-speech": "No te he oído. Prueba otra vez o escribe.",
  "audio-capture": "No encuentro un micrófono. Escribe tu respuesta.",
  network: "El dictado necesita conexión. Escribe tu respuesta.",
};

export function useSpeech(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec>(null);
  const finalText = useRef("");
  const cb = useRef(onText);
  cb.current = onText;

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    if (!SR) { setError("Tu navegador no permite dictar. Escribe tu respuesta."); return; }
    setError(null);
    finalText.current = "";
    setInterim("");
    try {
      const r = new SR();
      r.lang = "es-ES";
      r.interimResults = true;
      r.continuous = true;
      r.onresult = (e: Rec) => {
        let fin = "", mid = "";
        for (let i = 0; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) fin += t; else mid += t;
        }
        // Si se para antes de que llegue el resultado final, nos quedamos con lo último que oímos.
        finalText.current = (fin + " " + mid).trim();
        setInterim(finalText.current);
      };
      r.onerror = (e: Rec) => { if (e.error !== "aborted") setError(ERRORS[e.error] ?? "El dictado ha fallado. Escribe tu respuesta."); };
      r.onend = () => {
        setListening(false);
        const t = (finalText.current || "").trim();
        setInterim("");
        if (t) cb.current(t);
      };
      rec.current = r;
      r.start();
      setListening(true);
    } catch {
      setListening(false);
      setError("El dictado ha fallado. Escribe tu respuesta.");
    }
  }, []);

  useEffect(() => () => rec.current?.abort?.(), []);
  return { supported: !!SR, listening, interim, error, start, stop };
}
