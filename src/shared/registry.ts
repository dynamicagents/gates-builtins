import {
  listChannelsForAgents,
  type AgentRow
} from "@dynamicagents/gates-core/agents";

/** Each agent with the channels it is in, read in one query. */
export async function withChannels(
  agents: AgentRow[]
): Promise<(AgentRow & { channels: string[] })[]> {
  const rows = await listChannelsForAgents(agents.map(({ name }) => name));
  return agents.map((agent) => ({
    ...agent,
    channels: rows
      .filter(({ agentName }) => agentName === agent.name)
      .map(({ channelId }) => channelId)
  }));
}
