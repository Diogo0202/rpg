import assert from "node:assert/strict";
import test from "node:test";
import { generationLimitMessage } from "../lib/generation-limit.ts";

const response = (detail, retryAfter) => ({
  body: detail === undefined ? null : { detail },
  headers: new Headers(retryAfter === undefined ? {} : { "Retry-After": retryAfter }),
});
const LIMIT = "limite de requisicoes excedido";
const RULE = "Limite de gerações atingido. Cada conta faz até 8 gerações por minuto, somando mapas e conteúdo.";

test("o limite de gerações diz a regra e os segundos do Retry-After", () => {
  assert.equal(generationLimitMessage(response(LIMIT, "37")), `${RULE} Tente de novo em 37 segundos.`);
  assert.equal(generationLimitMessage(response(LIMIT, "1")), `${RULE} Tente de novo em 1 segundo.`);
});

test("sem Retry-After legível, manda esperar até um minuto", () => {
  for (const header of [undefined, "0", "-3", "Wed, 21 Oct 2026 07:28:00 GMT"]) {
    assert.equal(generationLimitMessage(response(LIMIT, header)), `${RULE} Espere até um minuto e tente de novo.`);
  }
});

test("outro 429 não afirma que a cota de gerações acabou", () => {
  const busy = "O servidor está com pedidos demais agora.";
  assert.equal(generationLimitMessage(response("limite de requisicoes simultaneas atingido", "1")), `${busy} Tente de novo em 1 segundo.`);
  assert.equal(generationLimitMessage(response(undefined, undefined)), `${busy} Espere até um minuto e tente de novo.`);
});
