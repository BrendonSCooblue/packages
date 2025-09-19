import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { ConversationalConfig, AgentPlatformSettingsRequestModel } from '@elevenlabs/elevenlabs-js/api';
import { getApiKey, loadConfig, Location } from './config.js';
import { toCamelCaseKeys, toSnakeCaseKeys } from './utils.js';

// Type guard for conversational config
function isConversationalConfig(config: unknown): config is ConversationalConfig {
  return typeof config === 'object' && config !== null;
}

// Type guard for platform settings
function isPlatformSettings(settings: unknown): settings is AgentPlatformSettingsRequestModel {
  return typeof settings === 'object' && settings !== null;
}
/**
 * Gets the API base URL based on residency configuration
 */
function getApiBaseUrl(residency?: Location): string {
  switch (residency) {
    case 'eu-residency':
      return 'https://api.eu.elevenlabs.io';
    case 'in-residency':
      return 'https://api.in.elevenlabs.io';
    case 'us':
      return 'https://api.us.elevenlabs.io';
    case 'global':
    default:
      return 'https://api.elevenlabs.io';
  }
}

/**
 * Retrieves the ElevenLabs API key from config or environment variables and returns an API client.
 * 
 * @throws {Error} If no API key is found
 * @returns An instance of the ElevenLabs client
 */
export async function getElevenLabsClient(): Promise<ElevenLabsClient> {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new Error("No API key found. Use 'agents login' to authenticate or set ELEVENLABS_API_KEY environment variable.");
  }
  
  const config = await loadConfig();
  const baseURL = getApiBaseUrl(config.residency);
  
  return new ElevenLabsClient({ 
    apiKey,
    baseUrl: baseURL
  });
}

/**
 * Creates a new agent using the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param name - The name of the agent
 * @param conversationConfigDict - A dictionary for ConversationalConfig
 * @param platformSettingsDict - An optional dictionary for AgentPlatformSettings
 * @param tags - An optional list of tags
 * @returns Promise that resolves to the agent_id of the newly created agent
 */
export async function createAgentApi(
  client: ElevenLabsClient,
  name: string,
  conversationConfigDict: Record<string, unknown>,
  platformSettingsDict?: Record<string, unknown>,
  tags?: string[]
): Promise<string> {
  if (!isConversationalConfig(conversationConfigDict)) {
    throw new Error('Invalid conversation config provided');
  }
  
  // Normalize to camelCase for API
  const convConfig = toCamelCaseKeys(conversationConfigDict) as ConversationalConfig;
  const platformSettings = platformSettingsDict && isPlatformSettings(platformSettingsDict) ? toCamelCaseKeys(platformSettingsDict) as AgentPlatformSettingsRequestModel : undefined;
  
  const response = await client.conversationalAi.agents.create({
    name,
    conversationConfig: convConfig,
    platformSettings,
    tags
  });
  
  return response.agentId;
}

/**
 * Updates an existing agent using the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param agentId - The ID of the agent to update
 * @param name - Optional new name for the agent
 * @param conversationConfigDict - Optional new dictionary for ConversationalConfig
 * @param platformSettingsDict - Optional new dictionary for AgentPlatformSettings
 * @param tags - Optional new list of tags
 * @returns Promise that resolves to the agent_id of the updated agent
 */
export async function updateAgentApi(
  client: ElevenLabsClient,
  agentId: string,
  name?: string,
  conversationConfigDict?: Record<string, unknown>,
  platformSettingsDict?: Record<string, unknown>,
  tags?: string[]
): Promise<string> {
  const convConfig = conversationConfigDict && isConversationalConfig(conversationConfigDict) ? toCamelCaseKeys(conversationConfigDict) as ConversationalConfig : undefined;
  const platformSettings = platformSettingsDict && isPlatformSettings(platformSettingsDict) ? toCamelCaseKeys(platformSettingsDict) as AgentPlatformSettingsRequestModel : undefined;
    
  const response = await client.conversationalAi.agents.update(agentId, {
    name,
    conversationConfig: convConfig,
    platformSettings,
    tags
  });
  
  return response.agentId;
}

/**
 * Safely sanitizes agent data to handle Unicode characters that might cause ByteString conversion errors
 * @param agent - The agent object to sanitize
 * @returns Sanitized agent object
 */
