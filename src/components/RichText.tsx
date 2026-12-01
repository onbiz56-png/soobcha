import { Fragment } from "react";

type Block = { t: "h" | "p" | "ul"; lines: string[] };

const BULLET = /^[-•*–—·]\s+/;
const NUM_PREFIX = /^\d+[.)]+\s*/;

/**
 * Разбирает обычный текст так, как его набрали:
 * пустая строка — новый абзац, перенос строки сохраняется,
 * строки с «- », «• » или «* » — маркированный список,
 * короткая строка вида «1. Название» — подзаголовок.
 */
function parse(text: string): Block[] {
  const blocks: Block[] = [];
  let gap = true;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      gap = true;
      continue;
    }
    let t: Block["t"] = "p";
    let content = line;
    if (BULLET.test(line)) {
      t = "ul";
      content = line.replace(BULLET, "");
    } else if (NUM_PREFIX.test(line)) {
      const title = line.replace(NUM_PREFIX, "");
      if (line.length <= 70 && title && !/[.!?;,:]$/.test(title)) t = "h";
    }
    const last = blocks[blocks.length - 1];
    if (!gap && last && last.t === t && t !== "h") last.lines.push(content);
    else blocks.push({ t, lines: [content] });
    gap = false;
  }
  return blocks;
}

/** Красивый вывод многострочного текста, введённого в админке */
export default function RichText({ text, className = "", compact = false }: { text: string; className?: string; compact?: boolean }) {
  const blocks = parse(text);
  if (!blocks.length) return null;
  return (
    <div className={`${compact ? "space-y-1.5" : "space-y-3 leading-relaxed"} ${className}`}>
      {blocks.map((b, i) => {
        if (b.t === "h") {
          return (
            <p key={i} className={`font-semibold text-ink ${i > 0 ? (compact ? "pt-1.5" : "pt-3") : ""}`}>
              {b.lines[0]}
            </p>
          );
        }
        if (b.t === "ul") {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {b.lines.map((l, j) => (
                <li key={j}>{l}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {l}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
