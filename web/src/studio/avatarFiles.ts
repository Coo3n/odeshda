import type { AvatarFiles, FacePhotos, Photo } from '../types';

/** A partial set blocks submission, including when a body update is also pending. */
export function avatarFiles(face: FacePhotos, body: Photo | null): AvatarFiles | null {
  const { front, left, right } = face;
  const files: AvatarFiles = body ? { body: body.file } : {};
  if (!front && !left && !right) return files;
  if (!front || !left || !right) return null;
  return { ...files, face: { front: front.file, left: left.file, right: right.file } };
}