function sanitizeAgentData(agent: unknown): unknown {
  if (typeof agent !== 'object' || agent === null) {
    return agent;
  }
  
  // Handle arrays specifically to preserve their structure
  if (Array.isArray(agent)) {
    return agent.map(item => sanitizeAgentData(item));
  }
  
  const sanitized: Record<string, unknown> = {};
  
  for (const [key, value] of Object.entries(agent as Record<string, unknown>)) {
    if (typeof value === 'string') {
      // Replace problematic Unicode characters that can't be converted to ByteString
      // Keep characters with code points <= 255, replace others with safe alternatives
      const sanitizedValue = value.replace(/./g, (char) => {
        const code = char.charCodeAt(0);
        if (code > 255) {
          // Replace with a safe character or description based on Unicode ranges
          if (code >= 0x1F600 && code <= 0x1F64F) return '[emoji]'; // Emoticons
          if (code >= 0x1F300 && code <= 0x1F5FF) return '[symbol]'; // Misc symbols and pictographs
          if (code >= 0x1F680 && code <= 0x1F6FF) return '[transport]'; // Transport and map symbols
          if (code >= 0x1F700 && code <= 0x1F77F) return '[symbol]'; // Alchemical symbols
          if (code >= 0x1F780 && code <= 0x1F7FF) return '[symbol]'; // Geometric shapes extended
          if (code >= 0x1F800 && code <= 0x1F8FF) return '[symbol]'; // Supplemental arrows
          if (code >= 0x1F900 && code <= 0x1F9FF) return '[symbol]'; // Supplemental symbols
          if (code >= 0x2600 && code <= 0x26FF) return '[misc]'; // Miscellaneous symbols
          if (code >= 0x2700 && code <= 0x27BF) return '[misc]'; // Dingbats
          if (code >= 0x1F1E6 && code <= 0x1F1FF) return '[flag]'; // Regional indicator symbols
          if (code >= 0x00C0 && code <= 0x024F) return '?'; // Latin extended (accented characters)
          return '?'; // Fallback for other Unicode characters
        }
        return char;
      });
      sanitized[key] = sanitizedValue;
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeAgentData(value);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}

/**
 * Lists all agents from the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param pageSize - Maximum number of agents to return per page (default: 30, max: 100)
 * @param search - Optional search string to filter agents by name
 * @returns Promise that resolves to a list of agent metadata objects
 */
export async function listAgentsApi(
  client: ElevenLabsClient,
  pageSize: number = 30,
  search?: string
): Promise<unknown[]> {
  const allAgents: unknown[] = [];
  let cursor: string | undefined;
  
  try {
    while (true) {
      const requestParams: Record<string, unknown> = {
        pageSize: Math.min(pageSize, 100)
      };
      
      if (cursor) {
        requestParams.cursor = cursor;
      }
      
      if (search) {
        requestParams.search = search;
      }
      
      const response = await client.conversationalAi.agents.list(requestParams);
      
      // Sanitize agent data to prevent ByteString conversion errors
      const sanitizedAgents = response.agents.map(sanitizeAgentData);
      allAgents.push(...sanitizedAgents);
      
      if (!response.hasMore) {
        break;
      }
      
      cursor = response.nextCursor;
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ByteString')) {
      throw new Error(
        'Failed to fetch agents due to encoding issues. This may be caused by agent names or descriptions containing special characters (emojis, symbols, etc.). ' +
        'Please try using the ElevenLabs web interface to rename any agents with special characters, or contact support for assistance.'
      );
    }
    throw error;
  }
  
  return allAgents;
}

/**
 * Gets detailed configuration for a specific agent from the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param agentId - The ID of the agent to retrieve
 * @returns Promise that resolves to an object containing the full agent configuration
 */
export async function getAgentApi(client: ElevenLabsClient, agentId: string): Promise<unknown> {
  try {
    const response = await client.conversationalAi.agents.get(agentId);
    // Sanitize response data before processing
    const sanitizedResponse = sanitizeAgentData(response);
    // Normalize response to snake_case for downstream writing
    return toSnakeCaseKeys(sanitizedResponse);
  } catch (error) {
    if (error instanceof Error && error.message.includes('ByteString')) {
      throw new Error(
        `Failed to fetch agent ${agentId} due to encoding issues. This may be caused by the agent containing special characters (emojis, symbols, etc.) in its configuration. ` +
        'Please try using the ElevenLabs web interface to edit the agent and remove any special characters, or contact support for assistance.'
      );
    }
    throw error;
  }
}

/**
 * Creates a new tool using the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param toolConfig - The tool configuration object
 * @returns Promise that resolves to the created tool object
 */
export async function createToolApi(client: ElevenLabsClient, toolConfig: unknown): Promise<unknown> {
  // Mock implementation until SDK supports tools API
  const toolId = `tool_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  return { toolId, ...(toolConfig as Record<string, unknown>) };
}

/**
 * Updates an existing tool using the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param toolId - The ID of the tool to update
 * @param toolConfig - The updated tool configuration object
 * @returns Promise that resolves to the updated tool object
 */
export async function updateToolApi(client: ElevenLabsClient, toolId: string, toolConfig: unknown): Promise<unknown> {
  // Mock implementation until SDK supports tools API
  return { toolId, ...(toolConfig as Record<string, unknown>) };
}

/**
 * Gets a specific tool from the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @param toolId - The ID of the tool to retrieve
 * @returns Promise that resolves to the tool object
 */
export async function getToolApi(client: ElevenLabsClient, toolId: string): Promise<unknown> {
  // Mock implementation until SDK supports tools API
  return { toolId, name: 'example_tool' };
}

/**
 * Lists all tools from the ElevenLabs API.
 * 
 * @param client - An initialized ElevenLabs client
 * @returns Promise that resolves to a list of tool objects
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function listToolsApi(client: ElevenLabsClient): Promise<unknown[]> {
  // Mock implementation until SDK supports tools API
  return [];
}

/**
 * Gets agents that depend on a specific tool.
 * 
 * @param client - An initialized ElevenLabs client
 * @param toolId - The ID of the tool
 * @returns Promise that resolves to a list of dependent agents
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function getToolDependentAgentsApi(client: ElevenLabsClient, toolId: string): Promise<unknown[]> {
  // Mock implementation until SDK supports tools API
  return [];
} 