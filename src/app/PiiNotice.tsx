// Aviso breve cuando se tapa un dato personal de lo que la persona ha escrito o dictado.
import { useEffect } from "react";
import { onPiiRemoved } from "@/api/client";
import { useToast } from "@/ui/components";
import type { PiiKind } from "@shared/pii";

const LABEL: Partial<Record<PiiKind, string>> = {
  EMAIL: "correo", PHONE: "teléfono", ID_DOC: "documento", IBAN: "cuenta", CARD: "tarjeta",
  IP: "IP", ADDRESS: "dirección", SOCIAL: "redes", CRYPTO: "cartera",
};

export function PiiNotice() {
  const [toast, show] = useToast();
  useEffect(
    () => onPiiRemoved((kinds) => {
      const names = [...new Set(kinds.map((k) => LABEL[k] ?? "dato personal"))];
      show(`Quitado por privacidad: ${names.join(", ")}`);
    }),
    [show],
  );
  return toast;
}
