export type Mood =
  | "happy"
  | "excited"
  | "relaxed"
  | "curious"
  | "proud"
  | "sad";

/**
 * 原始业务数据。
 * 此时还没有经过 Embedding Model 向量化。
 */
export interface Diary {
  id: string;
  content: string;
  date: string;
  mood: Mood;
  tags: string[];
}

/**
 * Milvus 中实际存储的数据结构。
 */
export interface DiaryEntity extends Diary {
  vector: number[];
}

/**
 * 向量检索返回的业务数据及相似度分数。
 * 本项目的索引使用 COSINE，score 越大表示方向越接近。
 * Top-K 只保证“这是最接近的几条”，不保证分数本身足够相关。
 */
export interface DiarySearchResult extends Diary {
  score: number;
}

export interface DiarySearchOptions {
  limit?: number;
  mood?: Mood;
  minScore?: number;
}

export interface RAGSource {
  id: string;
  date: string;
  content: string;
  score: number;
}

export interface RAGResult {
  answer: string;
  sources: RAGSource[];
}
