/** Экранирует ячейку CSV и не даёт Excel/LibreOffice выполнить пользовательский текст как формулу. */
export function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  // Апостроф в начале показывает значение как текст; пробелы и управляющие символы учитываем тоже.
  if (/^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
