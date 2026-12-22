# Fuentes, transformaciones y licencias

## Modelos anatómicos

**BodyParts3D, © The Database Center for Life Science (DBCLS).**

Fuente oficial: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html

Archivos originales consultados y descargados el 7 de septiembre de 2026:

- `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip`
- `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip`
- `partof_parts_list_e.txt`, `partof_element_parts.txt`, `isa_parts_list_e.txt`, `isa_element_parts.txt`, del mismo directorio oficial.

Los encabezados de los OBJ 4.0 indican: “BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan”. Conservamos ese aviso y distribuimos las mallas adaptadas bajo **CC BY-SA 2.1 Japan**: https://creativecommons.org/licenses/by-sa/2.1/jp/ .

La página oficial vigente, actualizada el 27 de febrero de 2025, indica además **CC BY 4.0** y la atribución “BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International”: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html . Se documentan ambos avisos para no borrar la procedencia del archivo histórico. No se afirma respaldo del DBCLS a esta aplicación.

Adaptaciones: conversión OBJ a GLB 2.0; agrupación de componentes según los manifiestos FMA; eliminación de componentes repetidos dentro de un sistema; simplificación de superficies mediante error cuádrico; cálculo de normales; colores convencionales por sistema; traducción de etiquetas y algunas agrupaciones editoriales. Las mallas adaptadas siguen disponibles como archivos GLB independientes, sin cifrado ni restricciones adicionales.

Transformación de posiciones originales (milímetros) a coordenadas del visor (metros): `[x / 1000, (z - 800) / 1000, -(y + 100) / 1000]`. Es una rotación rígida, traslación y conversión de unidades; no altera proporciones corporales. La simplificación modifica las superficies y no debe interpretarse como validación clínica.

`assets/models/catalog.json` documenta componentes, FMA, límites, triángulos antes y después de simplificar y SHA-256 de cada GLB. Las selecciones agregadas “restantes” no equivalen a una estructura FMA indivisible.

### Lóbulos pulmonares

**3D Reference Organ for Lung, Male, v1.4**, Kristen Browne y Heidi Schlehlein, Human Reference Atlas (HuBMAP), licencia **CC BY 4.0**: https://creativecommons.org/licenses/by/4.0/ .

Ficha oficial: https://lod.humanatlas.io/ref-organ/lung-male/v1.4/ . Archivo original, descargado el 22 de diciembre de 2026: https://cdn.humanatlas.io/digital-objects/ref-organ/lung-male/v1.4/assets/3d-vh-m-lung.glb .

Se creó a partir de datos del Visible Human Male, del Visible Human Project de la National Library of Medicine (Spitzer y otros, 1996, doi:10.1136/jamia.1996.96236280; Ackerman, 1998, doi:10.1109/5.662875).

Adaptaciones: selección de los segmentos broncopulmonares y los parches del hilio; unión en cinco lóbulos; traslación del conjunto; nombres en español y colores propios del atlas. No se simplificó ni se deformó la geometría. Se distribuye en `assets/models/specimen-lungs.glb`, separada de las mallas de BodyParts3D, y conserva su propia licencia. No se afirma respaldo de sus autores, HuBMAP, NIH ni la National Library of Medicine a esta aplicación.

## Contenido anatómico

Fichas redactadas como síntesis educativa basada en **OpenStax, Anatomy and Physiology 2e**, Rice University, licencia CC BY 4.0: https://openstax.org/details/books/anatomy-and-physiology-2e . Cada ficha enlaza al capítulo temático. No se copiaron ilustraciones ni páginas completas del libro.

## Motor y tipografía

- **Three.js 0.180.0**, MIT, autores de Three.js. Licencia íntegra: `vendor/three/LICENSE.txt`. Fuente: paquete oficial npm `three@0.180.0`. Incluye WebGLRenderer, GLTFLoader, OrbitControls y BufferGeometryUtils.
- **Inter**, Rasmus Andersson y colaboradores, SIL Open Font License 1.1. Se conserva en `assets/` con su licencia (`assets/Inter-LICENSE.txt`), pero la interfaz ya no la usa y `dist/` no la incluye. Fuente: https://github.com/google/fonts/tree/main/ofl/inter .
- **Poppins** (Regular y Medium), The Poppins Project Authors, SIL Open Font License 1.1. Licencia íntegra: `assets/Poppins-LICENSE.txt`. Fuente: https://github.com/google/fonts/tree/main/ofl/poppins .
- **Health Icons** (healthicons.org, Resolve to Save Lives), iconos de los sistemas anatómicos en estilo relleno, dominio público CC0 1.0. Fuente: https://github.com/resolvetosavelives/healthicons . Incluidos en `src/anatomy-icons.js`.
- **Material Symbols Rounded** (Google Fonts), iconos de la interfaz, Apache License 2.0. Fuente: https://fonts.google.com/icons . Incluidos en `src/ui-icons.js`. Licencia: https://www.apache.org/licenses/LICENSE-2.0 .
- **fast-simplification 0.2.0**, MIT; usado únicamente para convertir los modelos durante producción. No se carga ni se necesita para ejecutar el sitio.

Los iconos SVG de la interfaz son originales y comparten la licencia MIT de la aplicación.

## Logo

El logo del IEST Anáhuac (`assets/logo-iest-anahuac.svg`, `assets/icon.svg` y el símbolo `iest-a` de `index.html`) pertenece a la institución. La licencia MIT de la aplicación no lo incluye.
