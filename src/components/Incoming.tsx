import { useEffect, useRef, useState } from "react";
import { api, local } from "../api";
import type { Finding } from "../lib/types";
import { useFind } from "./Find";
import { Avatar, Logo } from "./ui";

/** Alguien te busca: ocupa toda la pantalla, como una llamada. Con Escape se aparta y el aviso pequeño sigue en la sala. */
export function Incoming({ code, meId, list, onList, onAccept }: {
  code: string; meId: string; list: Finding[]; onList: (l: Finding[]) => void; onAccept: (id: string) => void;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDialogElement>(null);
  const f = list.find((x) => !x.sent && x.status === "waiting" && !hidden.includes(x.person.id));
  const id = f?.person.id;

  useEffect(() => {
    if (!id) return;
    setError("");
    if (!box.current?.open) box.current?.showModal();
    navigator.vibrate?.([60, 80, 60]);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [id]);

  if (!f || !id) return null;
  const first = f.person.name.split(" ")[0];
  const answer = async (accept: boolean) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const l = await api.findAnswer(code, meId, id, accept);
      onList(l);
      if (accept) onAccept(id);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <dialog ref={box} className="incoming" aria-labelledby="incoming-t" aria-describedby="incoming-d" onCancel={(e) => { e.preventDefault(); setHidden((h) => [...h, id]); }}>
      <div className="incoming-by"><Logo size={30} accent="#fff" /> Coincide</div>
      <div className="incoming-who">
        <div className="find-pulse"><Avatar src={f.person.photo} name={f.person.name} size={184} /></div>
        <h1 id="incoming-t">{first} te está buscando</h1>
        <p id="incoming-d">{f.common}</p>
      </div>
      <div className="incoming-act">
        {error && <p role="alert">{error}</p>}
        <button className="yes" autoFocus disabled={busy} onClick={() => answer(true)}>Aceptar y encontrarnos</button>
        <button disabled={busy} onClick={() => answer(false)}>Ahora no</button>
        <small>Si dices que no, {first} no lo sabrá.</small>
      </div>
    </dialog>
  );
}

/** Para Coincide abierto por su cuenta. Dentro de otra web lo enseña la propia página, a pantalla completa. */
export function IncomingApp({ code, skip }: { code: string; skip?: string }) {
  const meId = local.getMe(code)?.id;
  const [list, setList] = useFind(code, meId);
  if (!meId) return null;
  return <Incoming code={code} meId={meId} list={list.filter((f) => f.person.id !== skip)} onList={setList} onAccept={(id) => { location.hash = `/e/${code}/buscar/${id}`; }} />;
}
