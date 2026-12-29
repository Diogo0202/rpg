import assert from "node:assert/strict";
import test from "node:test";

import { createClient } from "@supabase/supabase-js";

import { openTableChannel } from "../lib/realtime/table-channel.ts";

// Cliente real, sem rede: a regra testada é da própria biblioteca do Supabase.
class DeadSocket {
  readyState = 0;
  close() {}
  send() {}
}

test("two screens can listen to the same table topic with the shared client", () => {
  const client = createClient("http://127.0.0.1:9", "key", { realtime: { transport: DeadSocket } });
  const listeners = [{ table: "campaign_now_playing", filter: "campaign_id=eq.1" }];
  const open = () => openTableChannel(client, "campaign-now-playing-1", listeners, () => undefined, () => undefined);
  const first = open();
  const second = open();
  assert.notEqual(first.topic, second.topic);
  assert.equal(client.getChannels().length, 2);
  client.realtime.disconnect();
});
