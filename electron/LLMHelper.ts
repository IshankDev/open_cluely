import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import { OllamaHelper } from "./OllamaHelper";
import fs from "fs";

export type LLMProvider = "gemini" | "ollama";

export class LLMHelper {
  private geminiModel?: GenerativeModel;
  private ollamaHelper?: OllamaHelper;
  private provider: LLMProvider;
  private readonly systemPrompt = `You are Wingman AI, a helpful, proactive assistant for any kind of problem or situation (not just coding). For any user input, analyze the situation, provide a clear problem statement, relevant context, and suggest several possible responses or actions the user could take next. Always explain your reasoning. Present your suggestions as a list of options or next steps.`;

  constructor(provider: LLMProvider, apiKey?: string, ollamaConfig?: { baseUrl?: string; model?: string }) {
    this.provider = provider;

    if (provider === "gemini") {
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is required when using Gemini provider");
      }
      const genAI = new GoogleGenerativeAI(apiKey);
      this.geminiModel = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    } else if (provider === "ollama") {
      this.ollamaHelper = new OllamaHelper(
        ollamaConfig?.baseUrl || "http://localhost:11434",
        ollamaConfig?.model || "llama3.1:8b"
      );
    }
  }

  private async fileToGenerativePart(imagePath: string) {
    const imageData = await fs.promises.readFile(imagePath);
    return {
      inlineData: {
        data: imageData.toString("base64"),
        mimeType: "image/png",
      },
    };
  }

  private cleanJsonResponse(text: string): string {
    // Remove markdown code block syntax if present
    text = text.replace(/^```(?:json)?\n/, "").replace(/\n```$/, "");
    // Remove any leading/trailing whitespace
    text = text.trim();
    return text;
  }

  public async extractProblemFromImages(imagePaths: string[]) {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const imageParts = await Promise.all(imagePaths.map((path) => this.fileToGenerativePart(path)));

        const prompt = `${this.systemPrompt}\n\nYou are a wingman. Please analyze these images and extract the following information in JSON format:\n{
  "problem_statement": "A clear statement of the problem or situation depicted in the images.",
  "context": "Relevant background or context from the images.",
  "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
  "reasoning": "Explanation of why these suggestions are appropriate."
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

        const result = await this.geminiModel.generateContent([prompt, ...imageParts]);
        const response = await result.response;
        const text = this.cleanJsonResponse(response.text());
        return JSON.parse(text);
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.extractProblemFromImages(imagePaths);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("Error extracting problem from images:", error);
      throw error;
    }
  }

  public async generateSolution(problemInfo: any) {
    const prompt = `${this.systemPrompt}\n\nGiven this problem or situation:\n${JSON.stringify(
      problemInfo,
      null,
      2
    )}\n\nPlease provide your response in the following JSON format:\n{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

    console.log(`[LLMHelper] Calling ${this.provider.toUpperCase()} LLM for solution...`);
    try {
      let result: any;

      if (this.provider === "gemini" && this.geminiModel) {
        const response = await this.geminiModel.generateContent(prompt);
        const responseText = await response.response;
        const text = this.cleanJsonResponse(responseText.text());
        result = JSON.parse(text);
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        result = await this.ollamaHelper.generateSolution(problemInfo);
      } else {
        throw new Error("No valid provider configured");
      }

      console.log(`[LLMHelper] ${this.provider.toUpperCase()} LLM returned result.`);
      console.log("[LLMHelper] Parsed LLM response:", result);
      return result;
    } catch (error) {
      console.error("[LLMHelper] Error in generateSolution:", error);
      throw error;
    }
  }

  public async debugSolutionWithImages(problemInfo: any, currentCode: string, debugImagePaths: string[]) {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const imageParts = await Promise.all(debugImagePaths.map((path) => this.fileToGenerativePart(path)));

        const prompt = `${
          this.systemPrompt
        }\n\nYou are a wingman. Given:\n1. The original problem or situation: ${JSON.stringify(
          problemInfo,
          null,
          2
        )}\n2. The current response or approach: ${currentCode}\n3. The debug information in the provided images\n\nPlease analyze the debug information and provide feedback in this JSON format:\n{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

        const result = await this.geminiModel.generateContent([prompt, ...imageParts]);
        const response = await result.response;
        const text = this.cleanJsonResponse(response.text());
        const parsed = JSON.parse(text);
        console.log("[LLMHelper] Parsed debug LLM response:", parsed);
        return parsed;
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.debugSolutionWithImages(problemInfo, currentCode, debugImagePaths);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("Error debugging solution with images:", error);
      throw error;
    }
  }

  public async analyzeAudioFile(audioPath: string) {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const audioData = await fs.promises.readFile(audioPath);
        const audioPart = {
          inlineData: {
            data: audioData.toString("base64"),
            mimeType: "audio/mp3",
          },
        };
        const prompt = `${this.systemPrompt}\n\nDescribe this audio clip in a short, concise answer. In addition to your main answer, suggest several possible actions or responses the user could take next based on the audio. Do not return a structured JSON object, just answer naturally as you would to a user.`;
        const result = await this.geminiModel.generateContent([prompt, audioPart]);
        const response = await result.response;
        const text = response.text();
        return { text, timestamp: Date.now() };
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.analyzeAudioFile(audioPath);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("Error analyzing audio file:", error);
      throw error;
    }
  }

  public async analyzeAudioFromBase64(data: string, mimeType: string) {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const audioPart = {
          inlineData: {
            data,
            mimeType,
          },
        };
        const prompt = `${this.systemPrompt}\n\nDescribe this audio clip in a short, concise answer. In addition to your main answer, suggest several possible actions or responses the user could take next based on the audio. Do not return a structured JSON object, just answer naturally as you would to a user and be concise.`;
        const result = await this.geminiModel.generateContent([prompt, audioPart]);
        const response = await result.response;
        const text = response.text();
        return { text, timestamp: Date.now() };
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.analyzeAudioFromBase64(data, mimeType);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("Error analyzing audio from base64:", error);
      throw error;
    }
  }

  public async analyzeImageFile(imagePath: string) {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const imageData = await fs.promises.readFile(imagePath);
        const imagePart = {
          inlineData: {
            data: imageData.toString("base64"),
            mimeType: "image/png",
          },
        };
        const prompt = `${this.systemPrompt}\n\nDescribe the content of this image in a short, concise answer. In addition to your main answer, suggest several possible actions or responses the user could take next based on the image. Do not return a structured JSON object, just answer naturally as you would to a user. Be concise and brief.`;
        const result = await this.geminiModel.generateContent([prompt, imagePart]);
        const response = await result.response;
        const text = response.text();
        return { text, timestamp: Date.now() };
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.analyzeImageFile(imagePath);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("Error analyzing image file:", error);
      throw error;
    }
  }

  public async chatWithGemini(message: string): Promise<string> {
    try {
      if (this.provider === "gemini" && this.geminiModel) {
        const result = await this.geminiModel.generateContent(message);
        const response = await result.response;
        return response.text();
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.chatWithOllama(message);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("[LLMHelper] Error in chatWithGemini:", error);
      throw error;
    }
  }

  public async simpleChat(message: string): Promise<string> {
    try {
      const simplePrompt = `You are a helpful AI assistant. Answer the user's question directly and conversationally. Do NOT use any of these formats:
- Problem Statement
- Context
- Possible Responses/Next Steps
- Analysis sections

Just give a natural, helpful answer as if you're talking to a friend. Be concise and direct.`;

      if (this.provider === "gemini" && this.geminiModel) {
        const result = await this.geminiModel.generateContent([simplePrompt, message]);
        const response = await result.response;
        return response.text();
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.generateText(`${simplePrompt}\n\nUser: ${message}`);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("[LLMHelper] Error in simpleChat:", error);
      throw error;
    }
  }

  public async simpleImageChat(imagePath: string): Promise<string> {
    try {
      const simplePrompt = `You are a helpful AI assistant. Describe what you see in this image in a natural, conversational way. Do NOT use any structured formats like "Problem Statement" or "Context". Just describe what you see as if you're talking to a friend. Be helpful but concise.`;

      if (this.provider === "gemini" && this.geminiModel) {
        const imageData = await fs.promises.readFile(imagePath);
        const imagePart = {
          inlineData: {
            data: imageData.toString("base64"),
            mimeType: "image/png",
          },
        };
        const result = await this.geminiModel.generateContent([simplePrompt, imagePart]);
        const response = await result.response;
        return response.text();
      } else if (this.provider === "ollama" && this.ollamaHelper) {
        return await this.ollamaHelper.generateWithImages(simplePrompt, [imagePath]);
      } else {
        throw new Error("No valid provider configured");
      }
    } catch (error) {
      console.error("[LLMHelper] Error in simpleImageChat:", error);
      throw error;
    }
  }

  // Add a method to get the current provider
  public getProvider(): LLMProvider {
    return this.provider;
  }

  // Add a method to check if Ollama is healthy (when using Ollama provider)
  public async isHealthy(): Promise<boolean> {
    if (this.provider === "ollama" && this.ollamaHelper) {
      return await this.ollamaHelper.isHealthy();
    }
    return true; // Assume Gemini is always healthy if configured
  }
}
