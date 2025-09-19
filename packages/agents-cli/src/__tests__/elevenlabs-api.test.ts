import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { listAgentsApi, getAgentApi } from '../elevenlabs-api.js';

// Mock the ElevenLabs client
jest.mock('@elevenlabs/elevenlabs-js');

describe('ElevenLabs API Functions', () => {
  let mockClient: Partial<ElevenLabsClient>;
  let mockList: jest.MockedFunction<any>;
  let mockGet: jest.MockedFunction<any>;

  beforeEach(() => {
    mockList = jest.fn();
    mockGet = jest.fn();
    
    mockClient = {
      conversationalAi: {
        agents: {
          list: mockList,
          get: mockGet,
        },
      },
    } as any;
  });

  describe('listAgentsApi', () => {
    it('should handle agents with Unicode characters', async () => {
      const mockAgentsWithUnicode = [
        {
          agentId: 'agent1',
          name: 'Test Agent 😊',
          description: 'Agent with emoji 🚀'
        },
        {
          agentId: 'agent2',
          name: 'Français Agent',
          description: 'Agent with accénts'
        },
        {
          agentId: 'agent3',
          name: 'Math Agent ∑∆',
          description: 'Agent with math symbols'
        }
      ];

      mockList.mockResolvedValueOnce({
        agents: mockAgentsWithUnicode,
        hasMore: false,
        nextCursor: null
      });

      const result = await listAgentsApi(mockClient as ElevenLabsClient);

      expect(result).toHaveLength(3);
      
      // Check that Unicode characters are properly sanitized
      const resultTyped = result as Array<{ name: string; description: string; agentId: string }>;
      
      // Emojis should be replaced with ? since they're above 255
      expect(resultTyped[0].name).toBe('Test Agent ??');
      expect(resultTyped[0].description).toBe('Agent with emoji ??');
      expect(resultTyped[0].agentId).toBe('agent1'); // Agent ID should remain unchanged
      
      // Accented characters (ç=231, à=224, é=233) are <= 255, so they should remain
      expect(resultTyped[1].name).toBe('Français Agent');
      expect(resultTyped[1].description).toBe('Agent with accénts');
      
      expect(resultTyped[2].name).toBe('Math Agent ??'); // Math symbols replaced
      expect(resultTyped[2].description).toBe('Agent with math symbols');
    });

    it('should handle pagination correctly', async () => {
      // First page
      mockList.mockResolvedValueOnce({
        agents: [{ agentId: 'agent1', name: 'Agent 1' }],
        hasMore: true,
        nextCursor: 'cursor123'
      });

      // Second page
      mockList.mockResolvedValueOnce({
        agents: [{ agentId: 'agent2', name: 'Agent 2' }],
        hasMore: false,
        nextCursor: null
      });

      const result = await listAgentsApi(mockClient as ElevenLabsClient);

      expect(result).toHaveLength(2);
      expect(mockList).toHaveBeenCalledTimes(2);
      
      // Check that cursor was passed correctly
      expect(mockList).toHaveBeenNthCalledWith(1, { pageSize: 30 });
      expect(mockList).toHaveBeenNthCalledWith(2, { pageSize: 30, cursor: 'cursor123' });
    });

    it('should provide helpful error message for ByteString errors', async () => {
      const byteStringError = new Error('Cannot convert argument to a ByteString because the character at index 90 has a value of 9553 which is greater than 255.');
      mockList.mockRejectedValueOnce(byteStringError);

      await expect(listAgentsApi(mockClient as ElevenLabsClient))
        .rejects
        .toThrow('Failed to fetch agents due to encoding issues');
    });

    it('should pass through other errors unchanged', async () => {
      const networkError = new Error('Network connection failed');
      mockList.mockRejectedValueOnce(networkError);

      await expect(listAgentsApi(mockClient as ElevenLabsClient))
        .rejects
        .toThrow('Network connection failed');
    });

    it('should handle search parameter correctly', async () => {
      mockList.mockResolvedValueOnce({
        agents: [],
        hasMore: false,
        nextCursor: null
      });

      await listAgentsApi(mockClient as ElevenLabsClient, 50, 'test search');

      expect(mockList).toHaveBeenCalledWith({
        pageSize: 50,
        search: 'test search'
      });
    });
  });

  describe('getAgentApi', () => {
    it('should handle agent with Unicode characters', async () => {
      const mockAgentWithUnicode = {
        agentId: 'agent1',
        name: 'Test Agent 😊',
        conversationConfig: {
          systemMessage: 'Hello! I am your assistant 🤖'
        }
      };

      mockGet.mockResolvedValueOnce(mockAgentWithUnicode);

      const result = await getAgentApi(mockClient as ElevenLabsClient, 'agent1');
      const resultTyped = result as any;

      // Check that Unicode characters are sanitized and keys are snake_case
      expect(resultTyped.name).toBe('Test Agent ??');
      expect(resultTyped.conversation_config.system_message).toBe('Hello! I am your assistant ??');
    });

    it('should provide helpful error message for ByteString errors', async () => {
      const byteStringError = new Error('Cannot convert argument to a ByteString because the character at index 90 has a value of 9553 which is greater than 255.');
      mockGet.mockRejectedValueOnce(byteStringError);

      await expect(getAgentApi(mockClient as ElevenLabsClient, 'agent1'))
        .rejects
        .toThrow('Failed to fetch agent agent1 due to encoding issues');
    });

    it('should pass through other errors unchanged', async () => {
      const notFoundError = new Error('Agent not found');
      mockGet.mockRejectedValueOnce(notFoundError);

      await expect(getAgentApi(mockClient as ElevenLabsClient, 'agent1'))
        .rejects
        .toThrow('Agent not found');
    });
  });
});
