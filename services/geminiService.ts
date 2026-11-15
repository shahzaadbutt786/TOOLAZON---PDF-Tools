/**
 * Helper to interact with Gemini API via the server-side proxy endpoint.
 */
export const getGeminiResponse = async (userMessage: string): Promise<string> => {
  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMessage }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return typeof data.error === 'string'
        ? data.error
        : "I encountered an error while processing your request. Please try again later.";
    }

    return typeof data.text === 'string' && data.text
      ? data.text
      : "I'm sorry, I couldn't generate a response.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "I encountered an error while processing your request. Please try again later.";
  }
};