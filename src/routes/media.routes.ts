import express, { Router } from "express";
import mongoose from "mongoose";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { requireAdmin } from "../middleware/adminAuth.js";
import { mediaUploadRateLimit } from "../middleware/rateLimits.js";
import { HttpError } from "../utils/HttpError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxImageBytes = 5 * 1024 * 1024;
const mediaBucketName = "siteMedia";

function getMediaBucket() {
  const database = mongoose.connection.db;
  if (!database) {
    throw new HttpError(503, "Media storage is unavailable until the database connects.", "DATABASE_UNAVAILABLE");
  }
  return new mongoose.mongo.GridFSBucket(database, { bucketName: mediaBucketName });
}

function verifiedImageType(buffer: Buffer): string | undefined {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return "image/png";
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) return "image/jpeg";
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) return "image/webp";
  return undefined;
}

export const mediaRouter = Router();

mediaRouter.post(
  "/",
  requireAdmin,
  mediaUploadRateLimit,
  express.raw({ type: [...acceptedTypes], limit: maxImageBytes }),
  asyncHandler(async (request, response) => {
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      throw new HttpError(400, "Choose a non-empty PNG, JPEG, or WebP image.", "INVALID_IMAGE");
    }
    const detectedType = verifiedImageType(request.body);
    if (!detectedType || request.header("content-type") !== detectedType) {
      throw new HttpError(400, "The image type could not be verified.", "INVALID_IMAGE");
    }

    const bucket = getMediaBucket();
    const id = new mongoose.Types.ObjectId();
    const upload = bucket.openUploadStreamWithId(id, id.toHexString(), {
      metadata: { contentType: detectedType },
    });
    await pipeline(Readable.from([request.body]), upload);
    response.status(201).json({ url: `/api/media/${id.toHexString()}` });
  }),
);

mediaRouter.get(
  "/:id",
  asyncHandler(async (request, response) => {
    const rawId = request.params.id;
    const idValue = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!idValue || !/^[a-f\d]{24}$/i.test(idValue)) {
      throw new HttpError(404, "Image not found.", "MEDIA_NOT_FOUND");
    }
    const id = new mongoose.Types.ObjectId(idValue);
    const bucket = getMediaBucket();
    const [file] = await bucket.find({ _id: id }).limit(1).toArray();
    if (!file) throw new HttpError(404, "Image not found.", "MEDIA_NOT_FOUND");

    const contentType = file.metadata?.contentType;
    if (typeof contentType !== "string" || !acceptedTypes.has(contentType)) {
      throw new HttpError(404, "Image not found.", "MEDIA_NOT_FOUND");
    }
    response.set({
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Type": contentType,
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    });
    bucket.openDownloadStream(id).on("error", (error) => response.destroy(error)).pipe(response);
  }),
);
