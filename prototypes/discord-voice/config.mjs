import { isIP } from "node:net";

function required(env, key) {
  if (!env[key]?.trim()) throw new Error("Preencha " + key + " no arquivo .env.");
  return env[key].trim();
}

function snowflake(env, key) {
  const id = required(env, key);
  if (!/^\d{17,20}$/.test(id)) throw new Error("ID inválido em " + key + ".");
  return id;
}

export function readDiscordChannels(env) {
  const guildId = snowflake(env, "DISCORD_GUILD_ID");
  const channels = Object.fromEntries(["a", "b"].map((group) => {
    const suffix = group.toUpperCase();
    return [group, {
      guildId,
      channelId: snowflake(env, "DISCORD_CHANNEL_" + suffix + "_ID"),
      token: required(env, "DISCORD_BOT_" + suffix + "_TOKEN"),
      group,
    }];
  }));
  // Client.login accepts both raw tokens and tokens with an authorization prefix.
  const tokenWithoutPrefix = (token) => token.replace(/^(Bot|Bearer)\s*/i, "");
  if (channels.a.channelId === channels.b.channelId ||
      tokenWithoutPrefix(channels.a.token) === tokenWithoutPrefix(channels.b.token)) {
    throw new Error("As salas A e B precisam de canais e bots distintos.");
  }
  return channels;
}

export function readConfig(env) {
  const host = env.ATLAS_BIND || "127.0.0.1";
  const port = Number(env.ATLAS_PORT || 8443);
  if (!isIP(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Informe um endereço IP e uma porta válidos.");
  }
  const tlsKeyFile = env.ATLAS_TLS_KEY_FILE;
  const tlsCertFile = env.ATLAS_TLS_CERT_FILE;
  if (Boolean(tlsKeyFile) !== Boolean(tlsCertFile) ||
      (!tlsKeyFile && host !== "127.0.0.1" && host !== "::1")) {
    throw new Error("Informe a chave e o certificado HTTPS para acesso pela rede.");
  }
  const livekitUrl = new URL(required(env, "LIVEKIT_URL"));
  const localMedia = ["localhost", "127.0.0.1", "[::1]"].includes(livekitUrl.hostname);
  if (!["ws:", "wss:"].includes(livekitUrl.protocol) ||
      (livekitUrl.protocol !== "wss:" && (!localMedia || tlsKeyFile)) ||
      livekitUrl.username || livekitUrl.password || livekitUrl.search || livekitUrl.hash) {
    throw new Error("Informe uma URL WSS do LiveKit para acesso pela rede.");
  }
  const discord = readDiscordChannels(env);
  const rooms = Object.fromEntries(["a", "b"].map((room) => {
    const suffix = room.toUpperCase();
    const accessCode = required(env, "ROOM_" + suffix + "_ACCESS_CODE");
    if (accessCode.length < 24) throw new Error("O código da sala deve ter pelo menos 24 caracteres.");
    return [room, {
      name: "atlas-prototype-" + room,
      accessCode,
      discord: discord[room],
    }];
  }));
  if (rooms.a.accessCode === rooms.b.accessCode) {
    throw new Error("As salas A e B precisam de códigos distintos.");
  }

  return {
    host, port, tlsKeyFile, tlsCertFile, rooms,
    livekit: {
      url: livekitUrl.toString(),
      key: required(env, "LIVEKIT_API_KEY"),
      secret: required(env, "LIVEKIT_API_SECRET"),
    },
  };
}
