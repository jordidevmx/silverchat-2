import { MetadataSanitizationError, MetadataUnsupportedError } from "./types.ts";

type Say = (en: string, es: string) => string;

export function describeMetadataError(error: unknown, say: Say): string | null {
  if (error instanceof MetadataUnsupportedError) {
    switch (error.code) {
      case "unsupported-format":
        return say(
          "This file type can't be cleaned of metadata. Convert it to PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, an image, audio, or video.",
          "No se pueden eliminar los metadatos de este tipo de archivo. Conviértelo a PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, imagen, audio o video.",
        );
      case "archive":
        return say(
          "ZIP archives can't be cleaned. Extract the files and send them individually.",
          "No se pueden limpiar los ZIP. Extrae los archivos y envíalos por separado.",
        );
      case "legacy-office":
        return say(
          "Legacy Office files can't be cleaned. Save them as DOCX, XLSX, or PPTX first.",
          "No se pueden limpiar los archivos de Office antiguos. Guárdalos primero como DOCX, XLSX o PPTX.",
        );
      case "encrypted":
        return say(
          "This file is password-protected and can't be cleaned. Remove the password first.",
          "Este archivo está protegido con contraseña y no se puede limpiar. Quita la contraseña primero.",
        );
      case "signed":
        return say(
          "This file is digitally signed and can't be cleaned without breaking the signature. Remove the signature first.",
          "Este archivo está firmado digitalmente y no se puede limpiar sin invalidar la firma. Quita la firma primero.",
        );
      case "subtitles":
        return say(
          "This video has subtitle tracks. Remove the subtitles first.",
          "Este video tiene pistas de subtítulos. Quita los subtítulos primero.",
        );
      case "too-large":
        return say(
          "This file is too large to clean safely. Use a smaller file.",
          "Este archivo es demasiado grande para limpiarlo de forma segura. Usa uno más pequeño.",
        );
    }
  }
  if (error instanceof MetadataSanitizationError) {
    switch (error.code) {
      case "codec-not-copyable":
      case "no-output-format":
        return say(
          "This video or audio format can't be cleaned without re-encoding. Convert it to MP4, WebM, or a standard audio format.",
          "Este formato de video o audio no se puede limpiar sin recodificar. Conviértelo a MP4, WebM o un formato de audio estándar.",
        );
      case "out-of-memory":
        return say(
          "This file is too large for this device to clean. Try a smaller file.",
          "Este archivo es demasiado grande para limpiarlo en este dispositivo. Prueba con uno más pequeño.",
        );
      case "timeout":
        return say(
          "Cleaning this file took too long. Try a smaller file.",
          "La limpieza tardó demasiado. Prueba con un archivo más pequeño.",
        );
      default:
        return say(
          "The metadata couldn't be removed. Try another file.",
          "No se pudieron eliminar los metadatos. Prueba con otro archivo.",
        );
    }
  }
  return null;
}
