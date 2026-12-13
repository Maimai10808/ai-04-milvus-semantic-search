import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";

import { env } from "../config/env.js";

let embeddings: OpenAIEmbeddings | undefined;
let chatModel: ChatOpenAI | undefined;

function getApiKey(): string {
  if (!env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY is not configured. Init and scalar query can run without it; embedding and RAG cannot.",
    );
  }

  return env.OPENAI_API_KEY;
}

/**
 * 延迟创建客户端。
 * 删除、按主键查询和初始化 Collection 都不需要模型，
 * 不应该因为还没配置 Key 而无法做这些实验。
 */
export function getEmbeddings(): OpenAIEmbeddings {
  embeddings ??= new OpenAIEmbeddings({
    apiKey: getApiKey(),
    model: env.EMBEDDINGS_MODEL_NAME,
    configuration: {
      baseURL: env.OPENAI_BASE_URL,
    },
    // 请求服务端按这个维度返回向量。服务端若忽略该参数，下面的校验会拦住写入。
    dimensions: env.VECTOR_DIM,
  });

  return embeddings;
}

/**
 * Chat Model 负责阅读检索到的日记并生成回答。
 * 它不计算向量，也不直接访问 Milvus。
 */
export function getChatModel(): ChatOpenAI {
  chatModel ??= new ChatOpenAI({
    apiKey: getApiKey(),
    model: env.MODEL_NAME,
    configuration: {
      baseURL: env.OPENAI_BASE_URL,
    },
    temperature: 0.2,
  });

  return chatModel;
}

/**
 * Embedding 维度和 Collection 的 FloatVector dim 是同一份契约。
 * 不一致时继续写入，Milvus 会在插入阶段拒绝，错误也更难读懂。
 */
function validateVector(vector: number[], label: string): void {
  if (vector.length !== env.VECTOR_DIM) {
    throw new Error(
      `Invalid vector dimension for ${label}: expected ${env.VECTOR_DIM}, received ${vector.length}. Check VECTOR_DIM and EMBEDDINGS_MODEL_NAME.`,
    );
  }

  if (!vector.every(Number.isFinite)) {
    throw new Error(`Vector for ${label} contains invalid numbers`);
  }
}

/**
 * embedQuery 用于把“用户正在问的那句话”变成查询向量。
 * 查询向量必须和当初写入文档时使用同一个模型、同一个维度。
 */
export async function embedQuery(query: string): Promise<number[]> {
  const vector = await getEmbeddings().embedQuery(query);

  validateVector(vector, "query");

  return vector;
}

/**
 * embedDocuments 用于批量把日记正文变成文档向量。
 * 它和 embedQuery 的数学过程相同，分开只是为了表达“入库”和“检索”两种用途。
 * 返回数组的顺序必须与输入文档一一对应，否则向量会写到错误的日记上。
 */
export async function embedDocuments(
  documents: string[],
): Promise<number[][]> {
  if (documents.length === 0) {
    return [];
  }

  const vectors = await getEmbeddings().embedDocuments(documents);

  if (vectors.length !== documents.length) {
    throw new Error(
      `Embedding result count mismatch: documents=${documents.length}, vectors=${vectors.length}`,
    );
  }

  vectors.forEach((vector, index) => {
    validateVector(vector, `document[${index}]`);
  });

  return vectors;
}
