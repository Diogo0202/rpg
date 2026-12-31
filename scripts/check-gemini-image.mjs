// Verificação única do Gemini para imagens: gera UMA imagem paga e mostra tamanho, tokens e custo.
// Só chama o Google com --confirmar. A chave vem de IMAGE_GEN_API_KEY e não é impressa.
//
//   IMAGE_GEN_API_KEY=... node scripts/check-gemini-image.mjs --confirmar
//
// IMAGE_GEN_MODEL troca o modelo. IMAGE_GEN_URL só aceita endereço desta máquina, para ensaio.

const PROMPT = "Uma porta de madeira em uma parede de pedra, ilustração simples.";
const PRICES = { input: 1.5, image: 30, text: 7.5 }; // US$ por milhão de tokens, tabela oficial.

function fail(message) {
  console.error(message);
  process.exit(1);
}

function dimensions(data) {
  if (data.subarray(1, 4).toString() === "PNG") return [data.readUInt32BE(16), data.readUInt32BE(20)];
  for (let at = 2; at + 9 < data.length && data[0] === 0xff; at += 2 + data.readUInt16BE(at + 2)) {
    if ([0xc0, 0xc1, 0xc2].includes(data[at + 1])) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
  }
  return null;
}

const key = (process.env.IMAGE_GEN_API_KEY || "").trim();
const model = (process.env.IMAGE_GEN_MODEL || "gemini-nano-banana-3").trim();
const override = (process.env.IMAGE_GEN_URL || "").trim().replace(/\/$/, "");
if (!/^gemini-[a-z0-9][a-z0-9.-]{0,60}$/.test(model)) fail("IMAGE_GEN_MODEL inválido.");
if (override && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(override)) fail("IMAGE_GEN_URL só aceita esta máquina.");
if (!process.argv.includes("--confirmar")) {
  fail(`Nada foi enviado. Este script gera uma imagem paga (cerca de US$ 0,04 com o modelo ${model}).\nRepita com --confirmar para gerar.`);
}
if (!key) fail("Defina IMAGE_GEN_API_KEY no ambiente.");

const response = await fetch(`${override || "https://generativelanguage.googleapis.com"}/v1/models/${model}:generateContent`, {
  method: "POST", redirect: "error", signal: AbortSignal.timeout(60_000),
  headers: { "Content-Type": "application/json", "x-goog-api-key": key },
  body: JSON.stringify({
    contents: [{ parts: [{ text: PROMPT }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1", imageSize: "1K" } },
  }),
}).catch(() => fail("Não foi possível falar com o Google."));
if (!response.ok) fail(`O Google respondeu ${response.status}. Confira a chave, a restrição e o faturamento.`);

const body = await response.json();
const usage = body.usageMetadata ?? {};
const answer = usage.candidatesTokenCount ?? 0;
const image = (usage.candidatesTokensDetails ?? []).filter((item) => item.modality === "IMAGE")
  .reduce((total, item) => total + item.tokenCount, 0) || answer;
const prompt = (usage.promptTokenCount ?? 0) + (usage.toolUsePromptTokenCount ?? 0);
const thoughts = usage.thoughtsTokenCount ?? 0;
const extra = Math.max((usage.totalTokenCount ?? 0) - prompt - Math.max(answer, image) - thoughts, 0);
const micro = prompt * PRICES.input + (image + extra) * PRICES.image + (Math.max(answer - image, 0) + thoughts) * PRICES.text;

const part = (body.candidates ?? []).flatMap((candidate) => candidate.content?.parts ?? [])
  .find((item) => !item.thought && item.inlineData?.data);
console.log(`Modelo: ${model}`);
console.log(`Tokens: ${prompt} de entrada, ${image} de imagem, ${thoughts} de raciocínio, ${usage.totalTokenCount ?? 0} no total`);
console.log(`Custo pelo consumo informado: US$ ${(micro / 1_000_000).toFixed(4)}`);
if (!part) fail(`Sem imagem na resposta (${body.promptFeedback?.blockReason ?? body.candidates?.[0]?.finishReason ?? "motivo não informado"}).`);
const data = Buffer.from(part.inlineData.data, "base64");
const size = dimensions(data);
console.log(`Imagem: ${part.inlineData.mimeType}, ${size ? `${size[0]} x ${size[1]}` : "tamanho não lido"}, ${data.length} bytes (não foi gravada)`);
