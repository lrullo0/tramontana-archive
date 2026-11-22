# Visor del Archivo Digital Tramontana

Aplicación web estática para explorar los metadatos Dublin Core de los TSV del archivo.
Sin build ni backend: HTML + JS + Papa Parse + Leaflet.

## Estructura

```
index.html, app.js, style.css
vendor/            papaparse.min.js, leaflet/
data/
  index.json       lista de ficheros que aparecen en el selector
  *.tsv            metadatos (uno por socio)
  geocache.json    coordenadas de los lugares escritos como texto
geocode.py         genera y actualiza geocache.json
```

## Arrancar

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

Hay que usar servidor HTTP, no abrir `index.html` con doble clic.

## Añadir nuevos documentos

### Caso A: añades filas a un TSV existente

1. Edita el TSV (separador tabulador, UTF-8).
2. Si alguna fila tiene la geolocalización como texto (por ejemplo `Mutriku, Gipuzkoa, Spain`) y no como `lat, lng`, actualiza la caché (ver más abajo).
3. Recarga el navegador con `Cmd+Shift+R`.

### Caso B: añades un TSV nuevo

1. Copia el fichero a `data/` con un nombre sin espacios, por ejemplo `Tramontana_Metadata_Audiolab.tsv`.
2. Regístralo en `data/index.json`:
   ```json
   [
     {"file": "Tramontana_Metadata_Binaural_Nodar_80.tsv", "label": "Binaural Nodar"},
     {"file": "Tramontana_Metadata_Audiolab.tsv", "label": "Audiolab"}
   ]
   ```
3. Actualiza la caché de geolocalización (ver más abajo) y recarga.

## Actualizar la caché de geolocalización

El mapa solo entiende coordenadas. Si la columna `Geolocation` trae un texto de lugar, `geocode.py` lo convierte una vez a coordenadas y lo guarda en `data/geocache.json`. El visor lee ese fichero y no consulta ningún servicio en tiempo real.

Formatos que **no** necesitan geocodificar (el visor los lee directamente):
- `40.7323, -8.1719`
- `name=Arxiu Municipal; east=2.1734; north=41.3851;`

### Comandos

```bash
cd ~/ruta/del/proyecto          # raíz, donde está geocode.py

# 1. Lanza el script. Solo busca los lugares que faltan en la caché
python3 geocode.py

# 2. Revisa el resultado
grep -c '"' data/geocache.json  # número aproximado de entradas
python3 - <<'EOF'
import json
c = json.load(open('data/geocache.json', encoding='utf-8'))
fallos = [k for k, v in c.items() if v is None]
print(len(c), 'lugares;', len(fallos), 'sin resolver')
for k in fallos: print('  FALLO:', k)
EOF

# 3. Comprueba en el navegador (Cmd+Shift+R, pestaña Mapa)
python3 -m http.server 8000

# 4. Guarda los cambios
git add data/ && git commit -m "data: actualiza TSV y geocache"
```

El script es reanudable: si lo interrumpes con `Ctrl+C` o falla la red, vuelve a ejecutarlo y continúa donde se quedó. Cada resultado se guarda en cuanto se obtiene.

### Cómo leer la salida

- `OK  texto -> consulta (lat, lng)`: encontrado. Mira la **consulta** que acertó. Si es muy corta (`Navarra, Spain` en lugar del pueblo), el marcador caerá en el centro de la región y conviene corregirlo a mano.
- `FALLO texto`: no se encontró. Queda como `null` en la caché y se reintenta en la siguiente ejecución.

### Corregir un lugar a mano

Edita `data/geocache.json`. El formato es:

```json
"Mutriku, Gipuzkoa (Basque Country), Spain – river Deba": [43.3066, -2.3787, "Mutriku, Gipuzkoa"]
```

El tercer valor es solo informativo. Para sacar las coordenadas exactas, haz clic derecho sobre el punto en OpenStreetMap o Google Maps. Una entrada ya presente y no nula **no se vuelve a buscar**, así que tu corrección se conserva.

### Forzar que se vuelva a buscar un lugar

Borra su entrada de `data/geocache.json` (o ponla a `null`) y ejecuta `python3 geocode.py`.

### Rehacer toda la caché

```bash
mv data/geocache.json data/geocache.json.bak
python3 geocode.py
```

Tarda aproximadamente 1 segundo por lugar. Perderás las correcciones manuales, así que consérvalas en la copia `.bak`.

## Normas de Nominatim

`geocode.py` usa Nominatim (OpenStreetMap), cuya política pide:
- Máximo 1 petición por segundo (el script espera 1,1 s).
- Un `User-Agent` identificable: sustituye `TU_EMAIL` en `geocode.py` por un contacto real.
- No usarlo para cargas masivas. Para miles de lugares, usa otro servicio o una instancia propia.

Los resultados proceden de datos de OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL).

## Problemas habituales

| Síntoma | Causa y solución |
|---|---|
| El mapa no muestra un registro nuevo | Su lugar no está en la caché. Ejecuta `python3 geocode.py` y recarga con `Cmd+Shift+R`. |
| El texto bajo las pestañas dice "N sin coordenadas válidas" | Esos lugares son `null` en la caché, o la columna `Geolocation` está vacía. |
| Marcador en un sitio equivocado | Se geocodificó una consulta demasiado genérica o hay homónimos. Corrígelo a mano en `geocache.json`. |
| `python3 geocode.py` da error de red | Comprueba la conexión y vuelve a lanzarlo: continúa donde se quedó. |
| El TSV nuevo no aparece en el selector | Falta en `data/index.json`, o el nombre del fichero no coincide exactamente. |
| Cambios que no se ven | Caché del navegador: `Cmd+Shift+R`. |
| Un tipo aparece duplicado en el filtro (`Video` / `VIDEO`) | Los valores del TSV difieren en mayúsculas. Unifícalos en el TSV. |

## Referencia

Esquema de metadatos: *Metadata Schema: Tramontana Digital Archive (TDA)*, abril 2026
(Tramontana Network; Binaural Nodar, Bambun, Audiolab), basado en Dublin Core.
Detalle funcional de la aplicación: `SPEC.md`.
