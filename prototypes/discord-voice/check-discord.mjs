import { Client, GatewayIntentBits } from "discord.js";
import { readDiscordChannels } from "./config.mjs";
import { DiscordChannelError, resolveDiscordVoiceChannel } from "./discord-channel.mjs";

async function checkRoom(room, config) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  try {
    await client.login(config.token);
    await resolveDiscordVoiceChannel(client, config);
    console.log("Sala " + room.toUpperCase() + " pode usar o canal configurado.");
    return client.user.id;
  } catch (error) {
    const detail = error instanceof DiscordChannelError
      ? error.message
      : "Confira o token, a instalação do bot no servidor e o ID do canal.";
    console.error("Sala " + room.toUpperCase() + ". " + detail);
    return null;
  } finally {
    await client.destroy();
  }
}

let config;
try {
  config = readDiscordChannels(process.env);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
if (config) {
  const [a, b] = await Promise.all([checkRoom("a", config.a), checkRoom("b", config.b)]);
  if (!a || !b) {
    process.exitCode = 1;
  } else if (a === b) {
    console.error("As duas salas estão associadas à mesma conta de bot.");
    process.exitCode = 1;
  } else {
    console.log("Os dois bots têm acesso aos canais. Rode o teste de áudio para validar as chamadas.");
  }
}
