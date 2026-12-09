DiamanteOCR — Instalación en Google Chrome
========================================

1. Descomprime este archivo ZIP en una carpeta permanente de tu computadora.
2. Abre Google Chrome y ve a: chrome://extensions/
3. Activa "Modo de desarrollador" (esquina superior derecha).
4. Haz clic en "Cargar descomprimida" y selecciona la carpeta extraída.
5. Fija la extensión DiamanteOCR en tu barra de Chrome, abre la pestaña "API Key", elige el motor OCR (Google Gemini o Mistral OCR) y pega tu clave.
6. Flujo recomendado en tu página de recopilación (beisbolysoftbol.com):
   - Sube el PDF o las imágenes en la extensión y pulsa "Procesar OCR en Segundo Plano".
   - Aunque cierres el popup para ir buscando y seleccionando tus jugadores en la página web, el OCR sigue corriendo en background.js y mostrará "OK" verde en el icono al terminar.
   - Una vez que tengas los jugadores seleccionados en la página, abre la extensión y pulsa "Rellenar Ofensiva y Picheo". La extensión llenará automáticamente Ofensiva y Picheo (incluyendo casillas JI, JR, G, P, S) omitiendo la zona Defensiva.

Generar tu API Key de Mistral (La Plateforme / Studio)
------------------------------------------------------
1. Entra en https://console.mistral.ai con tu cuenta (o crea una; el plan Experiment es gratuito).
2. Ve a "API Keys" y pulsa "Create new key". Copia la clave de inmediato: no se vuelve a mostrar.
3. Pégala en la pestaña "API Key" de la extensión (motor "Mistral OCR") y guarda.
   Nota: si la clave quedó caducada o revocada, la API responde 401 "Invalid API Key";
   genera una nueva y pégala de nuevo.

Ejemplo de Chat Completion con el SDK oficial (main.py)
-------------------------------------------------------
1. Instala el SDK y define la clave en la terminal:
   pip install mistralai
   export MISTRAL_API_KEY="tu_clave_aqui"      (Windows PowerShell: $env:MISTRAL_API_KEY="tu_clave_aqui")
2. Ejecuta desde esta carpeta del proyecto:
   python3 main.py

