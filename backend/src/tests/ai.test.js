import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { reviewCode } from '../services/ai.js';

// Mock the GoogleGenerativeAI SDK classes
vi.mock('@google/generative-ai', () => {
  return {
    GoogleGenerativeAI: class MockGenAI {
      constructor(apiKey) {
        this.apiKey = apiKey;
      }
      getGenerativeModel() {
        return {
          generateContent: vi.fn().mockResolvedValue({
            response: {
              text: () => JSON.stringify({
                summary: 'Mocked live model review summary',
                qualityScore: 90,
                reviews: [
                  {
                    file: 'src/server.js',
                    line: 10,
                    severity: 'warning',
                    title: 'Live path stub',
                    description: 'This is a mocked live review response.',
                    suggestedFix: 'Fix it.',
                    exampleCode: 'code'
                  }
                ]
              })
            }
          })
        };
      }
    }
  };
});

describe('Gemini AI Review Service', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('should fall back to mock reviews if GEMINI_API_KEY is not defined', async () => {
    delete process.env.GEMINI_API_KEY;
    const diff = 'diff --git a/test.js';
    const result = await reviewCode(diff);

    expect(result).toBeDefined();
    expect(result.qualityScore).toBe(82);
    expect(result.reviews).toHaveLength(2);
  });

  it('should run live review path if GEMINI_API_KEY is configured', async () => {
    process.env.GEMINI_API_KEY = 'real-api-key-value-12345';
    const diff = 'diff --git a/test.js';
    const result = await reviewCode(diff);

    expect(result).toBeDefined();
    expect(result.qualityScore).toBe(90);
    expect(result.reviews[0].title).toBe('Live path stub');
  });
});
