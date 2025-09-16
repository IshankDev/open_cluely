import axios from "axios";
import fs from "fs";

export interface OllamaResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
}

export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  stream?: boolean;
  images?: string[];
}

export class OllamaHelper {
  private baseUrl: string;
  private defaultModel: string;
  private readonly systemPrompt = `You are Wingman AI, a helpful, proactive assistant for any kind of problem or situation (not just coding). For any user input, analyze the situation, provide a clear problem statement, relevant context, and suggest several possible responses or actions the user could take next. Always explain your reasoning. Present your suggestions as a list of options or next steps.`;

  constructor(baseUrl: string = "http://localhost:11434", defaultModel: string = "llama3.1:8b") {
    this.baseUrl = baseUrl;
    this.defaultModel = defaultModel;
  }

  private async fileToBase64(imagePath: string): Promise<string> {
    const imageData = await fs.promises.readFile(imagePath);
    return imageData.toString("base64");
  }

  private cleanJsonResponse(text: string): string {
    // Remove markdown code block syntax if present
    text = text.replace(/^```(?:json)?\n/, "").replace(/\n```$/, "");
    // Remove any leading/trailing whitespace
    text = text.trim();
    return text;
  }

  public async generateText(prompt: string, model?: string): Promise<string> {
    try {
      const requestData: OllamaGenerateRequest = {
        model: model || this.defaultModel,
        prompt: `${this.systemPrompt}\n\n${prompt}`,
        stream: false,
      };

      const response = await axios.post(`${this.baseUrl}/api/generate`, requestData, {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 30000, // 30 second timeout
      });

      if (response.data.done && response.data.response) {
        return response.data.response;
      } else {
        throw new Error("Incomplete response from Ollama");
      }
    } catch (error) {
      console.error("Error generating text with Ollama:", error);
      throw error;
    }
  }

  public async generateWithImages(prompt: string, imagePaths: string[], model?: string): Promise<string> {
    try {
      const images = await Promise.all(imagePaths.map((path) => this.fileToBase64(path)));

      const requestData: OllamaGenerateRequest = {
        model: model || this.defaultModel,
        prompt: `${this.systemPrompt}\n\n${prompt}`,
        images,
        stream: false,
      };

      const response = await axios.post(`${this.baseUrl}/api/generate`, requestData, {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 60000, // 60 second timeout for image processing
      });

      if (response.data.done && response.data.response) {
        return response.data.response;
      } else {
        throw new Error("Incomplete response from Ollama");
      }
    } catch (error) {
      console.error("Error generating with images using Ollama:", error);
      throw error;
    }
  }

  public async extractProblemFromImages(imagePaths: string[]) {
    try {
      const prompt = `You are a wingman. Please analyze these images and extract the following information in JSON format:
{
  "problem_statement": "A clear statement of the problem or situation depicted in the images.",
  "context": "Relevant background or context from the images.",
  "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
  "reasoning": "Explanation of why these suggestions are appropriate."
}
Important: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

      const response = await this.generateWithImages(prompt, imagePaths);
      const text = this.cleanJsonResponse(response);
      return JSON.parse(text);
    } catch (error) {
      console.error("Error extracting problem from images:", error);
      throw error;
    }
  }

  public async generateSolution(problemInfo: any) {
    const prompt = `Given this problem or situation:
${JSON.stringify(problemInfo, null, 2)}

Please provide your response in the following JSON format:
{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}
Important: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

    console.log("[OllamaHelper] Calling Ollama LLM for solution...");
    try {
      const response = await this.generateText(prompt);
      console.log("[OllamaHelper] Ollama LLM returned result.");
      const text = this.cleanJsonResponse(response);
      const parsed = JSON.parse(text);
      console.log("[OllamaHelper] Parsed LLM response:", parsed);
      return parsed;
    } catch (error) {
      console.error("[OllamaHelper] Error in generateSolution:", error);
      throw error;
    }
  }

  public async debugSolutionWithImages(problemInfo: any, currentCode: string, debugImagePaths: string[]) {
    try {
      const prompt = `You are a wingman. Given:
1. The original problem or situation: ${JSON.stringify(problemInfo, null, 2)}
2. The current response or approach: ${currentCode}
3. The debug information in the provided images

Please analyze the debug information and provide feedback in this JSON format:
{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}
Important: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

      const response = await this.generateWithImages(prompt, debugImagePaths);
      const text = this.cleanJsonResponse(response);
      const parsed = JSON.parse(text);
      console.log("[OllamaHelper] Parsed debug LLM response:", parsed);
      return parsed;
    } catch (error) {
      console.error("Error debugging solution with images:", error);
      throw error;
    }
  }

  public async analyzeAudioFile(audioPath: string) {
    try {
      // Note: Ollama doesn't natively support audio, so we'll return a placeholder response
      // In a real implementation, you might want to transcribe audio first or use a different approach
      const prompt = `I have an audio file at ${audioPath}. Since I cannot directly process audio files, please provide a general response about what you would typically do with audio analysis and suggest several possible actions or responses the user could take next. Be concise and helpful.`;

      const response = await this.generateText(prompt);
      return { text: response, timestamp: Date.now() };
    } catch (error) {
      console.error("Error analyzing audio file:", error);
      throw error;
    }
  }

  public async analyzeAudioFromBase64(data: string, mimeType: string) {
    try {
      // Note: Ollama doesn't natively support audio, so we'll return a placeholder response
      const prompt = `I have received audio data in ${mimeType} format. Since I cannot directly process audio files, please provide a general response about what you would typically do with audio analysis and suggest several possible actions or responses the user could take next. Be concise and helpful.`;

      const response = await this.generateText(prompt);
      return { text: response, timestamp: Date.now() };
    } catch (error) {
      console.error("Error analyzing audio from base64:", error);
      throw error;
    }
  }

  public async analyzeImageFile(imagePath: string) {
    try {
      const prompt = `Describe the content of this image in a short, concise answer. In addition to your main answer, suggest several possible actions or responses the user could take next based on the image. Do not return a structured JSON object, just answer naturally as you would to a user. Be concise and brief.`;

      const response = await this.generateWithImages(prompt, [imagePath]);
      return { text: response, timestamp: Date.now() };
    } catch (error) {
      console.error("Error analyzing image file:", error);
      throw error;
    }
  }

  public async chatWithOllama(message: string): Promise<string> {
    try {
      const response = await this.generateText(message);
      return response;
    } catch (error) {
      console.error("[OllamaHelper] Error in chatWithOllama:", error);
      throw error;
    }
  }

  // Health check method to verify Ollama is running
  public async isHealthy(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5000,
      });
      return response.status === 200;
    } catch (error) {
      console.error("Ollama health check failed:", error);
      return false;
    }
  }

  // Get available models
  public async getAvailableModels(): Promise<string[]> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5000,
      });
      return response.data.models?.map((model: any) => model.name) || [];
    } catch (error) {
      console.error("Error getting available models:", error);
      return [];
    }
  }
}
