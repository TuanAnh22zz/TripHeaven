export const AI_PROVIDER = Symbol('AI_PROVIDER');

export interface AiProvider {
  readonly modelName: string;
  readonly embeddingModelName: string;
  embedMany(inputs: string[], taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'): Promise<number[][]>;
  streamAnswer(
    system: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    question: string,
  ): AsyncGenerator<string>;
}
