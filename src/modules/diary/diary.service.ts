import { embedDocuments, embedQuery } from "../../infrastructure/ai.js";

import { diaryRepository } from "./diary.repository.js";

import type {
  Diary,
  DiaryEntity,
  DiarySearchOptions,
  DiarySearchResult,
  Mood,
} from "./diary.types.js";

/**
 * Service 负责“日记业务”和“向量”之间的转换。
 * Repository 不应该知道 Embedding Model 的存在。
 */
export class DiaryService {
  /**
   * 只把正文交给模型。
   * 日期、心情和标签留在标量字段里，需要时用 filter 精确限制，
   * 而不是混进向量后失去可过滤性。
   */
  private async toEntities(diaries: Diary[]): Promise<DiaryEntity[]> {
    const documents = diaries.map((diary) => diary.content);
    const vectors = await embedDocuments(documents);

    return diaries.map((diary, index) => {
      const vector = vectors[index];

      if (!vector) {
        throw new Error(
          `Missing embedding for diary ${diary.id} at index ${index}`,
        );
      }

      return {
        ...diary,
        vector,
      };
    });
  }

  /**
   * 实验会反复运行。主键相同的日记用 upsert 覆盖，
   * 避免每次 insert 都因为主键冲突失败，或在 autoID 下堆出重复行。
   */
  async saveMany(diaries: Diary[]) {
    if (diaries.length === 0) {
      return;
    }

    const entities = await this.toEntities(diaries);

    return diaryRepository.upsert(entities);
  }

  async create(diary: Diary) {
    const entities = await this.toEntities([diary]);

    return diaryRepository.insert(entities);
  }

  /**
   * 正文一旦变化，旧向量描述的就不再是当前文本。
   * 必须重新 embed，再整行 upsert。只改 content 标量会让检索仍然命中旧语义。
   */
  async update(diary: Diary) {
    const existing = await diaryRepository.findById(diary.id);

    if (!existing) {
      throw new Error(`Diary not found: ${diary.id}`);
    }

    const entities = await this.toEntities([diary]);

    return diaryRepository.upsert(entities);
  }

  async findById(id: string): Promise<Diary | null> {
    return diaryRepository.findById(id);
  }

  async findByMood(mood: Mood): Promise<Diary[]> {
    return diaryRepository.findByMood(mood);
  }

  async queryByFilter(filter: string, limit = 20): Promise<Diary[]> {
    if (!filter.trim()) {
      throw new Error("Scalar filter cannot be empty");
    }

    return diaryRepository.findMany(filter, limit);
  }

  async count(filter?: string): Promise<number> {
    return diaryRepository.count(filter);
  }

  async search(
    query: string,
    options: DiarySearchOptions = {},
  ): Promise<DiarySearchResult[]> {
    if (!query.trim()) {
      throw new Error("Search query cannot be empty");
    }

    const vector = await embedQuery(query);

    return diaryRepository.search(vector, options);
  }

  async deleteById(id: string) {
    return diaryRepository.deleteById(id);
  }

  async deleteByIds(ids: string[]) {
    return diaryRepository.deleteByIds(ids);
  }

  async deleteByMood(mood: Mood) {
    return diaryRepository.deleteByMood(mood);
  }
}

export const diaryService = new DiaryService();
