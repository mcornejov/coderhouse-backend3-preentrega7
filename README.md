# ShipNow API · Pre-entrega 7

**ShipNow** es una API REST para una plataforma de logística, desarrollada desde cero con Node.js,
Express y MongoDB para el curso Programación Backend III de Coderhouse.

Esta entrega incorpora la **carga de archivos con Multer**: la API recibe documentos de usuario y
comprobantes de entrega en formularios `multipart/form-data`, los valida, los guarda en carpetas
del servidor organizadas por tipo y registra sus metadatos en el usuario o en el pedido al que
pertenecen. La carga está integrada con el manejo de errores, el logger, Swagger y los tests.

Se construye sobre la [pre-entrega 6](https://github.com/mcornejov/coderhouse-backend3-preentrega6)
(testing funcional), la [pre-entrega 5](https://github.com/mcornejov/coderhouse-backend3-preentrega5)
(Swagger), la [pre-entrega 4](https://github.com/mcornejov/coderhouse-backend3-preentrega4)
(logging), la [pre-entrega 3](https://github.com/mcornejov/coderhouse-backend3-preentrega3)
(errores), la [pre-entrega 2](https://github.com/mcornejov/coderhouse-backend3-preentrega2) (mocks,
pedidos y entregas) y la [pre-entrega 1](https://github.com/mcornejov/coderhouse-backend3-preentrega1)
(capas, configuración de entorno y constantes).

## Contenido

- [Cómo correr el proyecto](#cómo-correr-el-proyecto)
- [Carga de archivos](#carga-de-archivos)
  - [Endpoints de carga](#endpoints-de-carga)
  - [Cómo probar las cargas](#cómo-probar-las-cargas)
  - [Configuración de Multer y almacenamiento](#configuración-de-multer-y-almacenamiento)
  - [Asociación con las entidades y metadatos](#asociación-con-las-entidades-y-metadatos)
  - [Validaciones y errores de carga](#validaciones-y-errores-de-carga)
  - [Documentación de las cargas en Swagger](#documentación-de-las-cargas-en-swagger)
  - [Logging de las cargas](#logging-de-las-cargas)
  - [Tests de las cargas](#tests-de-las-cargas)
  - [Decisiones y límites](#decisiones-y-límites)
- [Testing](#testing)
- [Documentación con Swagger](#documentación-con-swagger)
- [Logging](#logging)
- [Manejo de errores](#manejo-de-errores)
- [Arquitectura por capas](#arquitectura-por-capas)

## Cómo correr el proyecto

Requisitos: Node.js 20.19 o superior y una base MongoDB (local o Atlas). Si no tienes MongoDB
instalado, puedes levantar uno en un contenedor:
`docker run -d --name shipnow-mongo -p 27017:27017 docker.io/library/mongo:8`.

```bash
git clone https://github.com/mcornejov/coderhouse-backend3-preentrega7.git
cd coderhouse-backend3-preentrega7

pnpm install          # también funciona con: npm install
cp .env.example .env  # y ajusta los valores si hace falta
pnpm start            # o: npm start
```

El servidor queda en `http://localhost:8080` (o el puerto definido en `PORT`) y `pnpm dev` lo
reinicia al guardar cambios. Para correr los tests no hace falta nada de esto: basta con
`pnpm install` y `pnpm test` (ver [Testing](#testing)).

### Variables de entorno

[`.env.example`](.env.example) trae valores de uso local, sin credenciales.

| Variable | Descripción | Ejemplo |
|---|---|---|
| `PORT` | Obligatoria. Puerto del servidor HTTP (entero entre 1 y 65535) | `8080` |
| `MONGODB_URI` | Obligatoria. Cadena de conexión a MongoDB (`mongodb://` o `mongodb+srv://`) | `mongodb://127.0.0.1:27017/shipnow` |
| `NODE_ENV` | Obligatoria. `development`, `test` o `production` | `development` |
| `UPLOADS_DIR` | Opcional. Carpeta donde se guardan los archivos subidos | `uploads` (valor por defecto) |

[`src/config/env.config.js`](src/config/env.config.js) es el único archivo que lee `process.env`: carga
`.env`, valida las variables y exporta un objeto `config` congelado. Si falta una variable
obligatoria o tiene un valor inválido, la aplicación informa qué corregir, no arranca y termina con
código de salida 1.

## Carga de archivos

| Lo que evalúa la entrega | Cómo está resuelto | Detalle |
|---|---|---|
| Configuración de Multer y almacenamiento | Un solo archivo de configuración, [`src/middlewares/upload.middleware.js`](src/middlewares/upload.middleware.js): `diskStorage`, nombre único generado por el servidor, cuatro tipos permitidos y 5 MB. Carpetas `uploads/documents`, `uploads/licenses` y `uploads/proofs` | [Configuración de Multer y almacenamiento](#configuración-de-multer-y-almacenamiento) |
| Asociación de archivos con entidades | Los documentos quedan en `documents` del usuario y el comprobante en `proof` del pedido. En la base solo se guardan metadatos | [Asociación con las entidades y metadatos](#asociación-con-las-entidades-y-metadatos) |
| Validaciones y manejo de errores | Archivo requerido, campo esperado, tipo de archivo, tamaño, tipo de documento y existencia de la entidad, con los códigos del diccionario y el formato de error común | [Validaciones y errores de carga](#validaciones-y-errores-de-carga) |
| Documentación y logging | Los dos endpoints están en Swagger como `multipart/form-data`; el logger registra cargas, rechazos y fallas | [Swagger](#documentación-de-las-cargas-en-swagger) · [Logging](#logging-de-las-cargas) |
| Testing funcional y entrega | [`tests/uploads.test.js`](tests/uploads.test.js) con `.attach()`; `uploads/` está en `.gitignore` | [Tests de las cargas](#tests-de-las-cargas) |

### Endpoints de carga

| Endpoint | Campo del archivo | Otros campos | Dónde queda el archivo | Respuesta exitosa |
|---|---|---|---|---|
| `POST /api/users/:uid/documents` | `document` | `type`, obligatorio: `user_document` o `driver_license` | `uploads/documents` o `uploads/licenses`, según `type` | `200` con el usuario y todos sus `documents` |
| `POST /api/orders/:oid/proof` | `proof` | Ninguno (`type` es opcional y solo admite `delivery_proof`) | `uploads/proofs` | `200` con el pedido y su `proof` |

Los dos reciben **un archivo por petición**, de tipo **PDF, JPEG, PNG o WebP** y de hasta **5 MB**.

### Cómo probar las cargas

Con el servidor levantado. Los pasos crean lo que necesitan (si ya existe un usuario con ese
email, cambia el email del paso 1) y usan los archivos de ejemplo de
[`tests/fixtures/`](tests/fixtures). También se puede hacer desde Swagger UI
(<http://localhost:8080/api/docs>), que muestra un selector de archivo en cada endpoint de carga.

```bash
# 1. Crear un usuario. La respuesta trae su "_id": úsalo en lugar de <uid>
curl -s -X POST http://localhost:8080/api/users -H 'Content-Type: application/json' \
  -d '{"firstName":"Camila","lastName":"Torres","email":"camila.torres@test.com","password":"clave-segura-123"}'

# 2. Subir un documento del usuario
curl -s -X POST http://localhost:8080/api/users/<uid>/documents \
  -F type=user_document -F document=@tests/fixtures/document.pdf
```

La respuesta es el usuario completo; en `payload.documents` viene el documento recién subido:

```json
{
  "originalName": "document.pdf",
  "fileName": "1796613775958-6a3fa923a8187e3a.pdf",
  "path": "uploads/documents/1796613775958-6a3fa923a8187e3a.pdf",
  "mimeType": "application/pdf",
  "size": 604,
  "type": "user_document",
  "uploadedAt": "2026-12-07T03:22:55.966Z"
}
```

```bash
# 3. Crear un pedido de ese usuario. La respuesta trae su "_id": úsalo en lugar de <oid>
curl -s -X POST http://localhost:8080/api/orders -H 'Content-Type: application/json' \
  -d '{"customer":"<uid>","items":[{"name":"Caja mediana","quantity":2,"price":1500}],"deliveryAddress":"Av. Providencia 1234, Santiago"}'

# 4. Subir el comprobante de entrega del pedido
curl -s -X POST http://localhost:8080/api/orders/<oid>/proof -F proof=@tests/fixtures/photo.png
```

La respuesta del paso 4 es el pedido, con `proof` en lugar de `null`. Después de los pasos 2 y 4,
los archivos están en `uploads/documents/` y `uploads/proofs/`. Para ver cada error, sobre el mismo
usuario:

| Petición | Respuesta |
|---|---|
| `-F type=user_document` (sin archivo) | `400 FILE_REQUIRED` |
| `-F type=user_document -F file=@tests/fixtures/document.pdf` (campo equivocado) | `400 UNEXPECTED_FILE_FIELD` |
| `-F type=pasaporte -F document=@tests/fixtures/document.pdf` | `400 INVALID_DOCUMENT_TYPE` |
| `-F type=user_document -F document=@tests/fixtures/notes.txt` | `415 INVALID_FILE_TYPE` |
| El paso 2 con `665f4d0a8f9a1b001234abcd` en lugar de `<uid>` | `404 USER_NOT_FOUND` |

### Configuración de Multer y almacenamiento

Toda la configuración está en [`src/middlewares/upload.middleware.js`](src/middlewares/upload.middleware.js),
separada de los routers, que solo ponen delante del controller el middleware ya configurado:

```js
router.post('/:uid/documents', uploadUserDocument, usersController.uploadDocument);
router.post('/:oid/proof', uploadOrderProof, ordersController.uploadProof);
```

| Qué define | Cómo |
|---|---|
| Dónde se guardan | `multer.diskStorage`. El archivo se recibe en `uploads/tmp` y, cuando la carga pasó todas las validaciones, pasa a la carpeta de su tipo de documento |
| Cómo se nombran | `<marca de tiempo>-<16 caracteres al azar><extensión>`, por ejemplo `1796613775958-6a3fa923a8187e3a.pdf`. La extensión sale del tipo aceptado, y el nombre original no se usa para escribir en el disco |
| Tipos aceptados | `fileFilter` con `application/pdf`, `image/jpeg`, `image/png` e `image/webp` |
| Tamaño máximo | `limits`: 5 MB por archivo, un archivo por petición y hasta 5 campos de texto de 1 KB |
| Errores de carga | Los errores de Multer se traducen ahí mismo a errores del diccionario, y el middleware global responde con el formato común |

Los valores (tipos, extensiones, límites, carpetas y nombres de campo) están en
[`src/constants/index.js`](src/constants/index.js).

```text
uploads/
├── tmp/         archivos recién recibidos, mientras se valida su carga
├── documents/   documentos de usuario (type: user_document)
├── licenses/    licencias de conducir (type: driver_license)
└── proofs/      comprobantes de entrega (type: delivery_proof)
```

**Por qué una carpeta temporal.** En un formulario multipart los campos llegan en orden, así que
`type` puede venir después del archivo: cuando Multer empieza a escribir todavía no se sabe a qué
carpeta corresponde. Por eso lo recibe en `uploads/tmp`, y el service lo mueve a su carpeta
([`src/utils/fileStorage.js`](src/utils/fileStorage.js)) cuando ya validó el tipo de documento y la
entidad. Así una carga rechazada nunca deja un archivo en las carpetas definitivas.

**Git.** El contenido de `uploads/` no se sube al repositorio; solo se conservan las carpetas:

```gitignore
uploads/**
!uploads/**/
!uploads/**/.gitkeep
```

`UPLOADS_DIR` permite usar otra carpeta (por ejemplo, un volumen); la aplicación crea ahí las
subcarpetas al iniciar. Una ruta relativa se resuelve desde donde se inicia el servidor.

### Asociación con las entidades y metadatos

El archivo queda en el disco y **en MongoDB solo se guardan sus metadatos**
([`src/models/document.schema.js`](src/models/document.schema.js)), dentro de la entidad:

| Campo | Contenido |
|---|---|
| `originalName` | Nombre que tenía el archivo en el equipo de quien lo subió (sin carpetas, hasta 255 caracteres) |
| `fileName` | Nombre con que quedó guardado |
| `path` | Ruta del archivo en el servidor |
| `mimeType` | Tipo del archivo |
| `size` | Tamaño en bytes |
| `type` | Tipo de documento: `user_document`, `driver_license` o `delivery_proof` |
| `uploadedAt` | Fecha de la carga |

- **Usuario:** `documents` es un arreglo; cada carga agrega un documento, hasta 10 por usuario.
  Al eliminar al usuario se borran también sus archivos.
- **Pedido:** `proof` es `null` hasta que se sube el comprobante. Un pedido tiene uno solo: una
  carga nueva reemplaza al anterior y borra su archivo. Subirlo no cambia el estado del pedido.

Antes de guardar, el service comprueba que la entidad exista, y el archivo solo se conserva si sus
metadatos quedaron registrados: si la escritura en la base falla, el archivo se borra.

### Validaciones y errores de carga

Todas responden con el formato común, `{ "status": "error", "error": "CODIGO", "message": "..." }`,
y ninguna deja el archivo en el servidor:

| Validación | Respuesta | Dónde se hace |
|---|---|---|
| Falta el archivo, está vacío o la petición no es `multipart/form-data` | `400 FILE_REQUIRED` | Service |
| El archivo viene en un campo que no es el esperado, o llega más de uno | `400 UNEXPECTED_FILE_FIELD` | Multer |
| El tipo de archivo no está permitido | `415 INVALID_FILE_TYPE` | `fileFilter` de Multer |
| El archivo supera los 5 MB | `413 FILE_TOO_LARGE` | `limits` de Multer |
| `type` falta o no es un tipo de documento válido para el endpoint | `400 INVALID_DOCUMENT_TYPE` | Service |
| El identificador no es válido | `400 INVALID_ID` | Service |
| El usuario o el pedido no existe | `404 USER_NOT_FOUND` · `404 ORDER_NOT_FOUND` | Service |
| El usuario ya tiene 10 documentos | `409 DOCUMENT_LIMIT_REACHED` | Service y repository |
| El pedido está cancelado | `409 ORDER_ALREADY_CANCELLED` | Service |
| El formulario no se puede leer o trae campos de más | `400 BAD_REQUEST` | Multer |
| No se pudo guardar el archivo o registrar sus metadatos | `500 UPLOAD_ERROR` | Service y Multer |

Los siete códigos propios de las cargas están en [`src/errors/dictionary.js`](src/errors/dictionary.js),
junto al resto. Si la carga falla dentro de Multer, Multer borra lo que alcanzó a escribir; si la
rechaza el service, el service borra el archivo recibido.

### Documentación de las cargas en Swagger

Los dos endpoints están en [`src/docs/users.yaml`](src/docs/users.yaml) y
[`src/docs/orders.yaml`](src/docs/orders.yaml) con cuerpo `multipart/form-data`. Cada uno indica el
nombre del campo del archivo (`format: binary`), los campos adicionales y cuáles son obligatorios,
los tipos de documento y de archivo permitidos, la respuesta exitosa con un ejemplo y cada error
posible con su código. Los schemas `Document`, `OrderProof`, `UserDocumentUpload` y
`OrderProofUpload` están en [`src/docs/schemas.yaml`](src/docs/schemas.yaml). En Swagger UI,
*Try it out* muestra el selector de archivo y la lista de valores de `type`.

### Logging de las cargas

| Evento | Nivel | Ejemplo |
|---|---|---|
| Carga exitosa | `info` | `Documento cargado: usuario 6b16…3c8c, tipo user_document, archivo 1796613775958-6a3fa923a8187e3a.pdf (604 bytes)` |
| Comprobante asociado a un pedido | `info` | `Comprobante asociado al pedido 6b16…3c8d: archivo 1796613776102-5ab60d400b0ade1d.png (70 bytes)` |
| Intento con un tipo no permitido | `warning` | `415 INVALID_FILE_TYPE en POST /api/users/6b16…3c8c/documents: Tipo de archivo no permitido (text/plain). Tipos permitidos: …` |
| Otra carga rechazada (sin archivo, campo equivocado, entidad inexistente…) | `warning` | `400 FILE_REQUIRED en POST /api/users/6b16…3c8c/documents: Falta el archivo: …` |
| Error al subir o al guardar | `error`, con la traza y la causa | `500 UPLOAD_ERROR en POST /api/orders/6b16…3c8d/proof: No fue posible guardar el archivo` |
| Un archivo que ya no pertenece a nadie no se pudo borrar | `warning` | `No se pudo eliminar el archivo uploads/proofs/…` |

Los identificadores del ejemplo están abreviados. El registro usa el nombre generado del archivo,
no el original, que puede contener datos personales.

### Tests de las cargas

[`tests/uploads.test.js`](tests/uploads.test.js) prueba los dos endpoints por HTTP con Supertest,
adjuntando archivos con `.attach()` y campos con `.field()`:

- **Carga correcta:** status, estructura del body, los siete metadatos, el archivo en la carpeta
  de su tipo con su contenido completo, y la entidad actualizada al consultarla.
- **Falta el archivo**, campo equivocado, dos archivos, archivo vacío, tipo de archivo no
  permitido, más de 5 MB (y exactamente 5 MB, que se acepta) y formulario ilegible.
- **Tipo de documento inválido:** inexistente, ausente, repetido o de otra entidad.
- **Entidad inexistente:** usuario y pedido, además de identificador inválido y pedido cancelado.
- **Fallas al guardar** simuladas (base de datos, disco) y conexión cortada a mitad del envío.

Los rechazos comprueban además que la carga no dejó ningún archivo en el servidor ni registro en
la entidad. Durante los tests la carpeta de cargas es una carpeta temporal (`UPLOADS_DIR`, que define
[`tests/setup.js`](tests/setup.js)) y se elimina al terminar: la suite no escribe en `uploads/`.
[`tests/docs.test.js`](tests/docs.test.js) arma una petición con lo que documenta Swagger para cada
endpoint de carga, comprueba que se acepte y provoca cada error documentado.

### Decisiones y límites

- **El tipo de archivo es el que declara el cliente.** La API valida el tipo MIME de la petición,
  no inspecciona el contenido. Por eso la extensión la decide el servidor a partir del tipo
  aceptado y los archivos no se sirven por HTTP.
- **No hay descarga de archivos.** Son documentos personales y la API no tiene autenticación; la
  consigna pide recibirlos, guardarlos y asociarlos.
- **El comprobante no cambia el estado del pedido.** El estado se cambia con
  `PATCH /api/orders/:oid/status`; el comprobante se puede subir en cualquier estado salvo
  `cancelled`.
- **Sin transacciones.** Guardar el archivo y registrar sus metadatos son dos pasos: si el segundo
  falla, el primero se deshace. Si el proceso se detiene justo entre ambos, o a mitad de una
  recepción, puede quedar un archivo sin dueño en `uploads/`.

## Testing

La suite usa **Mocha**, **Chai** y **Supertest** y corre sin configuración: no necesita MongoDB
instalado, archivo `.env` ni el servidor levantado.

```bash
pnpm install   # o: npm install
pnpm test      # o: npm test
```

Termina con `374 passing` y recorre el 99 % de las líneas de `src/` (`pnpm coverage`).
`pnpm test:api` ejecuta solo los tests funcionales (`tests/*.test.js`) y `pnpm test:unit`, las
pruebas sin HTTP (`tests/unit/`).

- **Entorno separado.** [`tests/setup.js`](tests/setup.js) define `NODE_ENV=test`, `PORT`,
  `MONGODB_URI` y `UPLOADS_DIR` antes de que se cargue la configuración, así que el `.env` de
  desarrollo no influye.
- **Base de datos de pruebas.** Un MongoDB en memoria (`mongodb-memory-server`) que se crea y se
  descarta en cada ejecución. Opcionalmente, un MongoDB propio con `MONGODB_URI_TEST`
  ([`.env.test.example`](.env.test.example)).
- **Datos y limpieza.** Cada test crea por la API lo que necesita y cada grupo vacía la base en
  su `beforeEach`; los de cargas vacían también la carpeta de cargas.

Cada archivo de `tests/` cubre un recurso: `users`, `orders` (pedidos y estados), `deliveries`,
`uploads` (carga de archivos), `mocks`, `logger`, `docs` (Swagger), `products` y `app` (bienvenida
y rutas inexistentes). El detalle del entorno de pruebas está en el
[README de la pre-entrega 6](https://github.com/mcornejov/coderhouse-backend3-preentrega6#testing).

## Documentación con Swagger

Con el servidor levantado, <http://localhost:8080/api/docs> muestra Swagger UI, con el botón
*Try it out* para ejecutar cada endpoint, y <http://localhost:8080/api/docs.json> entrega la misma
especificación OpenAPI 3 en JSON. Están documentados los 29 endpoints, agrupados en los tags
**Users**, **Orders**, **Deliveries**, **Products**, **Mocks**, **Logger** y **General**, con
schemas reutilizables y los errores que la API devuelve de verdad. La configuración está en
[`src/docs/swagger.config.js`](src/docs/swagger.config.js) y los endpoints de cada módulo en un
archivo YAML de [`src/docs/`](src/docs). El detalle está en el
[README de la pre-entrega 5](https://github.com/mcornejov/coderhouse-backend3-preentrega5#documentación-con-swagger).

## Logging

El proyecto registra sus eventos con Winston ([`src/config/logger.config.js`](src/config/logger.config.js)),
con el formato `2026-11-30 07:26:07 [info]    mensaje`:

| Nivel | Qué registra |
|---|---|
| `debug` | Detalle de desarrollo (vistas previas de datos de prueba) |
| `http` | Una línea por petición: método, ruta, status y duración |
| `info` | Arranque, conexión a MongoDB, pedidos, entregas, usuarios, cargas de archivos y de datos de prueba |
| `warning` | Errores esperados (4xx) |
| `error` | Errores del servidor (5xx) con su traza; conexión a MongoDB perdida |
| `fatal` | Fallas que impiden arrancar: configuración inválida, MongoDB inaccesible, puerto ocupado |

En desarrollo se registra desde `debug` y en producción desde `info`. Los niveles `error` y `fatal`
se guardan además en `logs/error-AAAA-MM-DD.log` (un archivo por día, 14 días), con el enlace
`logs/error.log` al del día; la carpeta `logs/` está ignorada en Git. El detalle está en el
[README de la pre-entrega 4](https://github.com/mcornejov/coderhouse-backend3-preentrega4#logging).

## Manejo de errores

Todo error responde con la misma estructura y el status HTTP que corresponde:

```json
{ "status": "error", "error": "ORDER_NOT_FOUND", "message": "No se encontró el pedido solicitado" }
```

Los services lanzan un `AppError` creado a partir del diccionario de
[`src/errors/dictionary.js`](src/errors/dictionary.js) y el middleware global es el único que arma
la respuesta y registra el error. Con `NODE_ENV=development` la respuesta puede traer además
`details` (la lista de problemas de una validación o el mensaje técnico original). Los ejemplos de
error de Swagger usan los códigos y status de ese mismo diccionario, y un test falla si dejan de
coincidir.

## Arquitectura por capas

```text
Petición HTTP → Router → Controller → Service → Repository → Model → MongoDB
```

El router asocia rutas con métodos del controller; el controller toma los datos de la petición y
delega; el service valida y aplica las reglas de negocio; el repository es la única capa que usa los
modelos. Además: `src/config/` (entorno, conexión y logger), `src/constants/`, `src/docs/`
(documentación), `src/errors/`, `src/middlewares/`, `src/mocks/` y `src/utils/`.

En una carga, el middleware de Multer recibe el archivo antes del controller; el controller pasa
`req.file` al service; el service valida y usa
[`src/services/documents.service.js`](src/services/documents.service.js) para guardar el archivo, y
el repository registra los metadatos.

[`tests/unit/architecture.test.js`](tests/unit/architecture.test.js) lee el código fuente y falla si
un controller importa un repository, si un service usa `req` o `res`, si otro archivo que no sea
`server.js` abre un puerto, si Multer se importa fuera de su archivo de configuración o si aparece
una llamada a `console`.
