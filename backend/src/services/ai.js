import { GoogleGenerativeAI } from '@google/generative-ai';
import logger from '../config/logger.js';

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Performs a structured AI code review on the provided git diff.
 * Returns a JSON payload containing PR summary, quality score, and targeted comments.
 * Falls back to mock review data if GEMINI_API_KEY is not defined.
 */
export async function reviewCode(diff, config = {}) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === 'your_gemini_api_key') {
    logger.warn('⚠️ GEMINI_API_KEY is not set. Falling back to mock review response.');
    return generateMockReview(diff);
  }

  const systemInstruction = `You are an expert AI senior software engineer and security auditor.
Analyze the provided pull request git diff and generate code review suggestions.
You must focus on finding critical bugs, security vulnerabilities (like secrets exposure, injections, unhandled errors), performance improvements, and style consistency.

Generate a structured JSON output matching this schema:
{
  "summary": "Markdown string summarizing PR scope and overall health.",
  "qualityScore": 85, // Integer between 0 and 100
  "reviews": [
    {
      "file": "backend/src/server.js", // String, file path in PR
      "line": 25, // Integer, 1-indexed line number in the new file where the issue resides. Estimate if not precise.
      "severity": "warning", // Must be one of: "critical", "warning", "info"
      "title": "Insecure session secret",
      "description": "Short explanation of the issue and why it is problematic.",
      "suggestedFix": "Markdown code snippet showing how to resolve the issue.",
      "exampleCode": "Complete code snippet showing correct implementation."
    }
  ]
}

Only comment on lines modified or added in the diff. Be concise and actionable.`;

  const promptText = `Here is the pull request git diff to review:

\`\`\`diff
${diff}
\`\`\`

Generate your review JSON:`;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    
    // Attempt standard model options sequentially
    const modelCandidates = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
    let lastError = null;

    for (const modelName of modelCandidates) {
      logger.info(`[ReviewerAI] Initializing Gemini model: ${modelName}`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json'
        }
      });

      const maxRetries = 3;
      const backoffSchedule = [2000, 4000, 8000];

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          if (attempt > 1) {
            logger.info(`[ReviewerAI] Retry #${attempt - 1} for model ${modelName} after waiting ${backoffSchedule[attempt - 2]}ms...`);
            await wait(backoffSchedule[attempt - 2]);
          }

          logger.info(`[ReviewerAI] Dispatching Gemini request (model: ${modelName}, prompt bytes: ${promptText.length}, attempt: ${attempt}/${maxRetries})...`);
          
          const result = await model.generateContent([
            { text: systemInstruction },
            { text: promptText }
          ]);

          const responseText = result.response.text();
          logger.info(`[ReviewerAI] Successful generation using model: ${modelName}`);
          return JSON.parse(responseText);

        } catch (error) {
          lastError = error;
          const status = error.status || 500;
          
          logger.error(`[ReviewerAI] Gemini attempt ${attempt} failed (Model: ${modelName}, Status: ${status}, Error: ${error.message})`);
          if (error.details) logger.error(`[ReviewerAI] Error Details: ${JSON.stringify(error.details)}`);

          if (status === 429) {
            logger.error('CRITICAL: 429 Rate Limit Exceeded!');
          } else if (status === 503) {
            logger.error('CRITICAL: 503 Service Temporarily Unavailable!');
          }

          // If it is not a 503, immediately stop retrying this model and switch/fail
          if (status !== 503) {
            logger.warn(`[ReviewerAI] Non-503 error encountered: ${status}. Aborting retries for model ${modelName}.`);
            break;
          }
        }
      }

      logger.warn(`[ReviewerAI] Retries exhausted for model ${modelName}.`);
    }

    // If we exhaust all models and retries
    const status = lastError?.status || 503;
    const friendlyError = new Error('Gemini service unavailable after 3 retries.');
    friendlyError.status = status;
    throw friendlyError;

  } catch (error) {
    logger.error(`[ReviewerAI] Gemini Code Review Generation Failed: ${error.message}`);
    throw error;
  }
}

/**
 * Returns placeholder mock reviews for testing integration endpoints.
 */
function generateMockReview(diff) {
  return {
    summary: "### AI Code Review (Mock Mode)\n\nThis is a mock review response because your backend is running in **Mock Mode** (no `GEMINI_API_KEY` was found in your `.env` configuration).\n\n* **PR Assessment**: The changes look clean, but we identified a few improvement areas.\n* **Quality Score**: 82/100\n* **Reviewers**: Gemini-1.5-Flash (Mock)",
    qualityScore: 82,
    reviews: [
      {
        file: "backend/src/server.js",
        line: 12,
        severity: "info",
        title: "CORS Configuration Warning",
        description: "The CORS origin configuration uses a default fallback. Ensure this is locked down in production environments.",
        suggestedFix: "Limit the origin to your production frontend URL.",
        exampleCode: "cors({\n  origin: process.env.NODE_ENV === 'production' ? 'https://myreviewapp.vercel.app' : 'http://localhost:5173'\n})"
      },
      {
        file: "backend/src/routes/auth.js",
        line: 52,
        severity: "warning",
        title: "Catch Block Error Swallowing",
        description: "The catch block logs the error to the console and redirects, but it does not track the error. Consider adding structured telemetry.",
        suggestedFix: "Add logging or alerting middleware for server exceptions.",
        exampleCode: "try {\n  // OAuth logic\n} catch (error) {\n  logger.error('OAuth Callback Exception:', error);\n  // Redirect with error query parameter...\n}"
      }
    ]
  };
}
