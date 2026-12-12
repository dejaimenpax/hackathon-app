// API pública de las maquetas de plataformas (Coincide headless). App y main solo importan de aquí.
import type { ComponentType } from "react";
import { EventbriteEvent } from "./EventbriteEvent";
import type { HostId } from "./hosts";
import { LumaEvent } from "./LumaEvent";
import { MeetupEvent } from "./MeetupEvent";

export { HOSTS, HOST_IDS, isHost, type Host, type HostId } from "./hosts";
export { Organizer } from "./Organizer";
export { Onboarding as HostOnboarding } from "./Onboarding";

/** Página del evento de cada plataforma. Para añadir una: su entrada en hosts.ts y su página aquí. */
export const EVENT_PAGE: Record<HostId, ComponentType> = { luma: LumaEvent, eventbrite: EventbriteEvent, meetup: MeetupEvent };
