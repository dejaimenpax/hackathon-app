import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api } from "../api";
import type { Attendee } from "../lib/types";
import { demoHelpers, Glyph, Sheet } from "./ui";
import { NoteForm } from "./Note";

const first = (n: string) => n.split(" ")[0];

/** Mi código de 4 cifras y su QR, para que la otra persona confirme el encuentro. */
export function MyCode({ code, me }: { code: string; me: Attendee }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!me.meetCode) return;
    QRCode.toString(`${location.origin}/#/e/${code}/encuentro/${me.id}/${me.meetCode}`, { type: "svg", margin: 0, color: { dark: "#111111", light: "#ffffff" } })
      .then(setSvg).catch(() => setSvg(""));
  }, [code, me.id, me.meetCode]);
  if (!me.meetCode) return null;
  return (
    <div className="mycode">
      <div>
        <div className="row-sub">Tu código para confirmar encuentros</div>
        <div className="pin">{me.meetCode}</div>
        <div className="row-sub">Enséñaselo a quien saludes, o que escanee el QR.</div>
      </div>
      {svg && <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Código QR" />}
    </div>
  );
}

export function MeetSheet({ code, me, a, onClose, onDone }: { code: string; me: Attendee; a: Attendee; onClose: () => void; onDone: () => void }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const name = first(a.name);
  const [hint, setHint] = useState<string | null>(null);

  // Ayuda para presentar: en la demo no tenemos el móvil de la otra persona.
  useEffect(() => {
    if (demoHelpers() && a.seed) fetch(`/api/demo/pin/${a.id}`).then((r) => r.json()).then((x) => setHint(x.meetCode ?? null)).catch(() => {});
  }, [code, a.id, a.seed]);

  async function confirm(p = pin) {
    if (p.length !== 4) return;
    setBusy(true);
    setErr(null);
    try {
      await api.meet(code, me.id, a.id, p);
      setOk(true); // y a continuación, "¿De qué habéis hablado?"
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={ok ? onDone : onClose}>
      <div style={{ padding: "18px 24px 0" }}>
        {ok ? (
          <>
            <div className="meet-ok pop">
              <div className="ok-mark small"><Glyph name="check" size={18} stroke={2.2} /></div>
              <div>
                <div className="meet-ok-title">Os habéis visto</div>
                <div className="row-sub">10 puntos para ti y 10 para {name}. Cuenta como encuentro confirmado.</div>
              </div>
            </div>
            <NoteForm code={code} me={me} other={a} onDone={onDone} />
          </>
        ) : (
          <>
            <div className="sheet-name" style={{ fontSize: 26, marginTop: 8 }}>¿Ya has saludado a {name}?</div>
            <p className="subtitle" style={{ margin: "10px 0 18px" }}>Pídele el código de 4 cifras que tiene en su perfil de Coincide.</p>
            <input className="pin-input" inputMode="numeric" autoComplete="one-time-code" maxLength={4} autoFocus aria-label={`Código de ${name}`}
              value={pin} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); setPin(v); setErr(null); if (v.length === 4) confirm(v); }} placeholder="0000" />
            {err && <p className="speech-err" style={{ marginTop: 10 }}>{err}</p>}
            {hint && <p className="section-footer" style={{ margin: "10px 0 0" }}>Demo: el código de {name} es {hint}.</p>}
            <div style={{ marginTop: 18 }}><button className="btn" disabled={pin.length !== 4 || busy} onClick={() => confirm()}>{busy ? <span className="spinner" /> : "Confirmar encuentro"}</button></div>
          </>
        )}
        {!ok && <MyCode code={code} me={me} />}
      </div>
    </Sheet>
  );
}
