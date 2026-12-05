import assert from "node:assert/strict";
import test from "node:test";
import { csvCell } from "../src/lib/csv";
import { detectImageType, matchesImageSignature } from "../src/lib/image-signatures";
import { serializeJsonLd } from "../src/lib/json-ld";
import { safeLocalPath } from "../src/lib/redirects";

test("редиректы разрешают только локальные пути", () => {
  assert.equal(safeLocalPath("/account"), "/account");
  assert.equal(safeLocalPath("/checkout/tovar?from=cart#items"), "/checkout/tovar?from=cart#items");
  for (const attack of ["//evil.example", "/\\evil.example", "https://evil.example", "evil.example", "/\nLocation:https://evil.example"]) {
    assert.equal(safeLocalPath(attack), "/account", attack);
  }
});

test("JSON-LD нельзя разорвать через </script>", () => {
  const value = { name: "</script><script>globalThis.__xss=1</script>", description: "<img src=x onerror=alert(1)>" };
  const serialized = serializeJsonLd(value);
  assert.equal(serialized.includes("</script>"), false);
  assert.equal(serialized.includes("<script>"), false);
  assert.equal(serialized.includes("<img"), false);
  assert.deepEqual(JSON.parse(serialized), value);
});

test("CSV нейтрализует формулы и сохраняет обычные значения", () => {
  for (const attack of ["=1+1", "+cmd", "-2+3", "@SUM(1,2)", "  =HYPERLINK(\"https://evil.example\")", "\t=1+1"]) {
    const result = csvCell(attack);
    assert.equal(result.startsWith("'") || result.startsWith("\"'"), true, `${attack} -> ${result}`);
  }
  assert.equal(csvCell("Обычный текст"), "Обычный текст");
  assert.equal(csvCell(12500), "12500");
  assert.equal(csvCell('Текст; с "кавычками"'), '"Текст; с ""кавычками"""');
});

test("сигнатура изображения не доверяет заявленному MIME-типу", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  assert.equal(detectImageType(png), "image/png");
  assert.equal(matchesImageSignature(png, "image/png"), true);
  assert.equal(matchesImageSignature(png, "image/jpeg"), false);
  assert.equal(matchesImageSignature(jpeg, "image/jpg"), true);
  assert.equal(matchesImageSignature(Buffer.from("<script>alert(1)</script>"), "image/png"), false);
});

test("Telegram webhook отклоняет работу без секрета и с чужим секретом", async () => {
  process.env.DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/test";
  const { POST } = await import("../src/app/api/telegram/webhook/route");
  delete process.env.TELEGRAM_WEBHOOK_SECRET;
  const noSecret = await POST(new Request("http://localhost/api/telegram/webhook", { method: "POST", body: "{}" }));
  assert.equal(noSecret.status, 503);

  process.env.TELEGRAM_WEBHOOK_SECRET = "correct-secret";
  const wrongSecret = await POST(new Request("http://localhost/api/telegram/webhook", {
    method: "POST",
    headers: { "x-telegram-bot-api-secret-token": "wrong-secret" },
    body: "{}",
  }));
  assert.equal(wrongSecret.status, 401);
});
