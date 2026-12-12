"""Presidio en local, en español y sin Docker.

Expone la misma API que la imagen oficial del analizador (POST /analyze, GET /health), así que el servidor de
Coincide funciona igual con este script o con el contenedor. Usa solo la librería estándar para el HTTP.

Instalación (una vez, mejor en un entorno virtual):
    pip install presidio-analyzer
    pip install https://github.com/explosion/spacy-models/releases/download/es_core_news_md-3.8.0/es_core_news_md-3.8.0-py3-none-any.whl

Uso:
    python scripts/presidio_server.py            # escucha en 127.0.0.1:5002
    python scripts/presidio_server.py 5010       # otro puerto
y en .env: PRESIDIO_URL=http://127.0.0.1:5002
"""

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

from presidio_analyzer import AnalyzerEngine, RecognizerRegistry
from presidio_analyzer.nlp_engine import NlpEngineProvider
from presidio_analyzer.predefined_recognizers import (
    CreditCardRecognizer,
    CryptoRecognizer,
    EmailRecognizer,
    EsNieRecognizer,
    EsNifRecognizer,
    IbanRecognizer,
    IpRecognizer,
    PhoneRecognizer,
    SpacyRecognizer,
    UrlRecognizer,
)

LANG = "es"
MODEL = "es_core_news_md"
# Prefijos que más vemos en eventos en España; el resto de números con +XX los cubren las reglas de Coincide.
REGIONS = ("ES", "PT", "FR", "IT", "DE", "GB", "IE", "NL", "US", "MX", "AR", "CO", "CL")


def build_analyzer() -> AnalyzerEngine:
    nlp_engine = NlpEngineProvider(
        nlp_configuration={
            "nlp_engine_name": "spacy",
            "models": [{"lang_code": LANG, "model_name": MODEL}],
            "ner_model_configuration": {
                "model_to_presidio_entity_mapping": {"PER": "PERSON", "LOC": "LOCATION"},
                "labels_to_ignore": ["MISC", "ORG"],
            },
        }
    ).create_engine()

    # Los reconocedores de Presidio vienen en inglés; aquí los registramos para español, con contexto en español.
    registry = RecognizerRegistry(supported_languages=[LANG])
    for recognizer in (
        EmailRecognizer(supported_language=LANG, context=["correo", "email", "mail", "escríbeme"]),
        PhoneRecognizer(supported_language=LANG, supported_regions=REGIONS,
                        context=["teléfono", "móvil", "llámame", "whatsapp", "número"]),
        IbanRecognizer(supported_language=LANG, context=["iban", "cuenta", "banco", "transferencia"]),
        CreditCardRecognizer(supported_language=LANG, context=["tarjeta", "visa", "mastercard", "crédito", "débito"]),
        IpRecognizer(supported_language=LANG, context=["ip"]),
        CryptoRecognizer(supported_language=LANG, context=["bitcoin", "cartera", "wallet"]),
        UrlRecognizer(supported_language=LANG),
        EsNifRecognizer(),
        EsNieRecognizer(),
        SpacyRecognizer(supported_language=LANG, supported_entities=["PERSON", "LOCATION"]),
    ):
        registry.add_recognizer(recognizer)

    return AnalyzerEngine(registry=registry, nlp_engine=nlp_engine, supported_languages=[LANG])


ANALYZER = build_analyzer()


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body) -> None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._send(200, "Presidio Analyzer service is up")
        elif self.path == "/supportedentities":
            self._send(200, ANALYZER.get_supported_entities(language=LANG))
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self) -> None:
        if self.path != "/analyze":
            return self._send(404, {"error": "not found"})
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
            results = ANALYZER.analyze(
                text=req["text"],
                language=req.get("language", LANG),
                entities=req.get("entities") or None,
                score_threshold=req.get("score_threshold", 0),
            )
            self._send(200, [
                {"entity_type": r.entity_type, "start": r.start, "end": r.end, "score": round(r.score, 3)}
                for r in results
            ])
        except Exception as e:  # noqa: BLE001 - la API devuelve el error y sigue viva
            self._send(400, {"error": str(e)})

    def log_message(self, *_args) -> None:
        # Nunca se registra el texto analizado: puede llevar justo los datos que queremos proteger.
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5002
    print(f"Presidio ({LANG}, {MODEL}) en http://127.0.0.1:{port}")
    HTTPServer(("127.0.0.1", port), Handler).serve_forever()
