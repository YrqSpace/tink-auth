import { ApiError } from "./http.js";

export const PROFILE_LIMITS = {
  nameLength: 24,
  imageUrlLength: 2048,
  imageDataUrlLength: 320_000,
};

export function normalizeDisplayName(input) {
  if (typeof input !== "string") throw new ApiError(400, "INVALID_NAME", "昵称不能为空");
  const name = input.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  const length = Array.from(name).length;
  if (length < 1) throw new ApiError(400, "INVALID_NAME", "昵称不能为空");
  if (length > PROFILE_LIMITS.nameLength) throw new ApiError(400, "INVALID_NAME", `昵称最多 ${PROFILE_LIMITS.nameLength} 个字`);
  return name;
}

/**
 * 头像支持三种形式：
 * - https 图片地址（最长 2048）
 * - 站内相对路径，如 /img/avatar.jpg（不能是 // 开头）
 * - 前端裁切后的 data:image/(png|jpeg|webp|gif);base64,...（最长 320000 字符，约 240KB）
 * 传 null / 空字符串表示移除头像。
 */
export function normalizeAvatarImage(input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== "string") throw new ApiError(400, "INVALID_AVATAR", "头像格式不正确");
  const value = input.trim();
  if (!value) return null;

  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    if (value.length > PROFILE_LIMITS.imageDataUrlLength) {
      throw new ApiError(400, "AVATAR_TOO_LARGE", "头像图片太大了，请换一张小一点的图片");
    }
    return value;
  }

  if (value.length > PROFILE_LIMITS.imageUrlLength || /[\s\u0000-\u001F\u007F]/.test(value)) {
    throw new ApiError(400, "INVALID_AVATAR", "头像地址不正确");
  }
  if (/^https:\/\/[^\s/]+/i.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//")) return value;

  throw new ApiError(400, "INVALID_AVATAR", "头像请填写 https:// 开头的图片地址、站内路径，或上传本地图片");
}
