# Visor del Archivo Digital Tramontana (TDA)

Aplicación web **estática** para explorar los metadatos Dublin Core del archivo
Tramontana a partir de ficheros TSV/CSV.

## Reglas generales (leer primero)

- Solo HTML, CSS y JavaScript. **Sin frameworks, sin Node, sin build, sin backend.**
- Ficheros: `index.html`, `app.js`, `style.css`, `vendor/papaparse.min.js`.
- Papa Parse se carga desde `vendor/` (local, no CDN). Si no existe, el desarrollador lo descarga a mano.
- Se sirve con `python3 -m http.server 8000` desde la raíz del proyecto.
- Código simple, comentado, funciones cortas. Un commit por función completada.
- **Nunca inventes columnas.** Usa solo las cabeceras reales de `data/*.tsv`.
- Interfaz en español, con textos preparados para cambiar de idioma (ver sección Idiomas).

## Datos

Fichero de partida: `data/Tramontana_Metadata_Binaural_Nodar_80.tsv`

- Separador: **tabulador**. Codificación UTF-8. Primera fila = cabeceras.
- 80 registros, 44 columnas. Fondo archivístico: *Binaural Nodar*.
- 70 registros de tipo `Video`, 10 de tipo `Audio`. No hay Image ni Text todavía, pero el visor
  debe soportarlos (ver "Campos por tipo").
- El visor debe aceptar **varios ficheros** listados en `data/index.json`:

```json
[
  {"file": "Tramontana_Metadata_Binaural_Nodar_80.tsv", "label": "Binaural Nodar"}
]
```

Al añadir otro fichero (Audiolab, Bambun…) con las mismas columnas, aparece solo en el selector.
Detectar el separador automáticamente (Papa Parse `delimiter: ""`), de modo que valgan TSV y CSV.

### Esquema de columnas (cabecera exacta → elemento DC)

Las cabeceras contienen el nombre DC entre paréntesis. Usa la cabecera completa como clave.

**Comunes (todos los tipos)**

| Cabecera | Elemento |
|---|---|
| Partner / Archival Fund (dc:source) | fondo archivístico |
| Signature / Code (dc:identifier) | identificador único (ej. `NODAR.02068`), **clave primaria** |
| Document Type (dc:type) | tipo: `Video`, `Audio` (el esquema también admite Image, Text, Event, Dataset, Collection, Physical Object…) |
| Title – Original Language / English / French (dc:title) | título en 3 idiomas |
| Description – Original Language / English / French (dc:description) | descripción en 3 idiomas |
| Subject / Theme (dc:subject) | tema principal (valores en francés) |
| Second Subject / Sub-theme | subtema (valores en francés) |
| Municipality (dc:coverage) | municipio |
| Place (dc:coverage) | lugar |
| Geolocation (dc:coverage.spatial) – coordinates or address | `lat, lng` en una sola celda, ej. `40.7323, -8.1719` |
| Year / Date (dc:date) | fecha ISO `AAAA-MM-DD` |
| Creator(s) (dc:creator) | personas, separadas por `;` |
| Contributor(s) (dc:contributor) | personas, separadas por `;` |
| Publisher / Distributor(s) (dc:publisher) | editor |
| Interviewee(s) / Person(s) Represented (dc:subject) | personas entrevistadas, separadas por `;` (**puede estar vacío**) |
| Ownership and Right of Use (dc:rights) | derechos |
| Public (dcterms:accessRights) | `TRUE` / `FALSE` |
| Language (dcterms:language) | idioma original (texto libre, incluye "No linguistic content…") |
| License (dcterms:license) | licencia |
| Digital Format (dc:format) | formato (`.mov`, `.mp4`, `.wav (16 bit)`, `.mp3 (192 kbps)`) |
| Document Location (URL or File Name) | enlace Dropbox al fichero |
| Note (dc:description) | nota abierta |

**Campos por tipo (columnas con sufijo `[Audio]`, `[Video]`, `[Image]`, `[Text]`)**

- **Audio:** Duration, Registration / Sound Engineer, Support / Medium, Interpreter,
  Minutes Transcription, Genre / Audio Type. (Duration y Minutes Transcription están vacías hoy.)
- **Video:** Direction / Editing / Shooting, Aspect Ratio and Color, Producer.
- **Image:** Author, Format – Dimensions, Material, Orientation, Image Type. (vacías hoy)
- **Text:** Type, Transcription, Material, File Gallery / Index Image. (vacías hoy)

### Reglas de tratamiento de datos

