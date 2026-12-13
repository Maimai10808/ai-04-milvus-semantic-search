import {
  ConsistencyLevelEnum,
  MetricType,
} from "@zilliz/milvus2-sdk-node";

import type { RowData } from "@zilliz/milvus2-sdk-node";
import { z } from "zod";

import {
  assertMilvusSuccess,
  milvus,
} from "../../infrastructure/milvus.js";

import {
  COLLECTION_NAME,
  DIARY_OUTPUT_FIELDS,
  VECTOR_FIELD,
} from "./diary.schema.js";

import type {
  Diary,
  DiaryEntity,
  DiarySearchOptions,
  DiarySearchResult,
  Mood,
} from "./diary.types.js";

const moodSchema = z.enum([
  "happy",
  "excited",
  "relaxed",
  "curious",
  "proud",
  "sad",
]);

const diarySchema = z.object({
  id: z.string(),
  content: z.string(),
  date: z.string(),
  mood: moodSchema,
  tags: z.array(z.string()),
});

const searchResultSchema = diarySchema.extend({
  score: z.number(),
});

/**
 * Repository 只负责和 Milvus 说话。
 * 它接收已经准备好的向量，不调用 Embedding Model，也不拼 Prompt。
 */
export class DiaryRepository {
  async insert(entities: DiaryEntity[]) {
    const response = await milvus.insert({
      collection_name: COLLECTION_NAME,
      data: entities.map(toRow),
    });

    assertMilvusSuccess(response.status, "insert");

    return response;
  }

  /**
   * 主键已存在时覆盖整行，不存在时插入。
   * 向量字段不会自动根据 content 更新，调用方必须传入新向量。
   */
  async upsert(entities: DiaryEntity[]) {
    const response = await milvus.upsert({
      collection_name: COLLECTION_NAME,
      data: entities.map(toRow),
    });

    assertMilvusSuccess(response.status, "upsert");

    return response;
  }

  /**
   * Query 是标量精确查询，类似 SQL 的 WHERE，不计算向量距离。
   * Strong 表示读到当前已提交的最新数据，避免“刚写入却查不到”。
   */
  async findMany(filter: string, limit = 20): Promise<Diary[]> {
    const response = await milvus.query({
      collection_name: COLLECTION_NAME,
      filter,
      output_fields: DIARY_OUTPUT_FIELDS,
      consistency_level: ConsistencyLevelEnum.Strong,
      limit,
    });

    assertMilvusSuccess(response.status, "query");

    return z.array(diarySchema).parse(response.data);
  }

  async findById(id: string): Promise<Diary | null> {
    const diaries = await this.findMany(
      `id == ${quote(id)}`,
      1,
    );

    return diaries[0] ?? null;
  }

  async findByMood(mood: Mood): Promise<Diary[]> {
    return this.findMany(`mood == ${quote(mood)}`);
  }

  async count(filter?: string): Promise<number> {
    const response = await milvus.count({
      collection_name: COLLECTION_NAME,
      ...(filter ? { filter } : {}),
      consistency_level: ConsistencyLevelEnum.Strong,
    });

    assertMilvusSuccess(response.status, "count");

    return response.data;
  }

  /**
   * Search 是向量近似检索。调用方传入的已经是查询向量，不是原始文本。
   * limit 就是 Top-K：最多返回 K 条最相近的结果，不代表这 K 条都真正相关。
   * COSINE 的 score 越大越相似。minScore 用的是这个方向，不能拿去套 L2。
   */
  async search(
    vector: number[],
    options: DiarySearchOptions = {},
  ): Promise<DiarySearchResult[]> {
    const response = await milvus.search({
      collection_name: COLLECTION_NAME,
      anns_field: VECTOR_FIELD,
      vector,
      limit: options.limit ?? 3,
      metric_type: MetricType.COSINE,
      ...(options.mood
        ? { filter: `mood == ${quote(options.mood)}` }
        : {}),
      output_fields: DIARY_OUTPUT_FIELDS,
      consistency_level: ConsistencyLevelEnum.Strong,
    });

    // 当前 SDK 在检索业务失败时会返回空 results，同时把原因放进 status。
    // 必须先看 status，否则失败会被误当成“没有相关日记”。
    assertMilvusSuccess(response.status, "search");

    const results = z.array(searchResultSchema).parse(response.results);

    if (options.minScore === undefined) {
      return results;
    }

    const minScore = options.minScore;

    return results.filter((result) => result.score >= minScore);
  }

  async deleteById(id: string) {
    return this.deleteByFilter(`id == ${quote(id)}`);
  }

  async deleteByIds(ids: string[]) {
    if (ids.length === 0) {
      return;
    }

    const values = ids.map(quote).join(", ");

    return this.deleteByFilter(`id in [${values}]`);
  }

  async deleteByMood(mood: Mood) {
    return this.deleteByFilter(`mood == ${quote(mood)}`);
  }

  /**
   * 删除只根据主键或标量表达式定位实体。
   * 向量是实体的一个字段，会随实体一起删除，不需要先把文本再向量化一次。
   */
  private async deleteByFilter(filter: string) {
    const response = await milvus.delete({
      collection_name: COLLECTION_NAME,
      filter,
    });

    assertMilvusSuccess(response.status, "delete");

    return response;
  }
}

/**
 * Milvus 布尔表达式里的字符串要加双引号。
 * JSON.stringify 会处理引号和反斜杠，避免手工拼接把表达式截断。
 */
function quote(value: string): string {
  return JSON.stringify(value);
}

/**
 * SDK 的行数据要求带字符串索引签名。
 * 这里按 Schema 显式列出字段，避免把 DiaryEntity 断言成 any。
 */
function toRow(entity: DiaryEntity): RowData {
  return {
    id: entity.id,
    vector: entity.vector,
    content: entity.content,
    date: entity.date,
    mood: entity.mood,
    tags: [...entity.tags],
  };
}

export const diaryRepository = new DiaryRepository();
