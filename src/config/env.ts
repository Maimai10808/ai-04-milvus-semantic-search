import "dotenv/config";
import { z } from "zod";

/**
 * 启动时就校验环境变量。
 * 向量维度、集合名称和模型名称如果等第一次写入才发现错误，
 * 已经创建的 Collection Schema 可能已经和模型对不上。
 *
 * OPENAI_API_KEY 允许暂时缺失，这样不调用模型的 init / 标量查询仍可运行。
 * 真正向量化时再由 AI 模块抛出明确错误。不要把 Key 打印到日志里。
 */
const envSchema = z.object({
  MILVUS_ADDRESS: z.string().default("localhost:19530"),

  MILVUS_COLLECTION: z.string().default("ai_diary_ts"),

  OPENAI_API_KEY: z.string().min(1).optional(),

  OPENAI_BASE_URL: z
    .string()
    .url()
    .default("https://dashscope.aliyuncs.com/compatible-mode/v1"),

  MODEL_NAME: z.string().default("qwen-plus"),

  EMBEDDINGS_MODEL_NAME: z.string().default("text-embedding-v3"),

  VECTOR_DIM: z.coerce.number().int().positive().default(1024),
});

export const env = envSchema.parse(process.env);
