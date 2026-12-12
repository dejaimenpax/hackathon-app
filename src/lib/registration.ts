// Preguntas del formulario de inscripción que Coincide no usa: contacto, enlaces o trabajo.
// Lo comparten el servidor (qué se manda a Claude) y la maqueta de inscripción (qué se marca como "no se usa").
export const NOT_USED = /email|url|portfolio|rol|experiencia|equipo|talla|alergia|enteraste|nombre/i;
