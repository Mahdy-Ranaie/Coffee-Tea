import "server-only";

import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import type { InvoicePdfStore } from "@/application/interfaces/order-documents";

/** Only digest-based document names are valid. No caller path or invoice number is accepted. */
function filename(key: string) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Invalid invoice key.");
  return key + ".pdf";
}

/** Keeps development PDFs in a private directory outside the web root. */
export class LocalInvoicePdfStore implements InvoicePdfStore {
  constructor(private readonly directory: string) {}

  /** @inheritDoc */
  async read(key: string) {
    const path = join(this.directory, filename(key));
    try {
      return await readFile(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  /** Writes privately, then links the finished file atomically without replacing a winner. */
  async putIfAbsent(key: string, pdf: Uint8Array) {
    const target = join(this.directory, filename(key));
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = join(this.directory, randomUUID() + ".tmp");
    try {
      await writeFile(temporary, pdf, { flag: "wx", mode: 0o600 });
      try {
        await link(temporary, target);
        return pdf;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        return await readFile(target);
      }
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
  }
}

/** Uses a private bucket with a fixed prefix and conditional object creation. */
export class S3InvoicePdfStore implements InvoicePdfStore {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  /** @inheritDoc */
  async read(key: string) {
    const Key = "invoices/" + filename(key);
    try {
      const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key }));
      if (!result.Body || result.ContentType !== "application/pdf") {
        throw new Error("Invalid invoice object.");
      }
      const bytes = await result.Body.transformToByteArray();
      if (result.ContentLength !== bytes.length) throw new Error("Incomplete invoice object.");
      return bytes;
    } catch (error) {
      if (error instanceof S3ServiceException && error.name === "NoSuchKey") return null;
      throw error;
    }
  }

  /** @inheritDoc */
  async putIfAbsent(key: string, pdf: Uint8Array) {
    const Key = "invoices/" + filename(key);
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key,
          Body: pdf,
          ContentType: "application/pdf",
          IfNoneMatch: "*",
        }),
      );
      return pdf;
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412) {
        const winner = await this.read(key);
        if (winner) return winner;
      }
      throw error;
    }
  }
}
