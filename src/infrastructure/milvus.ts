import { ErrorCode, MilvusClient } from "@zilliz/milvus2-sdk-node";

import { env } from "../config/env.js";

/**
 * SDK 把业务失败和传输失败分成两种形态：
 * gRPC 传输失败会抛异常；很多业务失败只放在 status.error_code 里，调用本身仍然 resolve。
 * 学习项目里如果忽略 status，检索失败会变成空数组，看起来像“没有相关日记”。
 */
export interface MilvusStatus {
  error_code: string | number;
  reason?: string;
}

export function isMilvusSuccess(status: MilvusStatus): boolean {
  const code = status.error_code;

  return (
    code === ErrorCode.SUCCESS ||
    code === 0 ||
    code === "0"
  );
}

export function isMilvusIndexMissing(status: MilvusStatus): boolean {
  return status.error_code === ErrorCode.IndexNotExist;
}

export function assertMilvusSuccess(
  status: MilvusStatus,
  operation: string,
): void {
  if (isMilvusSuccess(status)) {
    return;
  }

  const reason = status.reason?.trim() || "unknown reason";

  throw new Error(
    `Milvus ${operation} failed (${String(status.error_code)}): ${reason}`,
  );
}

// 整个进程共用一个客户端。实验脚本通过 runWithMilvus 负责连接和释放。
export const milvus = new MilvusClient({
  address: env.MILVUS_ADDRESS,
});

/**
 * connectPromise 在构造客户端时就已经开始连接。
 * 这里显式等待它，是为了把“连不上 Milvus”从后续的建表或检索错误中分开。
 */
export async function connectMilvus(): Promise<void> {
  await milvus.connectPromise;

  console.log(`✓ Milvus connected: ${env.MILVUS_ADDRESS}`);
}

/**
 * Node.js SDK 使用 gRPC 长连接。
 * 不关闭连接时，事件循环里还会留着 socket，实验脚本打印完结果也不会退出。
 */
export async function disconnectMilvus(): Promise<void> {
  await milvus.closeConnection();
}

/**
 * 独立实验的统一生命周期：连接、执行、无论成功失败都释放连接。
 * 清理阶段的错误不能盖住原来的业务错误。
 */
export async function runWithMilvus(
  task: () => Promise<void>,
): Promise<void> {
  let taskError: unknown;

  try {
    await connectMilvus();
    await task();
  } catch (error) {
    taskError = error;
    throw error;
  } finally {
    try {
      await disconnectMilvus();
    } catch (closeError) {
      if (!taskError) {
        throw closeError;
      }

      console.error(
        "Failed to close Milvus connection:",
        closeError,
      );
    }
  }
}
