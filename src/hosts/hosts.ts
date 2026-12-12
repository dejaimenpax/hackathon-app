// Cada plataforma pone su página y su estilo; los datos salen siempre de la misma API de Coincide.
export type HostId = "luma" | "eventbrite" | "meetup";
export interface Host {
  id: HostId;
  name: string;
  tabs: string[]; // pestañas del panel del organizador
  shares: string; // qué recibe Coincide de la plataforma
  message: string; // dónde va el enlace de Coincide
}

export const HOSTS: Record<HostId, Host> = {
  luma: {
    id: "luma", name: "Luma",
    tabs: ["Resumen", "Invitados", "Coincide", "Inscripción", "Mensajes", "Estadísticas"],
    shares: "Tu nombre, tu foto y que vienes.",
    message: "Enlace en el correo de confirmación",
  },
  eventbrite: {
    id: "eventbrite", name: "Eventbrite",
    tabs: ["Panel", "Pedidos", "Coincide", "Asistentes", "Marketing"],
    shares: "Tu nombre, tu correo y que tienes entrada para este evento.",
    message: "Enlace en la confirmación del pedido",
  },
  meetup: {
    id: "meetup", name: "Meetup",
    tabs: ["Evento", "Asistentes", "Coincide", "Mensajes"],
    shares: "Tu nombre y que vas a este evento.",
    message: "Enlace en el mensaje a los asistentes",
  },
};
export const HOST_IDS = Object.keys(HOSTS) as HostId[];
export const isHost = (s: string | null | undefined): s is HostId => !!s && s in HOSTS;

// El mismo evento de demo en las tres plataformas.
export const CODE = "nova-claude";
export const TITLE = "Claude Community × Nova Hackathon — Reinventing Networking";
export const COVER = "https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,background=white,quality=75,width=400,height=400/uploads/om/d1e0c386-8918-42c6-8a78-e70ee73f9ddf.png";
