import os
import sys

from mistralai import Mistral


def main() -> None:
    api_key = os.environ.get("MISTRAL_API_KEY")
    if not api_key:
        sys.exit("Error: define MISTRAL_API_KEY en el entorno antes de ejecutar (export MISTRAL_API_KEY=...)")

    client = Mistral(api_key=api_key)

    response = client.chat.complete(
        model="mistral-small-latest",
        messages=[
            {"role": "system", "content": "Eres un asistente conciso que responde en español."},
            {"role": "user", "content": "Di OK si la conexión con la API de Mistral funciona."},
        ],
    )

    print(response.choices[0].message.content)


if __name__ == "__main__":
    main()
