# ShipNow API · Pre-entrega 6

**ShipNow** es una API REST para una plataforma de logística, desarrollada desde cero con Node.js,
Express y MongoDB para el curso Programación Backend III de Coderhouse.

Esta entrega incorpora el **testing funcional con Mocha, Chai y Supertest**: una suite que ejercita
los endpoints principales por HTTP en un entorno de pruebas separado del de desarrollo y que, en
cada caso, valida el status y la estructura de la respuesta, tanto cuando la operación tiene éxito
como cuando debe fallar.

Se construye sobre la [pre-entrega 5](https://github.com/mcornejov/coderhouse-backend3-preentrega5)
(documentación con Swagger), la [pre-entrega 4](https://github.com/mcornejov/coderhouse-backend3-preentrega4)
(logging con Winston), la [pre-entrega 3](https://github.com/mcornejov/coderhouse-backend3-preentrega3)
(manejo centralizado de errores), la
[pre-entrega 2](https://github.com/mcornejov/coderhouse-backend3-preentrega2) (mocks, pedidos y
entregas) y la [pre-entrega 1](https://github.com/mcornejov/coderhouse-backend3-preentrega1) (capas,
configuración de entorno y constantes).

## Contenido

- [Cómo correr el proyecto](#cómo-correr-el-proyecto)
- [Testing](#testing)
  - [Herramientas](#herramientas)
  - [Cómo ejecutar los tests](#cómo-ejecutar-los-tests)
  - [Entorno de testing y variables de entorno](#entorno-de-testing-y-variables-de-entorno)
  - [Base de datos de testing](#base-de-datos-de-testing)
  - [Módulos cubiertos](#módulos-cubiertos)
  - [Casos exitosos y casos de error](#casos-exitosos-y-casos-de-error)
  - [Datos de prueba y limpieza](#datos-de-prueba-y-limpieza)
  - [Coherencia con Swagger](#coherencia-con-swagger)
  - [Organización de los tests](#organización-de-los-tests)
- [Documentación con Swagger](#documentación-con-swagger)
- [Logging](#logging)
- [Manejo de errores](#manejo-de-errores)
- [Arquitectura por capas](#arquitectura-por-capas)

## Cómo correr el proyecto

Requisitos: Node.js 20.19 o superior y una base MongoDB (local o Atlas). Si no tienes MongoDB
instalado, puedes levantar uno en un contenedor:
`docker run -d --name shipnow-mongo -p 27017:27017 docker.io/library/mongo:8`.

```bash
git clone https://github.com/mcornejov/coderhouse-backend3-preentrega6.git
cd coderhouse-backend3-preentrega6

pnpm install          # también funciona con: npm install
cp .env.example .env  # y ajusta los valores si hace falta
pnpm start            # o: npm start
```

El servidor queda en `http://localhost:8080` (o el puerto definido en `PORT`) y `pnpm dev` lo
reinicia al guardar cambios. Para correr los tests no hace falta nada de esto: basta con
`pnpm install` y `pnpm test` (ver [Testing](#testing)).

### Variables de entorno

Las tres son obligatorias. [`.env.example`](.env.example) trae valores de uso local, sin credenciales.

| Variable | Descripción | Ejemplo |
|---|---|---|
| `PORT` | Puerto del servidor HTTP (entero entre 1 y 65535) | `8080` |
| `MONGODB_URI` | Cadena de conexión a MongoDB (`mongodb://` o `mongodb+srv://`) | `mongodb://127.0.0.1:27017/shipnow` |
| `NODE_ENV` | `development`, `test` o `production` | `development` |

[`src/config/env.config.js`](src/config/env.config.js) es el único archivo que lee `process.env`: carga
`.env`, valida las variables y exporta un objeto `config` congelado. Si falta una variable o tiene un
valor inválido, la aplicación informa qué corregir, no arranca y termina con código de salida 1.

## Testing

| Lo que pide la consigna | Respuesta | Detalle |
|---|---|---|
| Qué herramientas se usan | Mocha, Chai y Supertest, más `mongodb-memory-server` para la base de pruebas | [Herramientas](#herramientas) |
| Cómo ejecutar los tests | `npm install` y `npm test` (o `pnpm install` y `pnpm test`) | [Cómo ejecutar los tests](#cómo-ejecutar-los-tests) |
| Qué módulos están cubiertos | Usuarios, pedidos, estados, entregas, mocks, logger, Swagger, productos y rutas inexistentes | [Módulos cubiertos](#módulos-cubiertos) |
| Si se requiere una base de datos de testing | Sí, pero no hay que instalarla ni crearla: la suite levanta un MongoDB en memoria | [Base de datos de testing](#base-de-datos-de-testing) |
| Qué variables de entorno son necesarias | Ninguna: la suite define `NODE_ENV=test`, `PORT` y `MONGODB_URI`; `MONGODB_URI_TEST` es opcional | [Entorno de testing y variables de entorno](#entorno-de-testing-y-variables-de-entorno) |

### Herramientas

| Herramienta | Para qué se usa |
|---|---|
| **Mocha** | Organiza y ejecuta los tests: `describe` por recurso y por endpoint, `it` por caso, y los hooks `before`, `beforeEach` y `after` |
| **Chai** | Las validaciones (`expect`) sobre el status y el cuerpo de cada respuesta |
| **Supertest** | Las peticiones HTTP contra la aplicación, sin levantar el servidor |
| `mongodb-memory-server` | La base de datos de pruebas: un MongoDB real, en memoria |
| `ajv` y `@apidevtools/swagger-parser` | Comparan las respuestas reales con lo que promete la documentación de Swagger |
| `c8` | Informe de cobertura (opcional, `pnpm coverage`) |

La aplicación está separada del arranque del servidor: [`src/app.js`](src/app.js) arma y exporta la
app de Express sin abrir un puerto, y [`src/server.js`](src/server.js) es el único archivo que
conecta a la base y llama a `listen`. Por eso los tests la importan directamente:

```js
import request from 'supertest';
import app from '../src/app.js';

const response = await request(app).get('/api/orders');
```

### Cómo ejecutar los tests

```bash
pnpm install   # o: npm install
pnpm test      # o: npm test
```

No hace falta tener MongoDB instalado, crear un archivo `.env` ni levantar el servidor. El binario
de MongoDB que usa la base en memoria se descarga una sola vez, durante la instalación (o en la
primera ejecución de los tests, si se instaló sin scripts), así que esa vez hace falta conexión a
internet. La suite completa termina con `299 passing`.

| Comando | Qué ejecuta |
|---|---|
| `pnpm test` | Toda la suite |
| `pnpm test:api` | Solo los tests funcionales: los que llaman a los endpoints (`tests/*.test.js`) |
| `pnpm test:unit` | Solo las pruebas sin HTTP (`tests/unit/`) |
| `pnpm coverage` | Toda la suite y, al final, la cobertura por archivo de `src/` |
| `pnpm exec mocha tests/orders.test.js` | Un solo archivo |

Con npm: `npm test`, `npm run test:api`, `npm run test:unit`, `npm run coverage` y
`npx mocha tests/orders.test.js`.

### Entorno de testing y variables de entorno

Los tests no usan el entorno de desarrollo. [`.mocharc.json`](.mocharc.json) hace que Mocha cargue
[`tests/setup.js`](tests/setup.js) antes que cualquier test, y ese archivo define las variables de
la aplicación para la suite:

| Variable | Valor durante los tests | Quién la define |
|---|---|---|
| `NODE_ENV` | `test` | `tests/setup.js` |
| `PORT` | `8081` (los tests no lo abren: importan la app o piden un puerto libre al sistema) | `tests/setup.js` |
| `MONGODB_URI` | La URI de la base de pruebas | `tests/setup.js` |
| `MONGODB_URI_TEST` | Opcional. Solo si quieres usar tu propio MongoDB de pruebas | Tú, en `.env.test` |

**No hay que definir ninguna variable para correr los tests.** Como `tests/setup.js` las fija antes
de que se cargue la configuración, el archivo `.env` de desarrollo no influye: aunque exista y
apunte a la base de desarrollo, la suite no la toca. Antes de conectar, la suite comprueba además
que la aplicación haya cargado esa configuración y que el nombre de la base sea de pruebas; si no,
se detiene sin escribir nada.

Con `NODE_ENV=test` el logger solo muestra el nivel `fatal` y no escribe archivos, así que la suite
no llena la salida de mensajes ni la carpeta `logs/`. Los datos de prueba (`/api/mocks`) siguen
disponibles: solo se desactivan en `production`.

### Base de datos de testing

La suite sí usa una base de datos, pero está separada de la de desarrollo y no hay que crearla:

- **Por defecto**, `mongodb-memory-server` levanta un MongoDB en memoria con la base
  `shipnow_test`. Se crea al comenzar la suite y se descarta al terminar.
- **Opcionalmente**, la suite puede correr contra tu propio MongoDB. Copia
  [`.env.test.example`](.env.test.example) como `.env.test` y define
  `MONGODB_URI_TEST=mongodb://127.0.0.1:27017/shipnow_test`. El nombre de la base debe llevar la
  palabra `test` separada por `_` o `-`: si no, la suite no se ejecuta, porque borra todos los
  datos de la base que usa. Al terminar elimina esa base, así que tampoco deja datos ahí. Dos
  ejecuciones simultáneas no deben compartir la misma base.

### Módulos cubiertos

Cada archivo de `tests/` cubre un recurso, con un `describe` por endpoint o por tema:

| Módulo | Archivo | Endpoints |
|---|---|---|
| Usuarios | [`tests/users.test.js`](tests/users.test.js) | `GET /api/users` · `GET /api/users/:uid` · `POST /api/users` · `PUT` y `DELETE /api/users/:uid` |
| Pedidos | [`tests/orders.test.js`](tests/orders.test.js) | `GET /api/orders` · `POST /api/orders` · `GET /api/orders/:oid` |
| Estados | [`tests/orders.test.js`](tests/orders.test.js) | `PATCH /api/orders/:oid/status` |
| Entregas | [`tests/deliveries.test.js`](tests/deliveries.test.js) | `GET /api/deliveries` · `GET /api/deliveries/:did` · `POST /api/deliveries` |
| Mocks | [`tests/mocks.test.js`](tests/mocks.test.js) | `GET /api/mocks/users`, `/drivers`, `/orders`, `/deliveries`, `/mockingusers` y `/mockingorders` · `POST /api/mocks/seed` · `POST /api/mocks/generateData` |
| Logger | [`tests/logger.test.js`](tests/logger.test.js) | `GET /loggerTest`, además del registro de peticiones, errores y arranque |
| Swagger | [`tests/docs.test.js`](tests/docs.test.js) | `GET /api/docs` · `GET /api/docs.json` |
| Productos | [`tests/products.test.js`](tests/products.test.js) | `GET /api/products` · `POST /api/products` · `GET`, `PUT` y `DELETE /api/products/:pid` |
| General | [`tests/app.test.js`](tests/app.test.js) | `GET /`, rutas inexistentes y peticiones mal formadas |

`tests/unit/` suma las pruebas que no pasan por HTTP: services con repositories simulados,
generadores de datos falsos, configuración de entorno, logger, diccionario de errores y reglas de
dependencia entre capas. `pnpm coverage` informa la cobertura por archivo; en esta entrega la suite
recorre el 98,9 % de las líneas de `src/`.

### Casos exitosos y casos de error

Cada endpoint de la lista tiene al menos un test de éxito y uno de error:

| Endpoint | Caso exitoso | Casos de error |
|---|---|---|
| `GET /api/users` | `200` con los usuarios creados, sus campos y sin contraseña; filtro `?role=` | `400 INVALID_USER_ROLE` (rol inexistente) |
| `GET /api/orders` | `200` con los pedidos, sus items, su total y el resumen del cliente; filtro `?status=` | `400 INVALID_ORDER_STATUS` (estado inexistente) |
| `POST /api/orders` | `201` con el pedido en `created` y el total calculado; queda guardado | `400 ORDER_ITEMS_REQUIRED` y `400 VALIDATION_ERROR` (datos incompletos) · `404 USER_NOT_FOUND` · `400 INVALID_USER_ROLE` |
| `GET /api/orders/:oid` | `200` con el pedido y el resumen de su cliente | `404 ORDER_NOT_FOUND` · `400 INVALID_ID` |
| `PATCH /api/orders/:oid/status` | `200` en cada paso del ciclo hasta `delivered`; la entrega se actualiza y el repartidor queda libre | `400 INVALID_ORDER_STATUS` (estado inválido) · `409 INVALID_STATUS_TRANSITION` · `409 ORDER_ALREADY_DELIVERED` · `409 ORDER_ALREADY_CANCELLED` · `404 ORDER_NOT_FOUND` |
| `GET /api/mocks/…` | `200` con la cantidad pedida (50 en `/mockingusers`), sin guardar nada | `400 INVALID_MOCK_AMOUNT` (cantidad inválida) |
| `POST /api/mocks/seed` y `/generateData` | `201` con el resumen de lo insertado; los datos quedan en la base con sus relaciones | `400 INVALID_MOCK_AMOUNT` sin insertar nada · `500 MOCK_GENERATION_ERROR` |
| `GET /loggerTest` | `200` con `Logs generados correctamente` y un mensaje por cada nivel | `404 ROUTE_NOT_FOUND` con un método que no es `GET` |
| `GET /api/docs` | `200` con la página de Swagger UI en `/api/docs/` (`/api/docs` redirige ahí con `301`); `/api/docs.json` con la especificación | `404 ROUTE_NOT_FOUND` para otra ruta u otro método bajo `/api/docs` |
| Ruta inexistente | No aplica | `404 ROUTE_NOT_FOUND` |

Ningún test se queda en "respondió". Los de éxito comprueban el status y el contenido del
`payload`; en los endpoints de esta tabla, también sus campos exactos (`have.all.keys` o
`deep.equal`). Además, [`tests/docs.test.js`](tests/docs.test.js) valida la respuesta exitosa de
cada endpoint contra su schema de Swagger, sin aceptar campos sin documentar. Los de error pasan por
una única comprobación del formato definido en el módulo de errores,
[`expectError`](tests/helpers/api.js):

```js
export function expectError(response, statusCode, code) {
  expect(response.status).to.equal(statusCode);
  expect(response.body).to.have.all.keys('status', 'error', 'message');
  expect(response.body.status).to.equal('error');
  expect(response.body.error).to.equal(code);
  expect(response.body.message).to.be.a('string').that.is.not.empty;
}
```

### Datos de prueba y limpieza

- **Datos controlados.** Ningún test depende de datos cargados a mano. Los valores de partida están
  en [`tests/helpers/data.js`](tests/helpers/data.js) (`validUser`, `validOrder`, `validProduct`) y
  cada test crea por la API lo que necesita, en el orden en que lo haría un cliente: primero el
  usuario, después su pedido, después la asignación del repartidor (`createUser`, `createOrder` y
  `assignDriver` en [`tests/helpers/api.js`](tests/helpers/api.js)). Los tests de mocks usan el
  propio módulo de mocks y comprueban cantidades, relaciones y valores permitidos, que no dependen
  de los datos aleatorios que genera.
- **Limpieza.** Cada grupo de tests que escribe en la base la vacía en su `beforeEach`
  ([`clearDatabase`](tests/helpers/database.js)), de modo que todo test parte de una base vacía.
  Los hooks globales de `tests/setup.js` conectan una vez al comenzar (`beforeAll`) y, al terminar
  (`afterAll`), eliminan la base, cierran la conexión y detienen el MongoDB en memoria.
- **Resultado.** Ningún test depende de lo que dejó otro ni del orden: cada archivo pasa por
  separado y la suite se puede repetir las veces que se quiera sin limpiar nada a mano.

### Coherencia con Swagger

[`tests/docs.test.js`](tests/docs.test.js) compara la documentación con la API en cada ejecución:

- Cada error documentado en Swagger se reproduce con una petición real y debe responder con ese
  status, ese código y el formato de error común. Documentar un error sin su caso de prueba hace
  fallar el test. La excepción son las fallas internas del servidor, que no se pueden provocar
  desde fuera: se prueban simulando la falla de un repository
  ([`tests/orders.test.js`](tests/orders.test.js), [`tests/unit/errors.test.js`](tests/unit/errors.test.js)).
- Las respuestas exitosas reales se validan contra el schema de su endpoint, sin aceptar campos
  sin documentar.
- Las rutas documentadas son exactamente las que declaran los routers.

### Organización de los tests

```text
tests/
├── setup.js               entorno de pruebas y hooks globales
├── helpers/
│   ├── api.js             peticiones de preparación (createUser, createOrder…) y expectError
│   ├── data.js            datos válidos de partida
│   ├── database.js        clearDatabase
│   ├── environment.js     resguardo de la base de pruebas
│   ├── logs.js            captura de lo que registra el logger
│   └── server.js          servidor real en otro proceso, para probar arranque y producción
├── app.test.js            ┐
├── users.test.js          │
├── orders.test.js         │
├── deliveries.test.js     │ tests funcionales: un archivo por recurso
├── products.test.js       │
├── mocks.test.js          │
├── logger.test.js         │
├── docs.test.js           ┘
└── unit/                  pruebas sin HTTP
```

## Documentación con Swagger

Con el servidor levantado, <http://localhost:8080/api/docs> muestra Swagger UI, con el botón
*Try it out* para ejecutar cada endpoint, y <http://localhost:8080/api/docs.json> entrega la misma
especificación OpenAPI 3 en JSON. Están documentados los 27 endpoints, agrupados en los tags
**Users**, **Orders**, **Deliveries**, **Products**, **Mocks**, **Logger** y **General**, con
schemas reutilizables y los errores que la API devuelve de verdad. La configuración está en
[`src/docs/swagger.config.js`](src/docs/swagger.config.js) y los endpoints de cada módulo en un
archivo YAML de [`src/docs/`](src/docs). El detalle y un recorrido para probar los endpoints desde
la interfaz están en el
[README de la pre-entrega 5](https://github.com/mcornejov/coderhouse-backend3-preentrega5#documentación-con-swagger).

## Logging

El proyecto registra sus eventos con Winston ([`src/config/logger.config.js`](src/config/logger.config.js)),
con el formato `2026-11-30 07:26:07 [info]    mensaje`:

| Nivel | Qué registra |
|---|---|
| `debug` | Detalle de desarrollo (vistas previas de datos de prueba) |
| `http` | Una línea por petición: método, ruta, status y duración |
| `info` | Arranque, conexión a MongoDB, pedidos, entregas, usuarios y cargas de datos de prueba |
| `warning` | Errores esperados (4xx) |
| `error` | Errores del servidor (5xx) con su traza; conexión a MongoDB perdida |
| `fatal` | Fallas que impiden arrancar: configuración inválida, MongoDB inaccesible, puerto ocupado |

En desarrollo se registra desde `debug` y en producción desde `info`. Los niveles `error` y `fatal`
se guardan además en `logs/error-AAAA-MM-DD.log` (un archivo por día, 14 días), con el enlace
`logs/error.log` al del día; la carpeta `logs/` está ignorada en Git. Abrir la documentación también
deja sus líneas `http` en desarrollo. El detalle está en el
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

[`tests/unit/architecture.test.js`](tests/unit/architecture.test.js) lee el código fuente y falla si
un controller importa un repository, si un service usa `req` o `res`, si otro archivo que no sea
`server.js` abre un puerto o si aparece una llamada a `console`.
