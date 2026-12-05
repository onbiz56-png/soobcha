/** JSON-LD вставляется в script, поэтому HTML-символы экранируются на уровне сериализации. */
export function serializeJsonLd(value: unknown) {
  const json = JSON.stringify(value);
  if (json === undefined) return "null";
  return json
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
