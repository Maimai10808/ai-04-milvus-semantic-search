import {
  DataType,
  IndexType,
  MetricType,
} from "@zilliz/milvus2-sdk-node";

import { env } from "../../config/env.js";
import {
  assertMilvusSuccess,
  isMilvusIndexMissing,
  milvus,
} from "../../infrastructure/milvus.js";

export const COLLECTION_NAME = env.MILVUS_COLLECTION;

export const VECTOR_FIELD = "vector";

export const VECTOR_INDEX_NAME = "diary_vector_index";

export const DIARY_OUTPUT_FIELDS = [
  "id",
  "content",
  "date",
  "mood",
  "tags",
];

/**
 * Collection 可以类比为一张表，但多了一个 FloatVector 字段。
 * 标量字段负责精确过滤，向量字段负责语义相似度。
 * 向量本身没有业务含义，必须和生成它的 Embedding Model 一起理解。
 */
export async function createDiaryCollection(): Promise<void> {
  const existing = await milvus.hasCollection({
    collection_name: COLLECTION_NAME,
  });

  assertMilvusSuccess(existing.status, "hasCollection");

  if (existing.value) {
    await assertExistingSchema();
    console.log(`Collection already exists: ${COLLECTION_NAME}`);
    return;
  }

  const created = await milvus.createCollection({
    collection_name: COLLECTION_NAME,

    // 集合默认一致性。单次 query/search 仍可以单独覆盖。
    // Strong 适合实验：写入后立刻查询，能读到自己刚写的数据。
    consistency_level: "Strong",

    fields: [
      {
        name: "id",
        data_type: DataType.VarChar,
        is_primary_key: true,
        autoID: false,
        max_length: 64,
      },
      {
        name: VECTOR_FIELD,
        data_type: DataType.FloatVector,
        // dim 是向量长度，不是“精度”。它必须等于模型实际返回的数字个数。
        dim: env.VECTOR_DIM,
      },
      {
        name: "content",
        data_type: DataType.VarChar,
        max_length: 8192,
      },
      {
        name: "date",
        data_type: DataType.VarChar,
        max_length: 32,
      },
      {
        name: "mood",
        data_type: DataType.VarChar,
        max_length: 32,
      },
      {
        // Array 是标量字段，用来保存标签。它不参与向量距离计算，
        // 但可以出现在 filter 表达式里，例如 ARRAY_CONTAINS(tags, "技术")。
        name: "tags",
        data_type: DataType.Array,
        element_type: DataType.VarChar,
        max_capacity: 20,
        max_length: 64,
      },
    ],
  });

  assertMilvusSuccess(created, "createCollection");

  console.log(
    `✓ Collection created: ${COLLECTION_NAME} (dim=${env.VECTOR_DIM}, consistency=Strong)`,
  );
}

/**
 * 已有集合不会被静默改写。
 * 维度不一致时继续初始化，后面的插入只会得到更难懂的 SchemaMismatch。
 */
async function assertExistingSchema(): Promise<void> {
  const described = await milvus.describeCollection({
    collection_name: COLLECTION_NAME,
  });

  assertMilvusSuccess(described.status, "describeCollection");

  const vectorField = described.schema.fields.find(
    (field) => field.name === VECTOR_FIELD,
  );
  const actualDim = Number(vectorField?.dim);

  if (!vectorField || actualDim !== env.VECTOR_DIM) {
    throw new Error(
      `Collection "${COLLECTION_NAME}" vector dim is ${String(vectorField?.dim)}, expected ${env.VECTOR_DIM}. Drop only this learning collection and run init again.`,
    );
  }
}

/**
 * 当前 SDK 的 listIndexes 返回的是 indexes，不是 index_names。
 * 集合还没有索引时，DescribeIndex 会返回 IndexNotExist，这不是程序错误。
 */
async function listDiaryIndexNames(): Promise<string[]> {
  try {
    const listed = await milvus.listIndexes({
      collection_name: COLLECTION_NAME,
    });

    if (isMilvusIndexMissing(listed.status)) {
      return [];
    }

    assertMilvusSuccess(listed.status, "listIndexes");

    return listed.indexes;
  } catch (error) {
    if (error instanceof Error && /IndexNotExist/i.test(error.message)) {
      return [];
    }

    throw error;
  }
}

/**
 * Index Type 决定“怎么找”，Metric Type 决定“什么叫像”。
 * FLAT 会把查询向量和库里的向量逐个比较，结果精确，适合这批很小的日记。
 * COSINE 比较的是方向而不是绝对长度，文本 Embedding 通常使用它。
 */
export async function createDiaryIndex(): Promise<void> {
  const indexNames = await listDiaryIndexNames();

  if (indexNames.includes(VECTOR_INDEX_NAME)) {
    console.log("Vector index already exists");
    return;
  }

  const created = await milvus.createIndex({
    collection_name: COLLECTION_NAME,
    field_name: VECTOR_FIELD,
    index_name: VECTOR_INDEX_NAME,
    index_type: IndexType.FLAT,
    metric_type: MetricType.COSINE,
  });

  assertMilvusSuccess(created, "createIndex");

  console.log("✓ Vector index created: FLAT / COSINE");
}

/**
 * 没有 load 的 Collection 不能 search，也不能 query。
 * load 把段装进内存；SDK 会等到加载进度达到 100% 才返回。
 * 重复 load 是安全的。
 */
export async function loadDiaryCollection(): Promise<void> {
  await milvus.loadCollection({
    collection_name: COLLECTION_NAME,
  });

  console.log("✓ Collection loaded");
}

export async function initializeDiaryCollection(): Promise<void> {
  await createDiaryCollection();
  await createDiaryIndex();
  await loadDiaryCollection();
}
