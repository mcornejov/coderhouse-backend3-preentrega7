import { mkdirSync } from 'node:fs';
import { rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/env.config.js';
import { UPLOAD_FOLDERS, UPLOAD_LIMITS, UPLOAD_TEMP_FOLDER } from '../constants/index.js';

// Código con que el sistema de archivos informa que el archivo no existe
const NOT_FOUND_CODE = 'ENOENT';
// Caracteres que no forman parte de un nombre de archivo: separadores de ruta y de control
const PATH_SEPARATORS = /[\\/]/;
const CONTROL_CHARACTERS = /\p{Cc}/gu;

/** Escribe una ruta con "/" como separador, también en Windows: así se guarda en la base. */
const toPortablePath = (ruta) => ruta.split(path.sep).join('/');

/**
 * Deja el nombre original de un archivo apto para guardarlo como dato: sin carpetas, sin
 * caracteres de control y con un largo acotado. Nunca se usa para escribir en el disco.
 * @param {unknown} nombre nombre que declaró el cliente
 * @returns {string}
 */
export function cleanOriginalName(nombre) {
  const limpio = String(nombre ?? '')
    .split(PATH_SEPARATORS)
    .at(-1)
    .replace(CONTROL_CHARACTERS, '')
    .trim()
    .slice(0, UPLOAD_LIMITS.ORIGINAL_NAME_MAX_LENGTH);
  return limpio || 'archivo';
}

/**
 * Almacenamiento de los archivos subidos. Es el único módulo que mueve o borra archivos de la
 * carpeta de cargas: los services lo usan sin conocer rutas ni el sistema de archivos.
 *
 * Estructura que mantiene dentro de `root`:
 *   tmp/        archivos recién recibidos, mientras se valida su carga
 *   documents/  documentos de usuario
 *   licenses/   licencias de conducir
 *   proofs/     comprobantes de entrega
 *
 * @param {{ root: string }} opciones `root`: carpeta de cargas
 */
export function createFileStorage({ root }) {
  const tempDirectory = path.join(root, UPLOAD_TEMP_FOLDER);
  const absoluteRoot = path.resolve(root);

  // Las carpetas se crean al iniciar: una carpeta de cargas nueva queda lista para usarse
  for (const carpeta of [UPLOAD_TEMP_FOLDER, ...Object.values(UPLOAD_FOLDERS)]) {
    mkdirSync(path.join(root, carpeta), { recursive: true });
  }

  /** @returns {boolean} true si la ruta apunta a un archivo dentro de la carpeta de cargas */
  const isInsideRoot = (ruta) => path.resolve(ruta).startsWith(`${absoluteRoot}${path.sep}`);

  return {
    /** Carpeta donde el middleware de carga deja cada archivo recién recibido. */
    tempDirectory,

    /**
     * Pasa un archivo recibido a la carpeta de su tipo de documento y devuelve sus metadatos,
     * que es lo único que se guarda en la base de datos.
     * @param {{ path: string, filename: string, originalname: string, mimetype: string, size: number }} file
     *   archivo tal como lo entrega Multer
     * @param {string} type valor de DOCUMENT_TYPES
     * @returns {Promise<{ originalName: string, fileName: string, path: string, mimeType: string,
     *   size: number, type: string, uploadedAt: Date }>}
     */
    async keep(file, type) {
      const destino = path.join(root, UPLOAD_FOLDERS[type], file.filename);
      await rename(file.path, destino);

      return {
        originalName: cleanOriginalName(file.originalname),
        fileName: file.filename,
        // La ruta real del archivo, que cambia si se configuró otra carpeta de cargas
        path: toPortablePath(destino),
        mimeType: file.mimetype,
        size: file.size,
        type,
        uploadedAt: new Date(),
      };
    },

    /**
     * Borra un archivo recibido que sigue en la carpeta temporal. Si ya no está ahí (porque se
     * movió a su carpeta o porque Multer lo borró), no hace nada.
     * @param {{ path?: string }|undefined} file archivo tal como lo entrega Multer
     * @returns {Promise<void>}
     */
    async discard(file) {
      if (typeof file?.path !== 'string') return;
      await unlink(file.path).catch(() => {});
    },

    /**
     * Borra un archivo guardado, a partir de la ruta registrada en sus metadatos.
     * @param {string} ruta
     * @returns {Promise<boolean>} false si el archivo existe y no se pudo borrar, o si la ruta
     *   apunta fuera de la carpeta de cargas (por ejemplo, tras cambiar UPLOADS_DIR)
     */
    async remove(ruta) {
      if (typeof ruta !== 'string' || !isInsideRoot(ruta)) return false;
      try {
        await unlink(ruta);
        return true;
      } catch (error) {
        return error?.code === NOT_FOUND_CODE;
      }
    },
  };
}

/** Almacenamiento de la aplicación, en la carpeta configurada con UPLOADS_DIR. */
export const fileStorage = createFileStorage({ root: config.uploadsDir });