1. Celdas vacías → no mostrar la etiqueta en la vista de detalle (no escribir "undefined" ni "N/A").
2. Campos multivalor (Creator, Contributor, Interviewee, Interpreter, Direction…): separar por `;`,
   recortar espacios y mostrar como lista o etiquetas.
3. Geolocalización: separar por la coma → `lat` y `lng` numéricos. Ignorar filas sin coordenadas válidas.
4. `Public = FALSE` → el registro **no se muestra** salvo que el usuario active "Mostrar privados".
   Por defecto el archivo es privado salvo indicación contraria, así que respeta el valor del fichero.
5. Las URLs de Dropbox terminan en `dl=0` (página de vista previa). Para enlazar usar la URL tal cual
   como "Abrir documento" en pestaña nueva. No intentar incrustar el vídeo.
6. Ficheros de datos nuevos pueden traer columnas extra: mostrarlas igualmente en el detalle bajo
   "Otros campos".

## Idiomas

- El selector de idioma (ES / EN / FR / Original) controla qué columnas de título y descripción se muestran.
- Si el título del idioma elegido está vacío, usar el título original.
- Los temas y subtemas están en francés; mostrarlos tal cual (no traducir).

## Funciones (implementar en este orden, una por commit)

1. **Carga y tabla.** Leer `data/index.json`, selector de fichero, cargar con Papa Parse y mostrar una
   tabla con: Signature, Tipo, Título (según idioma), Municipio, Lugar, Fecha, Tema.
   Contador "N registros".
2. **Ordenación.** Clic en la cabecera ordena asc/desc (fechas como texto ISO; resto con
   `localeCompare`).
3. **Búsqueda y filtros.** Cuadro de búsqueda libre (título, descripción, personas, lugar, signature)
   sin distinguir mayúsculas ni acentos. Filtros desplegables, generados con los valores únicos de:
   Tipo, Tema, Subtema, Municipio, Idioma. Rango de fechas (desde/hasta). Botón "Limpiar filtros".
4. **Vista de detalle.** Al hacer clic en una fila, panel lateral o página con **todos** los campos
   no vacíos, cada uno con su etiqueta y su elemento DC entre paréntesis. Agrupar en bloques:
   Identificación, Descripción, Lugar y fecha, Personas, Derechos y acceso, Formato y archivo,
   Específicos del tipo. Incluir el enlace "Abrir documento".
5. **Mapa.** Vista alternativa con un mapa de los registros usando sus coordenadas. Como no hay
   CDN permitido, usar Leaflet descargado a `vendor/` (JS y CSS) y teselas de OpenStreetMap
   (solo imágenes remotas). Marcador con el título; clic abre el detalle.
6. **Exportar a Dublin Core XML.** Botón en el detalle que descarga un `.xml` con el registro usando
   el espacio de nombres `dc:` (`http://purl.org/dc/elements/1.1/`) y `dcterms:`
   (`http://purl.org/dc/terms/`). Un elemento por cada valor no vacío; multivalor = un elemento por
   persona. Escapar `& < > " '`.
7. **Exportar selección.** Botón para descargar los registros filtrados como CSV (UTF-8 con BOM) o
   como un único XML con todos los registros.
8. **Estadísticas simples.** Pestaña con recuentos por tipo, tema, municipio y año (tablas o barras
   en CSS, sin librerías de gráficos).

## Interfaz

- Diseño sobrio y legible, tipografía del sistema, buen contraste.
- Adaptable a móvil (la tabla hace scroll horizontal dentro de su contenedor).
- Cabecera con el nombre "Archivo Digital Tramontana", selector de fichero y de idioma.
- Debe funcionar sin errores en la consola del navegador.

## Pruebas manuales mínimas

- Se cargan 80 registros; hay 70 Video y 10 Audio.
- Filtrar por Tema = "Agropastoralisme" deja 25 registros.
- Los 7 registros sin entrevistado no muestran la etiqueta "Interviewee" en el detalle.
- Todas las filas tienen coordenadas válidas y aparecen en el mapa.
- `NODAR.02068` exporta un XML bien formado (abrir en el navegador sin error).

## Fuera de alcance (por ahora)

Edición de metadatos, autenticación, base de datos, reproducción incrustada de vídeo/audio,
traducción automática.

## Referencia

Esquema oficial: *Metadata Schema: Tramontana Digital Archive (TDA), abril 2026* (Tramontana Network;
Binaural Nodar, Bambun, Audiolab), basado en Dublin Core. No todos los campos son obligatorios; se
rellenan tantos como sea posible.
