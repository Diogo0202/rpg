import { ChannelType, PermissionFlagsBits } from "discord.js";

const requiredPermissions = [
  [PermissionFlagsBits.ViewChannel, "Ver canal"],
  [PermissionFlagsBits.Connect, "Conectar"],
  [PermissionFlagsBits.Speak, "Falar"],
];

export class DiscordChannelError extends Error {}

export async function resolveDiscordVoiceChannel(client, { guildId, channelId }) {
  const guild = await client.guilds.fetch(guildId);
  const channel = await guild.channels.fetch(channelId);
  if (!channel || channel.type !== ChannelType.GuildVoice || channel.guildId !== guildId) {
    throw new DiscordChannelError("Escolha um canal de voz comum do servidor configurado.");
  }
  const member = await guild.members.fetchMe();
  const permissions = channel.permissionsFor(member);
  const missing = requiredPermissions.filter(([permission]) => !permissions?.has(permission));
  if (missing.length) {
    throw new DiscordChannelError("Permissões ausentes no canal: " + missing.map(([, label]) => label).join(", ") + ".");
  }
  return { guild, channel };
}
